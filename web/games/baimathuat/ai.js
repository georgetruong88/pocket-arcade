// ==========================================================================
// TRÒ CHƠI BÀI MA THUẬT — heuristic AI opponent (seat index 1)
// ==========================================================================

const AI_SEAT = 1;

const AIController = {
  // Called by engine when an AI-controlled player is the defender of a trap
  // window. Must return a zoneIdx from `eligible` (array of zoneIdx) or null.
  decideTrap(engine, windowType, eligible, context) {
    if (eligible.length === 0) return null;
    const p = engine.playerAt(AI_SEAT);
    if (windowType === 'onMonsterSummoned') {
      // Only bother destroying summons that look dangerous (atk/def >= 1200)
      const summoner = engine.playerAt(context.summonerIdx);
      const m = summoner.monsterZone[context.zoneIdx];
      if (m) {
        const c = CARD_DB[m.cardId];
        if (c.atk >= 1200 || c.def >= 1200) return eligible[0];
      }
      return null;
    }
    if (windowType === 'onAttackDeclared') {
      const attacker = engine.playerAt(context.attackerIdx);
      const m = attacker.monsterZone[context.zoneIdx];
      const atk = m ? engine.effectiveAtk(m) : 0;
      // Prefer lightning_counter if it can actually destroy the attacker
      const lc = eligible.find(zi => p.spellTrapZone[zi].cardId === 'lightning_counter');
      if (lc !== undefined && atk <= 1800) return lc;
      // Otherwise negate with ice_wall or reflect if the hit would hurt a lot
      const wallOrMirror = eligible.find(zi => ['ice_wall', 'mirror_reflect'].includes(p.spellTrapZone[zi].cardId));
      if (wallOrMirror !== undefined && atk >= 1000) return wallOrMirror;
      return null;
    }
    if (windowType === 'onOpponentMainPhaseStart') {
      // seal_of_binding: use it if AI still has it and opponent's hand looks non-empty
      const active = engine.playerAt(context.activeIdx);
      if (active.hand.length >= 2) return eligible[0];
      return null;
    }
    return null;
  },

  // One incremental step of the AI's turn. Call repeatedly (e.g. via
  // setTimeout) until it stops being the AI's turn or a window opens.
  step(engine) {
    const state = engine.state;
    if (state.winner !== null || state.pendingWindow || state.turn !== AI_SEAT) return false;
    const phase = state.phase;
    if (phase === 'draw') { engine.nextPhase(); return true; }
    if (phase === 'main1' || phase === 'main2') return this._mainPhaseStep(engine);
    if (phase === 'battle') return this._battlePhaseStep(engine);
    if (phase === 'end') { engine.nextPhase(); return true; }
    return false;
  },

  _mainPhaseStep(engine) {
    const state = engine.state;
    const p = engine.playerAt(AI_SEAT);
    const opp = engine.playerAt(1 - AI_SEAT);

    // 1. Normal summon the best affordable creature, if not done yet.
    if (!p.hasNormalSummoned) {
      const candidates = p.hand
        .map(hc => ({ hc, card: CARD_DB[hc.cardId] }))
        .filter(x => x.card.type === 'creature' && engine.tributesNeeded(x.card.level) <= p.monsterZone.filter(z => z).length);
      if (candidates.length > 0) {
        candidates.sort((a, b) => b.card.atk - a.card.atk);
        const pick = candidates[0];
        const needed = engine.tributesNeeded(pick.card.level);
        let tributeIdxs = [];
        if (needed > 0) {
          const occupied = p.monsterZone.map((z, i) => z ? i : -1).filter(i => i >= 0);
          occupied.sort((a, b) => engine.effectiveAtk(p.monsterZone[a]) - engine.effectiveAtk(p.monsterZone[b]));
          tributeIdxs = occupied.slice(0, needed);
        }
        const oppStrongest = Math.max(0, ...opp.monsterZone.filter(z => z).map(z => engine.effectiveAtk(z)));
        const mode = (pick.card.atk >= oppStrongest * 0.7 || oppStrongest === 0) ? 'attack' : 'set';
        if (engine.normalSummon(AI_SEAT, pick.hc.uid, mode, tributeIdxs)) return true;
      }
    }

    // 2. Removal spell on a dangerous opponent monster.
    const thunderIdx = p.hand.findIndex(hc => hc.cardId === 'thunder_judgment');
    if (thunderIdx >= 0) {
      const targetZone = opp.monsterZone.findIndex(m => m && engine.effectiveAtk(m) <= 1500);
      if (targetZone >= 0) {
        engine.activateSpellFromHand(AI_SEAT, p.hand[thunderIdx].uid, { zoneIdx: targetZone });
        return true;
      }
    }

    // 3. Cleanse a set/face-up spell-trap if opponent has one and AI's hand is thin on threats.
    const cleanseIdx = p.hand.findIndex(hc => hc.cardId === 'mystic_cleanse');
    if (cleanseIdx >= 0) {
      const targetZone = opp.spellTrapZone.findIndex(st => st);
      if (targetZone >= 0) {
        engine.activateSpellFromHand(AI_SEAT, p.hand[cleanseIdx].uid, { zoneIdx: targetZone });
        return true;
      }
    }

    // 4. Buff strongest own attacker before battle if it would flip a losing fight.
    const furyIdx = p.hand.findIndex(hc => hc.cardId === 'warriors_fury');
    if (furyIdx >= 0 && state.phase === 'main1') {
      const myBest = this._bestAttackerZone(engine);
      if (myBest >= 0) {
        const m = p.monsterZone[myBest];
        const oppStrongest = Math.max(0, ...opp.monsterZone.filter(z => z).map(z => engine.effectiveAtk(z)));
        if (engine.effectiveAtk(m) < oppStrongest && engine.effectiveAtk(m) + 700 >= oppStrongest) {
          engine.activateSpellFromHand(AI_SEAT, p.hand[furyIdx].uid, { zoneIdx: myBest });
          return true;
        }
      }
    }

    // 5. Direct damage spell — cast opportunistically once board is developed.
    const wrathIdx = p.hand.findIndex(hc => hc.cardId === 'elemental_wrath');
    if (wrathIdx >= 0 && p.monsterZone.some(z => z)) {
      engine.activateSpellFromHand(AI_SEAT, p.hand[wrathIdx].uid, {});
      return true;
    }

    // 6. Revive a creature from graveyard if there's room and hand is short on monsters.
    const reviveIdx = p.hand.findIndex(hc => hc.cardId === 'soul_revival');
    if (reviveIdx >= 0 && p.monsterZone.some(z => z === null) && p.graveyard.some(id => CARD_DB[id].type === 'creature')) {
      engine.activateSpellFromHand(AI_SEAT, p.hand[reviveIdx].uid, {});
      return true;
    }

    // 7. Draw if hand is running low.
    const drawIdx = p.hand.findIndex(hc => hc.cardId === 'draw_of_wisdom');
    if (drawIdx >= 0 && p.hand.length <= 3) {
      engine.activateSpellFromHand(AI_SEAT, p.hand[drawIdx].uid, {});
      return true;
    }

    // 8. Set any remaining trap face-down if there's room.
    const trapIdx = p.hand.findIndex(hc => CARD_DB[hc.cardId].type === 'trap');
    if (trapIdx >= 0 && p.spellTrapZone.some(z => z === null)) {
      engine.setSpellTrapCard(AI_SEAT, p.hand[trapIdx].uid);
      return true;
    }

    // Nothing more to do — move on.
    if (state.phase === 'main1') { engine.nextPhase(); return true; }
    engine.nextPhase();
    return true;
  },

  _bestAttackerZone(engine) {
    const p = engine.playerAt(AI_SEAT);
    let best = -1, bestAtk = -1;
    p.monsterZone.forEach((m, i) => {
      if (m && m.position === 'attack' && !m.hasAttacked) {
        const a = engine.effectiveAtk(m);
        if (a > bestAtk) { bestAtk = a; best = i; }
      }
    });
    return best;
  },

  _battlePhaseStep(engine) {
    const state = engine.state;
    const p = engine.playerAt(AI_SEAT);
    const opp = engine.playerAt(1 - AI_SEAT);
    const attackerZone = p.monsterZone.findIndex((m, i) =>
      m && m.position === 'attack' && (!m.hasAttacked || (m.hasExtraAttack && !m.extraAttackUsed)));
    if (attackerZone < 0) { engine.nextPhase(); return true; }
    const m = p.monsterZone[attackerZone];
    const myAtk = engine.effectiveAtk(m);
    const oppMonsterIdxs = opp.monsterZone.map((z, i) => z ? i : -1).filter(i => i >= 0);
    if (oppMonsterIdxs.length === 0) {
      engine.declareAttack(AI_SEAT, attackerZone, null);
      return true;
    }
    // Attack the weakest opponent monster this attacker can beat; otherwise skip this attacker.
    let bestTarget = -1, bestMargin = -Infinity;
    for (const zi of oppMonsterIdxs) {
      const t = opp.monsterZone[zi];
      const compareStat = t.position === 'attack' ? engine.effectiveAtk(t) : engine.effectiveDef(t);
      const margin = myAtk - compareStat;
      if (margin > bestMargin) { bestMargin = margin; bestTarget = zi; }
    }
    if (bestMargin >= 0) {
      engine.declareAttack(AI_SEAT, attackerZone, bestTarget);
    } else {
      // Every matchup is unfavorable — hold this monster back and move on
      // to the next attacker (or end the battle phase) on the next step.
      engine.passAttack(AI_SEAT, attackerZone);
    }
    return true;
  },
};
