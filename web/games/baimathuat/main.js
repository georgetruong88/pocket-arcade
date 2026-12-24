// ==========================================================================
// TRÒ CHƠI BÀI MA THUẬT — UI & game loop
// ==========================================================================

let engine = null;
let ui = freshUI();

function freshUI() {
  return { pendingAction: null, selectingTarget: null, selectedHandUid: null, showLog: false, animatedUids: new Set(), discardSel: [], fx: null, winSoundPlayed: false };
}

function getSeats() {
  if (!engine) return { myIdx: 0, oppIdx: 1 };
  if (engine.mode === 'ai') return { myIdx: 0, oppIdx: 1 };
  return { myIdx: engine.state.turn, oppIdx: 1 - engine.state.turn };
}

// ---- game loop -------------------------------------------------------------
function afterAction() {
  applyFxDiff();
  render();
  maybeScheduleAI();
  checkWinSound();
}

function checkWinSound() {
  if (!engine || engine.state.winner === null || ui.winSoundPlayed) return;
  ui.winSoundPlayed = true;
  const humanWon = engine.mode !== 'ai' || engine.state.winner === 0;
  if (humanWon) Audio2.playWin(); else Audio2.playLose();
}

function maybeScheduleAI() {
  if (!engine || engine.mode !== 'ai') return;
  if (engine.state.winner !== null) return;
  if (engine.state.pendingWindow) return;
  if (engine.state.turn !== 1) return;
  setTimeout(() => {
    if (!engine) return;
    captureFxBefore();
    const acted = AIController.step(engine);
    applyFxDiff();
    render();
    checkWinSound();
    if (acted) maybeScheduleAI();
  }, 650);
}

// ---- combat/destruction FX --------------------------------------------------
let fxBeforeSnapshot = null;
let fxAttackerMarker = null;
let fxClearTimer = null;

function snapshotZones() {
  return engine.state.players.map(p => p.monsterZone.map(m => m ? { uid: m.uid, cardId: m.cardId } : null));
}
function snapshotLife() {
  return engine.state.players.map(p => p.life);
}
function captureFxBefore() {
  fxBeforeSnapshot = engine ? { zones: snapshotZones(), life: snapshotLife() } : null;
}
function markAttacker(playerIdx, zoneIdx) {
  fxAttackerMarker = { playerIdx, zoneIdx };
  const m = engine.playerAt(playerIdx).monsterZone[zoneIdx];
  Audio2.playAttackFor(m ? CARD_DB[m.cardId].element : undefined);
}

function applyFxDiff() {
  const before = fxBeforeSnapshot;
  const attacker = fxAttackerMarker;
  fxBeforeSnapshot = null;
  fxAttackerMarker = null;
  if (!engine || !before) return;
  const afterZones = snapshotZones();
  const afterLife = snapshotLife();
  const ghosts = [];
  const damages = [];
  const summons = [];
  for (let side = 0; side < 2; side++) {
    for (let zi = 0; zi < 5; zi++) {
      const b = before.zones[side][zi], a = afterZones[side][zi];
      if (b && (!a || a.uid !== b.uid)) ghosts.push({ playerIdx: side, zoneIdx: zi, cardId: b.cardId });
      if (a && (!b || b.uid !== a.uid)) summons.push({ playerIdx: side, zoneIdx: zi, cardId: a.cardId });
    }
    const delta = before.life[side] - afterLife[side];
    if (delta !== 0) damages.push({ playerIdx: side, amount: delta });
  }
  if (ghosts.length === 0 && damages.length === 0 && summons.length === 0 && !attacker) return;

  for (const g of ghosts) Audio2.playDestroyFor(CARD_DB[g.cardId].element);
  for (const d of damages) { if (d.amount > 0) Audio2.playDamage(); else Audio2.playHeal(); }
  if (summons.length > 0 && ghosts.length === 0) {
    for (const s of summons) Audio2.playSummonFor(CARD_DB[s.cardId].element);
  }

  ui.fx = { ghosts, damages, attacker, id: (ui.fx ? ui.fx.id : 0) + 1 };
  if (ghosts.length > 0 || damages.some(d => d.amount > 0)) flashImpact();
  clearTimeout(fxClearTimer);
  fxClearTimer = setTimeout(() => { ui.fx = null; render(); }, 900);
}

