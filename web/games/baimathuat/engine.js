// ==========================================================================
// TRÒ CHƠI BÀI MA THUẬT — game engine
// A synchronous state machine. UI (main.js) re-renders after every mutating
// call. Trap "windows" pause the machine via `state.pendingWindow` when a
// human must decide; AI defenders resolve inline through `aiController`.
// ==========================================================================

const MONSTER_ZONES = 5;
const SPELLTRAP_ZONES = 5;
const START_LIFE = 8000;
const START_HAND = 5;
const HAND_LIMIT = 6;

let UID = 1;
function nextUid() { return UID++; }

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

class GameEngine {
  constructor(mode) {
    this.mode = mode; // 'ai' | 'hotseat'
    this.aiController = null; // set by main.js for AI-controlled seats
    this.state = null;
  }

  setAIController(ctrl) { this.aiController = ctrl; }

  isAISeat(idx) { return this.mode === 'ai' && idx === 1; }

  log(msg) {
    this.state.log.push(msg);
    if (this.state.log.length > 200) this.state.log.shift();
  }

  // ---- setup --------------------------------------------------------------
  initGame(names = ['Người chơi 1', 'Người chơi 2']) {
    const makePlayer = (name, idx) => ({
      idx, name, isAI: this.isAISeat(idx),
      life: START_LIFE,
      deck: shuffle(buildDefaultDeck()),
      hand: [],
      monsterZone: new Array(MONSTER_ZONES).fill(null),
      spellTrapZone: new Array(SPELLTRAP_ZONES).fill(null),
      graveyard: [],
      hasNormalSummoned: false,
      spellsSealedThisTurn: false,
      damagePreventedThisTurn: false,
    });
    this.state = {
      players: [makePlayer(names[0], 0), makePlayer(names[1], 1)],
      turn: 0,
      turnCount: 1,
      phase: 'draw',
      firstTurn: true,
      log: [],
      pendingWindow: null,
      winner: null,
      attackerLock: null, // {zoneIdx} while resolving an attack (for windows)
    };
    for (const p of this.state.players) {
      for (let i = 0; i < START_HAND; i++) this._drawOne(p);
    }
    this.log(`Trận đấu bắt đầu! ${this.state.players[0].name} đi trước.`);
    // First turn: skip draw phase automatically
    this.state.phase = 'main1';
    return this.state;
  }

  current() { return this.state.players[this.state.turn]; }
  opponent() { return this.state.players[1 - this.state.turn]; }
  playerAt(idx) { return this.state.players[idx]; }

  cardName(cardId) { return CARD_DB[cardId].name; }

  _drawOne(p) {
    if (p.deck.length === 0) {
      this._loseByDeckout(p.idx);
      return;
    }
    const cardId = p.deck.pop();
    p.hand.push({ uid: nextUid(), cardId });
  }

  _loseByDeckout(idx) {
    if (this.state.winner !== null) return;
    this.state.winner = 1 - idx;
    this.log(`${this.state.players[idx].name} rút bài khi hết bộ bài và thua cuộc!`);
  }

  // ---- phase flow -----------------------------------------------------------
  nextPhase() {
    if (this.state.winner !== null || this.state.pendingWindow) return;
    const order = ['draw', 'main1', 'battle', 'main2', 'end'];
    const i = order.indexOf(this.state.phase);
    if (this.state.phase === 'end') {
      this._endTurn();
      return;
    }
    this.state.phase = order[i + 1];
    if (this.state.phase === 'battle') this.log(`--- Battle Phase ---`);
    if (this.state.phase === 'main1') this._openMainPhaseWindow();
    if (this.state.phase === 'end') this._openEndPhase();
  }

  _openMainPhaseWindow() {
    // seal_of_binding: opponent of active player may seal active player's spells
    const activeIdx = this.state.turn;
    const defenderIdx = 1 - activeIdx;
    this._checkTrapWindow('onOpponentMainPhaseStart', defenderIdx, { activeIdx }, () => {});
  }

