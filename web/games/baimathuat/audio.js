// ==========================================================================
// TRÒ CHƠI BÀI MA THUẬT — synthesized music & SFX (Web Audio API, no assets)
// ==========================================================================

const Audio2 = (() => {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let sfxGain = null;
  let musicNodes = [];
  let musicTimer = null;
  let muted = false;

  function ensureCtx() {
    if (ctx) return ctx;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 1;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.22;
    musicGain.connect(master);
    sfxGain = ctx.createGain();
    sfxGain.gain.value = 0.55;
    sfxGain.connect(master);
    return ctx;
  }

  function init() {
    ensureCtx();
    if (ctx.state === 'suspended') ctx.resume();
  }

  function toggleMute() {
    muted = !muted;
    if (master) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.05);
    return muted;
  }
  function isMuted() { return muted; }

  // ---- low-level helpers -----------------------------------------------------
  function tone({ freq, type = 'sine', start = 0, duration = 0.2, gain = 0.3, attack = 0.01, decay = 0.15, filterFreq = null, detune = 0 }) {
    const t0 = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    osc.detune.value = detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
    let node = osc;
    if (filterFreq) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filterFreq;
      osc.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(sfxGain);
    osc.start(t0);
    osc.stop(t0 + attack + decay + 0.05);
    return { osc, g };
  }

  function pitchDrop({ freqFrom, freqTo, type = 'sawtooth', start = 0, duration = 0.18, gain = 0.35, detune = 0 }) {
    const t0 = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.detune.value = detune;
    osc.frequency.setValueAtTime(freqFrom, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t0 + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  function playMotif(notes, { type = 'sine', noteDur = 0.22, gap = 0.09, gain = 0.16, detune = 0, startOffset = 0 } = {}) {
    notes.forEach((f, i) => tone({ freq: f, type, duration: noteDur, gain, start: startOffset + i * gap, detune }));
  }

  function noiseBurst({ start = 0, duration = 0.25, gain = 0.35, filterFreqFrom = 4000, filterFreqTo = 300 }) {
    const t0 = ctx.currentTime + start;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(filterFreqFrom, t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(80, filterFreqTo), t0 + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(f); f.connect(g); g.connect(sfxGain);
    src.start(t0);
  }

  // ---- sound effects ----------------------------------------------------------
  function playAttack() {
    ensureCtx();
    pitchDrop({ freqFrom: 900, freqTo: 140, type: 'sawtooth', duration: 0.12, gain: 0.28 });
    noiseBurst({ duration: 0.12, gain: 0.25, filterFreqFrom: 3500, filterFreqTo: 900 });
  }

  function playDestroy() {
    ensureCtx();
    noiseBurst({ duration: 0.5, gain: 0.4, filterFreqFrom: 2500, filterFreqTo: 90 });
    pitchDrop({ freqFrom: 260, freqTo: 40, type: 'square', duration: 0.45, gain: 0.3 });
  }

  function playDamage() {
    ensureCtx();
    pitchDrop({ freqFrom: 180, freqTo: 55, type: 'sine', duration: 0.22, gain: 0.4 });
    noiseBurst({ duration: 0.15, gain: 0.2, filterFreqFrom: 800, filterFreqTo: 150 });
  }

  function playHeal() {
    ensureCtx();
    tone({ freq: 523.25, type: 'sine', duration: 0.18, gain: 0.22, start: 0 });
    tone({ freq: 659.25, type: 'sine', duration: 0.22, gain: 0.22, start: 0.08 });
    tone({ freq: 783.99, type: 'sine', duration: 0.28, gain: 0.2, start: 0.16 });
  }

  function playSummon() {
    ensureCtx();
    noiseBurst({ duration: 0.35, gain: 0.16, filterFreqFrom: 500, filterFreqTo: 5000 });
    tone({ freq: 220, type: 'triangle', duration: 0.4, gain: 0.18, filterFreq: 2000 });
    tone({ freq: 440, type: 'sine', duration: 0.3, gain: 0.15, start: 0.05 });
  }

  function playSpell() {
    ensureCtx();
    const notes = [660, 880, 1108, 1320];
    notes.forEach((f, i) => tone({ freq: f, type: 'sine', duration: 0.16, gain: 0.16, start: i * 0.05 }));
  }

  function playTrap() {
    ensureCtx();
    pitchDrop({ freqFrom: 1200, freqTo: 300, type: 'square', duration: 0.1, gain: 0.25 });
    tone({ freq: 200, type: 'square', duration: 0.15, gain: 0.18, start: 0.08 });
  }

  function playSet() {
    ensureCtx();
    tone({ freq: 300, type: 'triangle', duration: 0.1, gain: 0.12 });
  }

  function playPhase() {
    ensureCtx();
    tone({ freq: 500, type: 'sine', duration: 0.08, gain: 0.1 });
  }

  // ---- per-element monster identity (summon/attack/destroy) --------------------
  const ELEMENT_PROFILES = {
    fire: {
      motif: [392, 523.25, 659.25], motifType: 'sawtooth', motifGap: 0.07,
      atkFrom: 1400, atkTo: 260, atkType: 'sawtooth', atkNoiseFrom: 6000, atkNoiseTo: 1500,
      destroyFrom: 320, destroyTo: 40, destroyType: 'square', destroyNoiseFrom: 3200, destroyNoiseTo: 200,
    },
    water: {
      motif: [523.25, 466.16, 392], motifType: 'sine', motifGap: 0.15,
      atkFrom: 700, atkTo: 220, atkType: 'sine', atkNoiseFrom: 2000, atkNoiseTo: 500,
      destroyFrom: 200, destroyTo: 60, destroyType: 'sine', destroyNoiseFrom: 1200, destroyNoiseTo: 150,
    },
    wind: {
      motif: [880, 1046.5, 1318.51], motifType: 'triangle', motifGap: 0.06,
      atkFrom: 2000, atkTo: 500, atkType: 'triangle', atkNoiseFrom: 7000, atkNoiseTo: 2500,
      destroyFrom: 500, destroyTo: 100, destroyType: 'triangle', destroyNoiseFrom: 6000, destroyNoiseTo: 400,
    },
    earth: {
      motif: [130.81, 155.56, 174.61], motifType: 'triangle', motifGap: 0.24,
      atkFrom: 220, atkTo: 45, atkType: 'square', atkNoiseFrom: 900, atkNoiseTo: 100,
      destroyFrom: 90, destroyTo: 25, destroyType: 'square', destroyNoiseFrom: 700, destroyNoiseTo: 60,
    },
    light: {
      motif: [523.25, 659.25, 783.99, 1046.5], motifType: 'sine', motifGap: 0.09,
      atkFrom: 1600, atkTo: 700, atkType: 'sine', atkNoiseFrom: 5000, atkNoiseTo: 3000,
      destroyFrom: 700, destroyTo: 300, destroyType: 'sine', destroyNoiseFrom: 2200, destroyNoiseTo: 800,
    },
    dark: {
      motif: [220, 233.08, 277.18], motifType: 'sawtooth', motifGap: 0.19, motifDetune: -18,
      atkFrom: 300, atkTo: 45, atkType: 'sawtooth', atkDetune: -20, atkNoiseFrom: 1500, atkNoiseTo: 150,
      destroyFrom: 140, destroyTo: 25, destroyType: 'sawtooth', destroyDetune: -25, destroyNoiseFrom: 900, destroyNoiseTo: 50,
    },
  };

  function playSummonFor(element) {
    ensureCtx();
    const p = ELEMENT_PROFILES[element];
    if (!p) return playSummon();
    noiseBurst({ duration: 0.3, gain: 0.14, filterFreqFrom: p.atkNoiseTo, filterFreqTo: p.atkNoiseFrom });
    playMotif(p.motif, { type: p.motifType, gap: p.motifGap, gain: 0.15, detune: p.motifDetune || 0, startOffset: 0.05 });
  }

  function playAttackFor(element) {
    ensureCtx();
    const p = ELEMENT_PROFILES[element];
    if (!p) return playAttack();
    pitchDrop({ freqFrom: p.atkFrom, freqTo: p.atkTo, type: p.atkType, duration: 0.14, gain: 0.3, detune: p.atkDetune || 0 });
    noiseBurst({ duration: 0.14, gain: 0.22, filterFreqFrom: p.atkNoiseFrom, filterFreqTo: p.atkNoiseTo });
  }

  function playDestroyFor(element) {
    ensureCtx();
    const p = ELEMENT_PROFILES[element];
    if (!p) return playDestroy();
    noiseBurst({ duration: 0.45, gain: 0.35, filterFreqFrom: p.destroyNoiseFrom, filterFreqTo: p.destroyNoiseTo });
    pitchDrop({ freqFrom: p.destroyFrom, freqTo: p.destroyTo, type: p.destroyType, duration: 0.4, gain: 0.28, detune: p.destroyDetune || 0 });
  }

  function playWin() {
    ensureCtx();
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone({ freq: f, type: 'triangle', duration: 0.35, gain: 0.22, start: i * 0.12 }));
  }

  function playLose() {
    ensureCtx();
    [392, 349.23, 293.66, 220].forEach((f, i) => tone({ freq: f, type: 'sawtooth', duration: 0.4, gain: 0.2, start: i * 0.15, filterFreq: 800 }));
  }

  function playIntroSting() {
    ensureCtx();
    const t0 = ctx.currentTime;
    // rising energy sweep (tension build)
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, t0);
    osc.frequency.exponentialRampToValueAtTime(900, t0 + 0.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.65);
    osc.connect(g); g.connect(sfxGain);
    osc.start(t0); osc.stop(t0 + 0.7);
    // impact + bright resolving chime (reveal hit)
    noiseBurst({ start: 0.55, duration: 0.5, gain: 0.4, filterFreqFrom: 5000, filterFreqTo: 200 });
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
      tone({ freq: f, type: 'triangle', duration: 0.9, gain: 0.16, start: 0.55 + i * 0.02, attack: 0.005, decay: 0.85 })
    );
  }

  // ---- ambient background music ------------------------------------------------
  // A slow, generative minor-key drone with an occasional arpeggio flourish —
  // deliberately non-melodic-loopy so it doesn't grate over a long session.
  const DRONE_FREQS = [110, 130.81, 164.81]; // A2, C3, E3 (Am)
  const ARPEGGIO = [220, 261.63, 329.63, 392, 329.63, 261.63]; // Am7-ish run

  function startMusic() {
    ensureCtx();
    stopMusic();
    for (const f of DRONE_FREQS) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.05 + Math.random() * 0.05;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 3;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.detune);
      const g = ctx.createGain();
      g.gain.value = 0.05;
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 900;
      osc.connect(filt); filt.connect(g); g.connect(musicGain);
      osc.start(); lfo.start();
      musicNodes.push(osc, lfo);
    }
    const playArpeggioFlourish = () => {
      if (!musicNodes.length) return;
      const startDelay = 0;
      ARPEGGIO.forEach((f, i) => {
        const t0 = ctx.currentTime + startDelay + i * 0.28;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(0.06, t0 + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9);
        osc.connect(g); g.connect(musicGain);
        osc.start(t0); osc.stop(t0 + 1);
      });
      musicTimer = setTimeout(playArpeggioFlourish, 9000 + Math.random() * 6000);
    };
    musicTimer = setTimeout(playArpeggioFlourish, 4000);
  }

  function stopMusic() {
    clearTimeout(musicTimer);
    musicTimer = null;
    for (const n of musicNodes) { try { n.stop(); } catch (e) {} }
    musicNodes = [];
  }

  return {
    init, toggleMute, isMuted, startMusic, stopMusic,
    playAttack, playDestroy, playDamage, playHeal, playSummon, playSpell, playTrap, playSet, playPhase, playWin, playLose,
    playSummonFor, playAttackFor, playDestroyFor, playIntroSting,
  };
})();