function flashImpact() {
  const el = document.createElement('div');
  el.className = 'impact-flash';
  document.body.appendChild(el);
  el.addEventListener('animationend', () => el.remove());
}

function initAmbientParticles() {
  if (document.getElementById('ambient-particles')) return;
  const layer = document.createElement('div');
  layer.id = 'ambient-particles';
  layer.className = 'ambient-particles';
  const colors = ['#4be3ff', '#ff5ad1', '#ffd166'];
  for (let i = 0; i < 26; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    p.style.left = Math.random() * 100 + 'vw';
    p.style.animationDuration = (10 + Math.random() * 14) + 's';
    p.style.animationDelay = (Math.random() * -20) + 's';
    p.style.setProperty('--pcolor', colors[i % colors.length]);
    const size = (2 + Math.random() * 3) + 'px';
    p.style.width = size; p.style.height = size;
    layer.appendChild(p);
  }
  document.body.appendChild(layer);
}

// ---- spell target helper ----------------------------------------------------
function spellTargetSpec(eff, myIdx) {
  const oppIdx = 1 - myIdx;
  switch (eff.type) {
    case 'buffAtk':
      return { side: 'own', kind: 'monster', hint: 'Chọn quái vật của bạn để tăng ATK.', valid: i => engine.playerAt(myIdx).monsterZone[i] };
    case 'debuffAtk':
      return { side: 'opp', kind: 'monster', hint: 'Chọn quái vật đối phương để giảm ATK.', valid: i => engine.playerAt(oppIdx).monsterZone[i] };
    case 'destroyIfAtkLte':
      return { side: 'opp', kind: 'monster', hint: `Chọn quái vật đối phương có ATK ≤ ${eff.value}.`, valid: i => { const m = engine.playerAt(oppIdx).monsterZone[i]; return m && engine.effectiveAtk(m) <= eff.value; } };
    case 'destroySpellTrap':
      return { side: 'opp', kind: 'spelltrap', hint: 'Chọn lá Phép/Bẫy của đối phương.', valid: i => engine.playerAt(oppIdx).spellTrapZone[i] };
    case 'sacrificeGainLife':
      return { side: 'own', kind: 'monster', hint: 'Chọn quái vật của bạn để hiến tế.', valid: i => engine.playerAt(myIdx).monsterZone[i] };
    case 'extraAttack':
      return { side: 'own', kind: 'monster', hint: 'Chọn quái vật của bạn để nhận thêm 1 lượt tấn công.', valid: i => engine.playerAt(myIdx).monsterZone[i] };
    default:
      return null;
  }
}

function hasAnyValidTarget(spec) {
  for (let i = 0; i < 5; i++) if (spec.valid(i)) return true;
  return false;
}

function currentGraveyardCreatures() {
  const p = engine.playerAt(engine.state.turn);
  return p.graveyard.map((cardId, idx) => ({ idx, cardId })).filter(x => CARD_DB[x.cardId].type === 'creature');
}