  _openEndPhase() {
    const p = this.current();
    if (p.hand.length > HAND_LIMIT) {
      if (p.isAI) {
        while (p.hand.length > HAND_LIMIT) {
          // discard cheapest-looking card (spell/trap first, then lowest level creature)
          p.hand.sort((a, b) => this._discardPriority(a) - this._discardPriority(b));
          const dropped = p.hand.pop();
          p.graveyard.push(dropped.cardId);
          this.log(`${p.name} bỏ bài ${this.cardName(dropped.cardId)} do vượt quá giới hạn bài trên tay.`);
        }
      } else {
        this.state.pendingWindow = { windowType: 'discardToLimit', defenderIdx: p.idx };
        return;
      }
    }
    this._endTurn();
  }

  _discardPriority(handCard) {
    const c = CARD_DB[handCard.cardId];
    if (c.type !== 'creature') return 0;
    return 10 + (c.level || 0);
  }

  resolveDiscard(uidsToDiscard) {
    const w = this.state.pendingWindow;
    if (!w || w.windowType !== 'discardToLimit') return;
    const p = this.playerAt(w.defenderIdx);
    for (const uid of uidsToDiscard) {
      const i = p.hand.findIndex(c => c.uid === uid);
      if (i >= 0) {
        const [card] = p.hand.splice(i, 1);
        p.graveyard.push(card.cardId);
        this.log(`${p.name} bỏ bài ${this.cardName(card.cardId)}.`);
      }
    }
    this.state.pendingWindow = null;
    if (p.hand.length > HAND_LIMIT) {
      this.state.pendingWindow = { windowType: 'discardToLimit', defenderIdx: p.idx };
      return;
    }
    this._endTurn();
  }

  _endTurn() {
    // clear per-turn flags
    for (const p of this.state.players) {
      p.spellsSealedThisTurn = false;
      for (const m of p.monsterZone) {
        if (m) { m.hasAttacked = false; m.extraAttackUsed = false; m.summonedThisTurn = false; }
      }
      for (const st of p.spellTrapZone) {
        if (st) st.setThisTurn = false;
      }
    }
    this.state.turn = 1 - this.state.turn;
    this.state.turnCount++;
    this.current().hasNormalSummoned = false;
    this.log(`=== Lượt ${this.state.turnCount}: ${this.current().name} ===`);
    if (this.state.firstTurn) {
      this.state.firstTurn = false;
      this.state.phase = 'main1';
      this._openMainPhaseWindow();
    } else {
      this.state.phase = 'draw';
      this._drawOne(this.current());
      if (this.state.winner !== null) return;
      this.state.phase = 'main1';
      this._openMainPhaseWindow();
    }
  }

  // ---- generic trap window helper -----------------------------------------
  // Finds defender's eligible set traps for a window; if none, calls
  // resume(null) immediately. If defender is AI, resolves inline. Otherwise
  // pauses with state.pendingWindow and stores resume for resolveWindow().
  _checkTrapWindow(windowType, defenderIdx, context, resume) {
    const p = this.playerAt(defenderIdx);
    const eligible = p.spellTrapZone
      .map((st, zoneIdx) => ({ st, zoneIdx }))
      .filter(({ st }) => st && st.type === 'trap' && st.faceDown && !st.setThisTurn
        && CARD_DB[st.cardId].window === windowType);
    if (eligible.length === 0) { resume(null); return; }
    const eligibleZoneIdxs = eligible.map(e => e.zoneIdx);
    if (this.playerAt(defenderIdx).isAI && this.aiController) {
      const choice = this.aiController.decideTrap(this, windowType, eligibleZoneIdxs, context);
      resume(choice);
      return;
    }
    this.state.pendingWindow = {
      windowType, defenderIdx, context,
      eligible: eligibleZoneIdxs,
      _resume: resume,
    };
  }

  resolveWindow(zoneIdxOrNull) {
    const w = this.state.pendingWindow;
    if (!w || !w._resume) return;
    const resume = w._resume;
    this.state.pendingWindow = null;
    resume(zoneIdxOrNull);
  }