// ---- click handling ----------------------------------------------------------
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const action = el.dataset.action;
  captureFxBefore();

  if (action === 'start-ai') {
    engine = new GameEngine('ai');
    engine.setAIController(AIController);
    engine.initGame(['Bạn', 'Ma Pháp Sư AI']);
    ui = freshUI();
    Audio2.init(); Audio2.startMusic();
    afterAction();
    return;
  }
  if (action === 'start-hotseat') {
    engine = new GameEngine('hotseat');
    engine.initGame(['Người chơi 1', 'Người chơi 2']);
    ui = freshUI();
    Audio2.init(); Audio2.startMusic();
    afterAction();
    return;
  }
  if (action === 'back-to-menu') { engine = null; ui = freshUI(); Audio2.stopMusic(); render(); return; }
  if (action === 'toggle-mute') { Audio2.toggleMute(); render(); return; }
  if (!engine) return;

  if (action === 'toggle-log') { ui.showLog = !ui.showLog; render(); return; }
  if (action === 'next-phase') { Audio2.playPhase(); engine.nextPhase(); afterAction(); return; }
  if (action === 'cancel-action') { ui.pendingAction = null; ui.selectingTarget = null; ui.selectedHandUid = null; render(); return; }

  if (action === 'select-hand') { onHandCardClick(Number(el.dataset.uid)); return; }

  if (action === 'confirm-summon') {
    const pa = ui.pendingAction;
    if (pa) engine.normalSummon(engine.state.turn, pa.uid, el.dataset.mode, pa.tributeSel);
    ui.pendingAction = null; ui.selectedHandUid = null;
    afterAction(); return;
  }
  if (action === 'activate-hand-spell-instant') {
    const pa = ui.pendingAction;
    if (pa) { engine.activateSpellFromHand(engine.state.turn, pa.uid, {}); Audio2.playSpell(); }
    ui.pendingAction = null; ui.selectedHandUid = null;
    afterAction(); return;
  }
  if (action === 'set-trap') {
    const pa = ui.pendingAction;
    if (pa) { engine.setSpellTrapCard(engine.state.turn, pa.uid); Audio2.playSet(); }
    ui.pendingAction = null; ui.selectedHandUid = null;
    afterAction(); return;
  }
  if (action === 'pick-graveyard') {
    const pa = ui.pendingAction;
    if (pa) { engine.activateSpellFromHand(engine.state.turn, pa.uid, { graveyardIndex: Number(el.dataset.idx) }); Audio2.playSpell(); }
    ui.pendingAction = null; ui.selectedHandUid = null;
    afterAction(); return;
  }
  if (action === 'arm-spell-target') {
    const pa = ui.pendingAction;
    const spec = spellTargetSpec(pa.card.effect, engine.state.turn);
    if (!spec) return;
    const myIdx = engine.state.turn;
    ui.selectingTarget = { ...spec, onPick: (i) => {
      engine.activateSpellFromHand(myIdx, pa.uid, { zoneIdx: i });
      Audio2.playSpell();
      ui.pendingAction = null; ui.selectedHandUid = null; ui.selectingTarget = null;
      afterAction();
    } };
    render(); return;
  }

  if (action === 'zone-click') { onZoneClick(el.dataset.side, el.dataset.kind, Number(el.dataset.idx)); return; }

  if (action === 'resolve-window') {
    const z = el.dataset.zone === 'skip' ? null : Number(el.dataset.zone);
    if (z !== null) Audio2.playTrap();
    engine.resolveWindow(z);
    afterAction(); return;
  }
  if (action === 'toggle-discard') { toggleDiscardSel(Number(el.dataset.uid)); return; }
  if (action === 'confirm-discard') {
    engine.resolveDiscard(ui.discardSel || []);
    ui.discardSel = [];
    afterAction(); return;
  }
});

function onHandCardClick(uid) {
  if (!engine || engine.state.pendingWindow) return;
  if (engine.mode === 'ai' && engine.state.turn === 1) return;
  const p = engine.playerAt(engine.state.turn);
  const handCard = p.hand.find(c => c.uid === uid);
  if (!handCard) return;
  if ((engine.state.phase !== 'main1' && engine.state.phase !== 'main2')) return;
  if (ui.selectedHandUid === uid) { ui.selectedHandUid = null; ui.pendingAction = null; render(); return; }
  const card = CARD_DB[handCard.cardId];
  ui.selectedHandUid = uid;
  ui.selectingTarget = null;
  if (card.type === 'creature') {
    ui.pendingAction = { kind: 'summon', uid, card, needed: engine.tributesNeeded(card.level), tributeSel: [] };
  } else if (card.type === 'spell') {
    ui.pendingAction = { kind: 'spell', uid, card };
  } else {
    ui.pendingAction = { kind: 'trap', uid, card };
  }
  render();
}

function onZoneClick(side, kind, idx) {
  if (!engine || engine.state.pendingWindow) return;
  const myIdx = engine.state.turn;
  if (engine.mode === 'ai' && myIdx === 1) return;

  // tribute selection for a pending summon
  if (ui.pendingAction && ui.pendingAction.kind === 'summon' && ui.pendingAction.needed > 0 && side === 'own' && kind === 'monster') {
    const zone = engine.playerAt(myIdx).monsterZone[idx];
    if (!zone) return;
    const sel = ui.pendingAction.tributeSel;
    const pos = sel.indexOf(idx);
    if (pos >= 0) sel.splice(pos, 1);
    else if (sel.length < ui.pendingAction.needed) sel.push(idx);
    render(); return;
  }

  // armed target selection (from a spell)
  if (ui.selectingTarget) {
    if (ui.selectingTarget.side === side && ui.selectingTarget.kind === kind && ui.selectingTarget.valid(idx)) {
      ui.selectingTarget.onPick(idx);
    }
    return;
  }

  // battle: pick an attacker
  if (engine.state.phase === 'battle' && side === 'own' && kind === 'monster') {
    const p = engine.playerAt(myIdx);
    const m = p.monsterZone[idx];
    if (m && m.position === 'attack' && (!m.hasAttacked || (m.hasExtraAttack && !m.extraAttackUsed))) {
      const opp = engine.playerAt(1 - myIdx);
      const hasOppMonsters = opp.monsterZone.some(z => z);
      if (!hasOppMonsters) { markAttacker(myIdx, idx); engine.declareAttack(myIdx, idx, null); afterAction(); return; }
      ui.selectingTarget = {
        side: 'opp', kind: 'monster', hint: 'Chọn quái vật đối phương để tấn công.',
        valid: i => opp.monsterZone[i],
        onPick: (i) => { markAttacker(myIdx, idx); engine.declareAttack(myIdx, idx, i); ui.selectingTarget = null; afterAction(); },
      };
      render(); return;
    }
  }

  // own set trap usable during own battle phase (time_sacrifice)
  if (side === 'own' && kind === 'spelltrap' && engine.state.phase === 'battle') {
    if (engine.getOwnBattleTraps(myIdx).includes(idx)) {
      engine.activateOwnBattleTrap(myIdx, idx);
      Audio2.playTrap();
      afterAction(); return;
    }
  }
}

function toggleDiscardSel(uid) {
  const w = engine.state.pendingWindow;
  if (!w) return;
  const p = engine.playerAt(w.defenderIdx);
  const need = p.hand.length - HAND_LIMIT;
  ui.discardSel = ui.discardSel || [];
  const pos = ui.discardSel.indexOf(uid);
  if (pos >= 0) ui.discardSel.splice(pos, 1);
  else if (ui.discardSel.length < need) ui.discardSel.push(uid);
  render();
}

function isZoneTargetable(side, kind, idx) {
  if (ui.pendingAction && ui.pendingAction.kind === 'summon' && ui.pendingAction.needed > 0 && side === 'own' && kind === 'monster') {
    return !!engine.playerAt(engine.state.turn).monsterZone[idx];
  }
  if (ui.selectingTarget) {
    return ui.selectingTarget.side === side && ui.selectingTarget.kind === kind && ui.selectingTarget.valid(idx);
  }
  return false;
}
function isTributeSelected(idx) {
  return !!(ui.pendingAction && ui.pendingAction.kind === 'summon' && ui.pendingAction.tributeSel.includes(idx));
}

// ---- rendering -----------------------------------------------------------------
function render() {
  const app = document.getElementById('app');
  app.innerHTML = engine ? renderBoard() : renderMenu();
  // mark newly-shown monsters as "animated" so the entrance effect only plays once
  if (engine) {
    for (const p of engine.state.players) {
      for (const m of p.monsterZone) if (m) ui.animatedUids.add(m.uid);
    }
  }
}