  // ---- summoning ------------------------------------------------------------
  tributesNeeded(level) {
    if (level >= 7) return 2;
    if (level >= 5) return 1;
    return 0;
  }

  canNormalSummon(playerIdx) {
    const p = this.playerAt(playerIdx);
    return !p.hasNormalSummoned && (this.state.phase === 'main1' || this.state.phase === 'main2')
      && this.state.turn === playerIdx && !this.state.pendingWindow;
  }

  normalSummon(playerIdx, handUid, mode, tributeZoneIdxs = []) {
    // mode: 'attack' (face-up attack) | 'set' (face-down defense)
    if (!this.canNormalSummon(playerIdx)) return false;
    const p = this.playerAt(playerIdx);
    const handIdx = p.hand.findIndex(c => c.uid === handUid);
    if (handIdx < 0) return false;
    const card = CARD_DB[p.hand[handIdx].cardId];
    if (card.type !== 'creature') return false;
    const needed = this.tributesNeeded(card.level);
    if (tributeZoneIdxs.length !== needed) return false;
    const emptyZone = p.monsterZone.findIndex((z, i) => z === null && !tributeZoneIdxs.includes(i));
    if (needed === 0 && emptyZone < 0) return false;

    // remove tributes
    for (const zi of tributeZoneIdxs) {
      const m = p.monsterZone[zi];
      if (!m) return false;
      p.graveyard.push(m.cardId);
      p.monsterZone[zi] = null;
    }
    const targetZone = tributeZoneIdxs.length > 0 ? tributeZoneIdxs[0] : emptyZone;
    const [handCard] = p.hand.splice(handIdx, 1);
    p.monsterZone[targetZone] = {
      uid: handCard.uid, cardId: handCard.cardId,
      position: mode === 'set' ? 'defense' : 'attack',
      faceDown: mode === 'set',
      atkMod: 0, defMod: 0,
      hasAttacked: false, extraAttackUsed: false, summonedThisTurn: true,
    };
    p.hasNormalSummoned = true;
    this.log(`${p.name} triệu hồi ${mode === 'set' ? '(úp) ' : ''}${card.name}${needed ? ` (hiến tế ${needed})` : ''}.`);

    if (mode !== 'set' && card.effect && card.effect.trigger === 'onSummon') {
      this._resolveOnSummonEffect(p, targetZone, card);
    }

    // opponent may have a pitfall trap
    const defenderIdx = 1 - playerIdx;
    this._checkTrapWindow('onMonsterSummoned', defenderIdx, { summonerIdx: playerIdx, zoneIdx: targetZone }, (chosenZoneIdx) => {
      if (chosenZoneIdx === null || chosenZoneIdx === undefined) return;
      this._activateTrap(defenderIdx, chosenZoneIdx, { summonerIdx: playerIdx, zoneIdx: targetZone });
    });
    return true;
  }

  _resolveOnSummonEffect(p, zoneIdx, card) {
    if (card.effect.type === 'debuffTargetOpponentMonster') {
      const opp = this.state.players[1 - p.idx];
      const targetIdx = opp.monsterZone.findIndex(m => m);
      if (targetIdx >= 0) {
        opp.monsterZone[targetIdx].atkMod -= card.effect.value;
        this.log(`Hiệu ứng ${card.name}: ${this.cardName(opp.monsterZone[targetIdx].cardId)} giảm ${card.effect.value} ATK.`);
      }
    }
  }

  effectiveAtk(m) { const c = CARD_DB[m.cardId]; return Math.max(0, c.atk + m.atkMod); }
  effectiveDef(m) { const c = CARD_DB[m.cardId]; return Math.max(0, c.def + m.defMod); }

  changePosition(playerIdx, zoneIdx) {
    if (this.state.turn !== playerIdx || this.state.pendingWindow) return false;
    if (this.state.phase !== 'main1' && this.state.phase !== 'main2') return false;
    const p = this.playerAt(playerIdx);
    const m = p.monsterZone[zoneIdx];
    if (!m || m.summonedThisTurn || m.hasAttacked) return false;
    m.position = m.position === 'attack' ? 'defense' : 'attack';
    m.faceDown = false;
    this.log(`${p.name} chuyển ${this.cardName(m.cardId)} sang tư thế ${m.position === 'attack' ? 'tấn công' : 'phòng thủ'}.`);
    return true;
  }