function renderMenu() {
  return `
  <div class="menu-screen">
    <div class="menu-title">TRÒ CHƠI BÀI MA THUẬT</div>
    <div class="menu-sub">Triệu hồi quái vật hologram, giăng cạm bẫy, và dùng phép thuật để hạ gục đối thủ còn 0 điểm sinh mệnh. Lấy cảm hứng từ thể loại thẻ bài chiến thuật kinh điển.</div>
    <div class="menu-options">
      <div class="menu-option">
        <h3>⚔ Đấu với AI</h3>
        <p>Một mình đối đầu Ma Pháp Sư AI. Rút bài, triệu hồi, tấn công và dùng phép/bẫy để giành chiến thắng.</p>
        <button class="primary" data-action="start-ai">Bắt đầu</button>
      </div>
      <div class="menu-option">
        <h3>🤝 2 người chơi (cùng máy)</h3>
        <p>Chơi luân phiên trên cùng một máy. Bài trên tay của người không đến lượt sẽ được giấu kín.</p>
        <button class="primary" data-action="start-hotseat">Bắt đầu</button>
      </div>
    </div>
  </div>`;
}

function renderBoard() {
  const s = engine.state;
  const { myIdx, oppIdx } = getSeats();
  const me = engine.playerAt(myIdx), opp = engine.playerAt(oppIdx);

  let html = `<div class="board">
    <div class="topbar"><div class="title-mini">⚔ BÀI MA THUẬT</div><div class="turn-label">Lượt <b>${s.turnCount}</b> — <b>${engine.current().name}</b></div></div>
    ${renderPlayerHeader(opp, 'opp')}
    <div class="hand-strip">${opp.hand.map(() => '<div class="hand-back"></div>').join('')}</div>
    ${renderZoneRow(oppIdx, 'opp', 'spelltrap')}
    ${renderZoneRow(oppIdx, 'opp', 'monster')}
    <div class="midbar">
      ${renderPhaseTrack()}
      <button data-action="next-phase" ${canAdvancePhase() ? '' : 'disabled'}>Qua giai đoạn tiếp theo →</button>
    </div>
    ${renderActionPanel()}
    ${renderZoneRow(myIdx, 'own', 'monster')}
    ${renderZoneRow(myIdx, 'own', 'spelltrap')}
    ${renderPlayerHeader(me, 'me')}
    <div class="hand-strip">${me.hand.map(hc => renderHandCard(hc)).join('')}</div>
  </div>
  <button class="log-toggle" data-action="toggle-log">📜 Nhật ký</button>
  <button class="mute-toggle" data-action="toggle-mute">${Audio2.isMuted() ? '🔇' : '🔊'}</button>
  ${ui.showLog ? renderLog() : ''}
  ${s.pendingWindow ? renderWindowModal() : ''}
  ${s.winner !== null ? renderWinOverlay() : ''}`;
  return html;
}

function renderPlayerHeader(p, cls) {
  const pct = Math.max(0, Math.min(100, (p.life / 8000) * 100));
  const dmg = ui.fx && ui.fx.damages.find(d => d.playerIdx === p.idx);
  const shakeClass = dmg && dmg.amount > 0 ? ' shake' : '';
  const dmgFloat = dmg ? `<div class="dmg-float ${dmg.amount > 0 ? 'dmg' : 'heal'}">${dmg.amount > 0 ? '-' : '+'}${Math.abs(dmg.amount)}</div>` : '';
  return `<div class="player-header ${cls}">
    <div class="name">${p.name}${p.isAI ? ' 🤖' : ''}</div>
    <div class="life-wrap">${dmgFloat}<div class="life-track${shakeClass}"><div class="life-fill${pct < 30 ? ' low' : ''}" style="width:${pct}%"></div></div>
    <div class="life-num">${p.life} / 8000 LP · Mộ: ${p.graveyard.length} · Bộ bài: ${p.deck.length}</div></div>
  </div>`;
}

function renderPhaseTrack() {
  const order = [['draw', 'Rút Bài'], ['main1', 'Chính 1'], ['battle', 'Chiến Đấu'], ['main2', 'Chính 2'], ['end', 'Kết Thúc']];
  return `<div class="phase-track">${order.map(([id, label]) => `<div class="phase-dot${engine.state.phase === id ? ' active' : ''}">${label}</div>`).join('')}</div>`;
}

function canAdvancePhase() {
  const s = engine.state;
  if (s.winner !== null || s.pendingWindow) return false;
  if (engine.mode === 'ai' && s.turn === 1) return false;
  if (ui.pendingAction || ui.selectingTarget) return false;
  return true;
}

function renderZoneRow(playerIdx, side, kind) {
  const p = engine.playerAt(playerIdx);
  const zones = kind === 'monster' ? p.monsterZone : p.spellTrapZone;
  const cells = zones.map((z, idx) => kind === 'monster' ? renderMonsterSlot(playerIdx, side, idx, z) : renderSpellTrapSlot(side, idx, z));
  return `<div class="zone-row${kind === 'spelltrap' ? ' spelltrap-row' : ''}">${cells.join('')}</div>`;
}

function renderMonsterSlot(playerIdx, side, idx, m) {
  const targetable = isZoneTargetable(side, 'monster', idx) ? ' targetable' : '';
  const ghost = ui.fx && ui.fx.ghosts.find(g => g.playerIdx === playerIdx && g.zoneIdx === idx);
  if (!m) {
    if (ghost) {
      const gc = CARD_DB[ghost.cardId];
      return `<div class="zone-slot${targetable}" data-action="zone-click" data-side="${side}" data-kind="monster" data-idx="${idx}">
        <div class="holo-card destroyed-flash">
          <div class="art" style="background-image:url('${gc.img || ''}')"></div>
          <div class="info"><div class="cname">${gc.name}</div></div>
        </div>
      </div>`;
    }
    return `<div class="zone-slot${targetable}" data-action="zone-click" data-side="${side}" data-kind="monster" data-idx="${idx}"></div>`;
  }
  const card = CARD_DB[m.cardId];
  const selected = isTributeSelected(idx) ? ' selected' : '';
  const attackerFlash = (ui.fx && ui.fx.attacker && ui.fx.attacker.playerIdx === playerIdx && ui.fx.attacker.zoneIdx === idx) ? ' atk-flash' : '';
  if (m.faceDown) {
    return `<div class="zone-slot${targetable}" data-action="zone-click" data-side="${side}" data-kind="monster" data-idx="${idx}">
      <div class="holo-card face-down defense${selected}${attackerFlash}"><div class="facedown-glyph">🔮</div><div class="pos-tag">Phòng thủ (úp)</div></div>
    </div>`;
  }
  const animClass = ui.animatedUids.has(m.uid) ? '' : ' holo-summon';
  const spiritClass = (animClass ? ' rising' : '') + (m.position === 'defense' ? ' defense-spirit' : '');
  return `<div class="zone-slot${targetable}" data-action="zone-click" data-side="${side}" data-kind="monster" data-idx="${idx}">
    <div class="holo-spirit${spiritClass}" style="background-image:url('${card.img}')"></div>
    <div class="holo-card ${m.position}${selected}${animClass}${attackerFlash}">
      <div class="badge">${ELEMENTS[card.element].icon}</div>
      <div class="levels">${'★'.repeat(card.level)}</div>
      <div class="art" style="background-image:url('${card.img}')"></div>
      <div class="info"><div class="cname">${card.name}</div><div class="stats"><span>ATK ${engine.effectiveAtk(m)}</span><span>DEF ${engine.effectiveDef(m)}</span></div></div>
      <div class="pos-tag">${m.position === 'attack' ? 'Tấn công' : 'Phòng thủ'}${m.hasAttacked ? ' · đã đánh' : ''}</div>
    </div>
  </div>`;
}