  // ---- spells & set trap ----------------------------------------------------
  setSpellTrapCard(playerIdx, handUid) {
    if (this.state.turn !== playerIdx || this.state.pendingWindow) return false;
    if (this.state.phase !== 'main1' && this.state.phase !== 'main2') return false;
    const p = this.playerAt(playerIdx);
    const handIdx = p.hand.findIndex(c => c.uid === handUid);
    if (handIdx < 0) return false;
    const card = CARD_DB[p.hand[handIdx].cardId];
    if (card.type !== 'spell' && card.type !== 'trap') return false;
    const emptyZone = p.spellTrapZone.findIndex(z => z === null);
    if (emptyZone < 0) return false;
    const [handCard] = p.hand.splice(handIdx, 1);
    p.spellTrapZone[emptyZone] = { uid: handCard.uid, cardId: handCard.cardId, type: card.type, faceDown: true, setThisTurn: true };
    this.log(`${p.name} úp 1 lá bài.`);
    return true;
  }

  // Activate a spell either straight from hand, or a previously-set spell face-down.
  activateSpellFromHand(playerIdx, handUid, targetInfo = {}) {
    if (this.state.turn !== playerIdx || this.state.pendingWindow) return false;
    if (this.state.phase !== 'main1' && this.state.phase !== 'main2') return false;
    const p = this.playerAt(playerIdx);
    const handIdx = p.hand.findIndex(c => c.uid === handUid);
    if (handIdx < 0) return false;
    const card = CARD_DB[p.hand[handIdx].cardId];
    if (card.type !== 'spell') return false;
    const [handCard] = p.hand.splice(handIdx, 1);
    this._resolveSpellEffect(p, card, targetInfo);
    p.graveyard.push(handCard.cardId);
    return true;
  }

  activateSetSpell(playerIdx, zoneIdx, targetInfo = {}) {
    if (this.state.turn !== playerIdx || this.state.pendingWindow) return false;
    if (this.state.phase !== 'main1' && this.state.phase !== 'main2') return false;
    const p = this.playerAt(playerIdx);
    const st = p.spellTrapZone[zoneIdx];
    if (!st || st.type !== 'spell' || st.setThisTurn) return false;
    const card = CARD_DB[st.cardId];
    this._resolveSpellEffect(p, card, targetInfo);
    p.graveyard.push(st.cardId);
    p.spellTrapZone[zoneIdx] = null;
    return true;
  }

  _resolveSpellEffect(p, card, targetInfo) {
    if (p.spellsSealedThisTurn) {
      this.log(`${card.name} bị Vòng Phong Ấn vô hiệu hóa!`);
      p.spellsSealedThisTurn = false;
      return;
    }
    const opp = this.state.players[1 - p.idx];
    const eff = card.effect;
    this.log(`${p.name} kích hoạt ${card.name}.`);
    switch (eff.type) {
      case 'buffAtk': {
        const m = p.monsterZone[targetInfo.zoneIdx];
        if (m) { m.atkMod += eff.value; this.log(`${this.cardName(m.cardId)} +${eff.value} ATK.`); }
        break;
      }
      case 'debuffAtk': {
        const m = opp.monsterZone[targetInfo.zoneIdx];
        if (m) { m.atkMod -= eff.value; this.log(`${this.cardName(m.cardId)} -${eff.value} ATK.`); }
        break;
      }
      case 'destroyIfAtkLte': {
        const m = opp.monsterZone[targetInfo.zoneIdx];
        if (m && this.effectiveAtk(m) <= eff.value) this._destroyMonster(1 - p.idx, targetInfo.zoneIdx);
        break;
      }
      case 'reviveFromGraveyard': {
        const gi = targetInfo.graveyardIndex ?? p.graveyard.findIndex(id => CARD_DB[id].type === 'creature');
        if (gi >= 0 && CARD_DB[p.graveyard[gi]] && CARD_DB[p.graveyard[gi]].type === 'creature') {
          const emptyZone = p.monsterZone.findIndex(z => z === null);
          if (emptyZone >= 0) {
            const [cardId] = p.graveyard.splice(gi, 1);
            p.monsterZone[emptyZone] = { uid: nextUid(), cardId, position: 'defense', faceDown: false, atkMod: 0, defMod: 0, hasAttacked: false, extraAttackUsed: false, summonedThisTurn: true };
            this.log(`${this.cardName(cardId)} được hồi sinh (phòng thủ).`);
          }
        }
        break;
      }
      case 'drawCards': {
        for (let i = 0; i < eff.value; i++) this._drawOne(p);
        this.log(`${p.name} rút ${eff.value} lá.`);
        break;
      }
      case 'preventDamageOnce': {
        p.damagePreventedThisTurn = true;
        break;
      }
      case 'destroySpellTrap': {
        const st = opp.spellTrapZone[targetInfo.zoneIdx];
        if (st) { opp.graveyard.push(st.cardId); opp.spellTrapZone[targetInfo.zoneIdx] = null; this.log(`Phá hủy 1 lá Phép/Bẫy của ${opp.name}.`); }
        break;
      }
      case 'sacrificeGainLife': {
        const m = p.monsterZone[targetInfo.zoneIdx];
        if (m) { p.graveyard.push(m.cardId); p.monsterZone[targetInfo.zoneIdx] = null; p.life += eff.value; this.log(`${p.name} hồi ${eff.value} máu.`); }
        break;
      }
      case 'extraAttack': {
        const m = p.monsterZone[targetInfo.zoneIdx];
        if (m) m.hasExtraAttack = true;
        break;
      }
      case 'directDamage': {
        this._dealDamage(opp, eff.value, p.idx);
        break;
      }
    }
  }

  // ---- combat -----------------------------------------------------------------
  canDeclareAttack(playerIdx) {
    return this.state.turn === playerIdx && this.state.phase === 'battle' && !this.state.pendingWindow;
  }

  declareAttack(playerIdx, zoneIdx, targetZoneIdxOrNull) {
    if (!this.canDeclareAttack(playerIdx)) return false;
    const p = this.playerAt(playerIdx);
    const opp = this.playerAt(1 - playerIdx);
    const m = p.monsterZone[zoneIdx];
    if (!m || m.position !== 'attack') return false;
    if (m.hasAttacked && !(m.hasExtraAttack && !m.extraAttackUsed)) return false;
    if (targetZoneIdxOrNull !== null && !opp.monsterZone[targetZoneIdxOrNull]) return false;
    const hasOppMonsters = opp.monsterZone.some(x => x);
    if (hasOppMonsters && targetZoneIdxOrNull === null) return false; // must attack a monster if any exist

    this._checkTrapWindow('onAttackDeclared', 1 - playerIdx, { attackerIdx: playerIdx, zoneIdx, targetZoneIdxOrNull }, (chosenZoneIdx) => {
      if (chosenZoneIdx !== null && chosenZoneIdx !== undefined) {
        const negated = this._activateTrap(1 - playerIdx, chosenZoneIdx, { attackerIdx: playerIdx, zoneIdx, targetZoneIdxOrNull });
        if (negated) return;
      }
      this._resolveCombat(playerIdx, zoneIdx, targetZoneIdxOrNull);
    });
    return true;
  }