function renderSpellTrapSlot(side, idx, st) {
  const targetable = isZoneTargetable(side, 'spelltrap', idx) ? ' targetable' : '';
  if (!st) return `<div class="zone-slot spelltrap${targetable}" data-action="zone-click" data-side="${side}" data-kind="spelltrap" data-idx="${idx}"></div>`;
  if (side === 'opp') {
    return `<div class="zone-slot spelltrap${targetable}" data-action="zone-click" data-side="opp" data-kind="spelltrap" data-idx="${idx}">
      <div class="st-card facedown"><span class="icon">🂠</span><span class="label">${st.type === 'trap' ? 'Bẫy' : 'Phép'} (úp)</span></div>
    </div>`;
  }
  const card = CARD_DB[st.cardId];
  const canFire = engine.state.phase === 'battle' && engine.getOwnBattleTraps(engine.state.turn).includes(idx);
  return `<div class="zone-slot spelltrap${targetable}" data-action="zone-click" data-side="own" data-kind="spelltrap" data-idx="${idx}">
    <div class="st-card facedown${canFire ? ' settable-pulse' : ''}" title="${card.desc}"><span class="icon">${card.icon}</span><span class="label">${card.name}</span></div>
  </div>`;
}

function renderHandCard(hc) {
  const card = CARD_DB[hc.cardId];
  const selected = ui.selectedHandUid === hc.uid ? ' selected' : '';
  const typeClass = card.type === 'spell' ? ' type-spell' : card.type === 'trap' ? ' type-trap' : '';
  if (card.type === 'creature') {
    return `<div class="hand-card${selected}${typeClass}" data-action="select-hand" data-uid="${hc.uid}">
      <div class="typebadge">${ELEMENTS[card.element].icon} Lv${card.level}</div>
      <div class="art" style="background-image:url('${card.img}')"></div>
      <div class="info"><div class="cname">${card.name}</div><div class="stats">${card.atk}/${card.def}</div></div>
    </div>`;
  }
  return `<div class="hand-card${selected}${typeClass}" data-action="select-hand" data-uid="${hc.uid}">
    <div class="typebadge">${card.type === 'spell' ? 'Phép' : 'Bẫy'}</div>
    <div class="art" style="display:flex;align-items:center;justify-content:center;font-size:1.8rem;">${card.icon}</div>
    <div class="info"><div class="cname">${card.name}</div></div>
  </div>`;
}

function renderActionPanel() {
  const s = engine.state;
  if (s.pendingWindow || s.winner !== null) return `<div class="action-panel"></div>`;
  if (engine.mode === 'ai' && s.turn === 1) return `<div class="action-panel"><span>🤖 Đối thủ đang suy nghĩ...</span></div>`;

  if (ui.selectingTarget) {
    return `<div class="action-panel"><span class="hint">${ui.selectingTarget.hint}</span><button data-action="cancel-action">Hủy</button></div>`;
  }
  const pa = ui.pendingAction;
  if (!pa) {
    const hint = s.phase === 'battle'
      ? 'Chọn quái vật ở tư thế tấn công để tấn công, hoặc qua giai đoạn tiếp theo.'
      : 'Chọn 1 lá bài trên tay để triệu hồi, kích hoạt hoặc úp.';
    return `<div class="action-panel"><span>${hint}</span></div>`;
  }
  if (pa.kind === 'summon') {
    const needed = pa.needed;
    if (needed > 0 && pa.tributeSel.length < needed) {
      return `<div class="action-panel"><span class="hint">Chọn ${needed} quái vật để hiến tế (${pa.tributeSel.length}/${needed})</span><button data-action="cancel-action">Hủy</button></div>`;
    }
    return `<div class="action-panel"><span>${pa.card.name}${needed ? ` (hiến tế ${needed})` : ''}</span>
      <button class="primary" data-action="confirm-summon" data-mode="attack">Triệu Hồi (Tấn công)</button>
      <button data-action="confirm-summon" data-mode="set">Úp (Phòng thủ)</button>
      <button data-action="cancel-action">Hủy</button></div>`;
  }
  if (pa.kind === 'spell') {
    const eff = pa.card.effect;
    if (['drawCards', 'preventDamageOnce', 'directDamage'].includes(eff.type)) {
      return `<div class="action-panel"><span>${pa.card.desc}</span><button class="primary" data-action="activate-hand-spell-instant">Kích hoạt</button><button data-action="cancel-action">Hủy</button></div>`;
    }
    if (eff.type === 'reviveFromGraveyard') {
      const gy = currentGraveyardCreatures();
      if (gy.length === 0) return `<div class="action-panel"><span>Không có quái vật trong Mộ để hồi sinh.</span><button data-action="cancel-action">Hủy</button></div>`;
      return `<div class="action-panel"><span>Chọn quái vật hồi sinh:</span>${gy.map(g => `<button data-action="pick-graveyard" data-idx="${g.idx}">${CARD_DB[g.cardId].name}</button>`).join('')}<button data-action="cancel-action">Hủy</button></div>`;
    }
    const spec = spellTargetSpec(eff, s.turn);
    const ok = spec && hasAnyValidTarget(spec);
    return `<div class="action-panel"><span>${pa.card.desc}</span>
      <button class="primary" data-action="arm-spell-target" ${ok ? '' : 'disabled'}>Chọn mục tiêu</button>
      ${ok ? '' : '<span class="hint">(không có mục tiêu hợp lệ)</span>'}
      <button data-action="cancel-action">Hủy</button></div>`;
  }
  if (pa.kind === 'trap') {
    return `<div class="action-panel"><span>${pa.card.desc}</span><button class="primary" data-action="set-trap">Úp Bài (Cạm Bẫy)</button><button data-action="cancel-action">Hủy</button></div>`;
  }
  return `<div class="action-panel"></div>`;
}