  _resolveCombat(playerIdx, zoneIdx, targetZoneIdxOrNull) {
    const p = this.playerAt(playerIdx);
    const opp = this.playerAt(1 - playerIdx);
    const m = p.monsterZone[zoneIdx];
    if (!m) return;
    if (m.hasAttacked) m.extraAttackUsed = true; else m.hasAttacked = true;
    const atkCard = CARD_DB[m.cardId];
    const myAtk = this.effectiveAtk(m);

    if (targetZoneIdxOrNull === null) {
      this._dealDamage(opp, myAtk, playerIdx);
      this.log(`${p.name}: ${atkCard.name} tấn công trực tiếp, gây ${myAtk} sát thương.`);
      this._triggerBattleDamageEffect(p, atkCard);
      return;
    }
    const t = opp.monsterZone[targetZoneIdxOrNull];
    if (!t) return;
    const wasFaceDown = t.faceDown;
    t.faceDown = false; // flip reveal
    const tCard = CARD_DB[t.cardId];
    if (t.position === 'attack') {
      const theirAtk = this.effectiveAtk(t);
      if (myAtk > theirAtk) {
        this._destroyMonster(1 - playerIdx, targetZoneIdxOrNull);
        this._dealDamage(opp, myAtk - theirAtk, playerIdx);
        this.log(`${atkCard.name} (${myAtk}) phá hủy ${tCard.name} (${theirAtk}), gây ${myAtk - theirAtk} sát thương xuyên.`);
        this._triggerBattleDamageEffect(p, atkCard);
      } else if (myAtk < theirAtk) {
        this._destroyMonster(playerIdx, zoneIdx);
        this._dealDamage(p, theirAtk - myAtk, 1 - playerIdx);
        this.log(`${atkCard.name} (${myAtk}) bị ${tCard.name} (${theirAtk}) phá hủy, chủ nhân nhận ${theirAtk - myAtk} sát thương.`);
      } else {
        this._destroyMonster(playerIdx, zoneIdx);
        this._destroyMonster(1 - playerIdx, targetZoneIdxOrNull);
        this.log(`${atkCard.name} và ${tCard.name} cùng ATK, cả hai bị phá hủy.`);
      }
    } else {
      const theirDef = this.effectiveDef(t);
      if (myAtk > theirDef) {
        this._destroyMonster(1 - playerIdx, targetZoneIdxOrNull);
        this.log(`${atkCard.name} (${myAtk}) phá hủy ${tCard.name} (phòng thủ ${theirDef}).`);
        if (atkCard.effect && atkCard.effect.type === 'piercing') {
          this._dealDamage(opp, myAtk - theirDef, playerIdx);
          this.log(`Xuyên Giáp: gây thêm ${myAtk - theirDef} sát thương trực tiếp.`);
        }
        this._triggerBattleDamageEffect(p, atkCard);
      } else if (myAtk < theirDef) {
        this.log(`${atkCard.name} (${myAtk}) tấn công ${tCard.name} (phòng thủ ${theirDef}) nhưng không phá hủy được.`);
      } else {
        this.log(`${atkCard.name} và ${tCard.name} hòa, không ai bị phá hủy.`);
      }
    }
  }

  _triggerBattleDamageEffect(p, atkCard) {
    if (atkCard.effect && atkCard.effect.trigger === 'onBattleDamage' && atkCard.effect.type === 'healOwner') {
      p.life += atkCard.effect.value;
      this.log(`Hiệu ứng ${atkCard.name}: ${p.name} hồi ${atkCard.effect.value} máu.`);
    }
  }

  _dealDamage(targetPlayer, amount, sourcePlayerIdx) {
    if (targetPlayer.damagePreventedThisTurn) {
      targetPlayer.damagePreventedThisTurn = false;
      this.log(`${targetPlayer.name} được Khiên Bảo Hộ ngăn toàn bộ sát thương.`);
      return;
    }
    targetPlayer.life = Math.max(0, targetPlayer.life - amount);
    if (targetPlayer.life <= 0 && this.state.winner === null) {
      this.state.winner = sourcePlayerIdx;
      this.log(`${targetPlayer.name} thua cuộc!`);
    }
  }

  _destroyMonster(playerIdx, zoneIdx) {
    const p = this.playerAt(playerIdx);
    const m = p.monsterZone[zoneIdx];
    if (!m) return;
    const card = CARD_DB[m.cardId];
    p.monsterZone[zoneIdx] = null;
    p.graveyard.push(m.cardId);
    if (card.effect && card.effect.trigger === 'onDestroyed' && card.effect.type === 'damageOpponent') {
      const opp = this.state.players[1 - playerIdx];
      this._dealDamage(opp, card.effect.value, playerIdx);
      this.log(`Hiệu ứng ${card.name}: gây ${card.effect.value} sát thương lên ${opp.name}.`);
    }
  }

  // Voluntarily hold a monster back without attacking (used by AI to skip a
  // losing matchup instead of stalling the battle phase).
  passAttack(playerIdx, zoneIdx) {
    if (this.state.turn !== playerIdx || this.state.phase !== 'battle' || this.state.pendingWindow) return false;
    const p = this.playerAt(playerIdx);
    const m = p.monsterZone[zoneIdx];
    if (!m || m.position !== 'attack') return false;
    m.hasAttacked = true;
    return true;
  }

  // ---- traps -------------------------------------------------------------------
  _activateTrap(ownerIdx, zoneIdx, context) {
    const p = this.playerAt(ownerIdx);
    const st = p.spellTrapZone[zoneIdx];
    if (!st) return false;
    const card = CARD_DB[st.cardId];
    p.graveyard.push(st.cardId);
    p.spellTrapZone[zoneIdx] = null;
    this.log(`${p.name} kích hoạt bẫy: ${card.name}!`);
    const eff = card.effect;
    let negated = false;
    switch (eff.type) {
      case 'destroySummonedMonster': {
        const summoner = this.playerAt(context.summonerIdx);
        if (summoner.monsterZone[context.zoneIdx]) this._destroyMonster(context.summonerIdx, context.zoneIdx);
        break;
      }
      case 'destroyAttackerIfAtkLte': {
        const attacker = this.playerAt(context.attackerIdx);
        const m = attacker.monsterZone[context.zoneIdx];
        if (m && this.effectiveAtk(m) <= eff.value) {
          this._destroyMonster(context.attackerIdx, context.zoneIdx);
          negated = true;
        }
        break;
      }
      case 'negateAttack': {
        negated = true;
        break;
      }
      case 'reflectDamage': {
        const attacker = this.playerAt(context.attackerIdx);
        const m = attacker.monsterZone[context.zoneIdx];
        if (m) {
          const dmg = this.effectiveAtk(m);
          this._dealDamage(attacker, dmg, ownerIdx);
          this.log(`${card.name} phản ${dmg} sát thương lên ${attacker.name}.`);
        }
        negated = true;
        break;
      }
      case 'skipAttackDrawAndHeal': {
        this._drawOne(p);
        p.life += eff.healValue;
        this.log(`${p.name} rút ${eff.drawValue} lá và hồi ${eff.healValue} máu.`);
        break;
      }
      case 'sealOpponentSpells': {
        const active = this.playerAt(context.activeIdx);
        active.spellsSealedThisTurn = true;
        this.log(`Phép thuật tiếp theo của ${active.name} trong lượt này sẽ bị vô hiệu hóa.`);
        break;
      }
    }
    return negated;
  }

  // Voluntary self-trigger during the owner's own Battle Phase (time_sacrifice):
  // not a reactive window, so it bypasses _checkTrapWindow entirely.
  getOwnBattleTraps(playerIdx) {
    const p = this.playerAt(playerIdx);
    if (this.state.turn !== playerIdx || this.state.phase !== 'battle') return [];
    return p.spellTrapZone
      .map((st, zoneIdx) => ({ st, zoneIdx }))
      .filter(({ st }) => st && st.type === 'trap' && !st.setThisTurn && CARD_DB[st.cardId].window === 'onOwnBattlePhase')
      .map(({ zoneIdx }) => zoneIdx);
  }

  activateOwnBattleTrap(playerIdx, zoneIdx) {
    if (this.state.turn !== playerIdx || this.state.phase !== 'battle' || this.state.pendingWindow) return false;
    const p = this.playerAt(playerIdx);
    const st = p.spellTrapZone[zoneIdx];
    if (!st || st.type !== 'trap' || st.setThisTurn) return false;
    if (CARD_DB[st.cardId].window !== 'onOwnBattlePhase') return false;
    this._activateTrap(playerIdx, zoneIdx, {});
    return true;
  }
}