function renderLog() {
  return `<div class="log-panel">${engine.state.log.slice().reverse().map(l => `<div>${l}</div>`).join('')}</div>`;
}

function renderWindowModal() {
  const w = engine.state.pendingWindow;
  const p = engine.playerAt(w.defenderIdx);
  if (w.windowType === 'discardToLimit') {
    const need = p.hand.length - HAND_LIMIT;
    const sel = ui.discardSel || [];
    return `<div class="modal-overlay"><div class="modal"><h3>${p.name}: vượt quá giới hạn bài trên tay</h3>
      <p>Chọn ${need} lá để bỏ vào Mộ.</p>
      <div class="discard-list">${p.hand.map(hc => `<div class="gy-mini" style="outline:${sel.includes(hc.uid) ? '2px solid var(--gold)' : 'none'}" data-action="toggle-discard" data-uid="${hc.uid}"><div class="art" style="background-image:url('${CARD_DB[hc.cardId].img || ''}')"></div><div class="info">${CARD_DB[hc.cardId].name}</div></div>`).join('')}</div>
      <div>Đã chọn: ${sel.length}/${need}</div>
      <button class="primary" data-action="confirm-discard" ${sel.length === need ? '' : 'disabled'}>Xác nhận bỏ bài</button>
    </div></div>`;
  }
  const labels = { onMonsterSummoned: 'Đối phương vừa triệu hồi 1 quái vật.', onAttackDeclared: 'Đối phương vừa tuyên bố tấn công.', onOpponentMainPhaseStart: 'Đầu Main Phase của đối phương.' };
  return `<div class="modal-overlay"><div class="modal"><h3>${p.name}: Kích hoạt Cạm Bẫy?</h3>
    <p>${labels[w.windowType] || ''}</p>
    <div class="choices">
      ${w.eligible.map(zi => { const st = p.spellTrapZone[zi]; const c = CARD_DB[st.cardId]; return `<button class="choice-btn" data-action="resolve-window" data-zone="${zi}">${c.icon} ${c.name}<span class="cd">${c.desc}</span></button>`; }).join('')}
      <button data-action="resolve-window" data-zone="skip">Bỏ qua</button>
    </div>
  </div></div>`;
}

function renderWinOverlay() {
  const s = engine.state;
  const winner = engine.playerAt(s.winner);
  const winnerIsHuman = engine.mode !== 'ai' || s.winner === 0;
  return `<div class="modal-overlay"><div class="modal">
    <div class="win-title ${winnerIsHuman ? 'you' : 'opp'}">${winner.name} chiến thắng!</div>
    <button class="primary" data-action="back-to-menu">Về menu chính</button>
  </div></div>`;
}

initAmbientParticles();
render();
