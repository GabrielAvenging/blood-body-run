(function (global) {
  const MUTE_KEY = "blood-body-run-mute";
  const state = {
    ctx: null,
    master: null,
    music: null,
    sfx: null,
    muted: localStorage.getItem(MUTE_KEY) === "1",
    playing: false,
    nextTime: 0,
    step: 0,
    zone: 0,
    speed: 12,
    timer: 0,
  };

  function midi(n) {
    return 440 * Math.pow(2, (n - 69) / 12);
  }

  function envGain(ctx, t, peak, attack, release) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
    return g;
  }

  function tone(freq, t, dur, type, peak, dest) {
    const ctx = state.ctx;
    const osc = ctx.createOscillator();
    const g = envGain(ctx, t, peak, 0.01, dur);
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  function noise(t, dur, peak, hp) {
    const ctx = state.ctx;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = hp;
    const g = envGain(ctx, t, peak, 0.005, dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(state.music);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  function kick(t) {
    const ctx = state.ctx;
    const osc = ctx.createOscillator();
    const g = envGain(ctx, t, 0.9, 0.004, 0.16);
    osc.frequency.setValueAtTime(148, t);
    osc.frequency.exponentialRampToValueAtTime(46, t + 0.14);
    osc.connect(g);
    g.connect(state.music);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  function bass(t, note, dur) {
    const ctx = state.ctx;
    const osc = ctx.createOscillator();
    const g = envGain(ctx, t, 0.34, 0.008, dur);
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(midi(note), t);
    osc.frequency.exponentialRampToValueAtTime(midi(note) * 0.98, t + 0.05);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(700, t);
    filter.frequency.exponentialRampToValueAtTime(180, t + dur);
    osc.connect(filter);
    filter.connect(g);
    g.connect(state.music);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  function clav(t, notes) {
    const ctx = state.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(900, t);
    filter.frequency.exponentialRampToValueAtTime(1800, t + 0.08);
    filter.Q.value = 4;
    const g = envGain(ctx, t, 0.16, 0.005, 0.16);
    filter.connect(g);
    g.connect(state.music);
    for (const n of notes) {
      const osc = ctx.createOscillator();
      osc.type = "square";
      osc.frequency.value = midi(n);
      osc.connect(filter);
      osc.start(t);
      osc.stop(t + 0.2);
    }
  }

  const GROOVES = [
    { root: 38, kick: [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], hat: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], bass: [0, 0, 12, 0, 0, 7, 0, 10, 0, 0, 12, 0, 7, 0, 5, 0], chord: [0, 3, 7] },
    { root: 36, kick: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0], hat: [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1], bass: [0, 0, 0, 7, 0, 0, 10, 0, 0, 12, 0, 0, 7, 0, 3, 0], chord: [0, 4, 7] },
    { root: 41, kick: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0], hat: [1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1], bass: [0, 7, 0, 0, 12, 0, 0, 7, 0, 0, 5, 0, 0, 3, 0, 0], chord: [0, 5, 7] },
    { root: 43, kick: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0], hat: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0], bass: [0, 0, 12, 0, 0, 0, 7, 0, 0, 10, 0, 0, 12, 0, 0, 7], chord: [0, 3, 10] },
    { root: 34, kick: [1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1], hat: [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0], bass: [0, 0, 0, 5, 0, 7, 0, 0, 0, 0, 10, 0, 0, 7, 0, 5], chord: [0, 3, 7] },
    { root: 39, kick: [1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0], hat: [1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1], bass: [0, 0, 7, 0, 0, 12, 0, 10, 0, 0, 7, 0, 5, 0, 0, 3], chord: [0, 4, 7] },
  ];

  function tempo() {
    return Math.max(96, Math.min(148, 94 + state.speed * 1.8));
  }

  function schedule() {
    if (!state.playing || !state.ctx) return;
    const stepDur = 60 / tempo() / 4;
    while (state.nextTime < state.ctx.currentTime + 0.12) {
      const g = GROOVES[state.zone] || GROOVES[0];
      const i = state.step % 16;
      const t = state.nextTime;
      if (g.kick[i]) kick(t);
      if (g.snare[i]) noise(t, 0.12, 0.28, 1200);
      if (g.hat[i]) noise(t, 0.04, i % 2 ? 0.05 : 0.09, 6000);
      if (g.bass[i]) bass(t, g.root + g.bass[i], 0.16);
      if (i === 0 || i === 6 || i === 10) clav(t, g.chord.map((n) => g.root + 24 + n));
      state.nextTime += stepDur;
      state.step += 1;
    }
  }

  function unlock() {
    if (!state.ctx) {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      state.ctx = ctx;
      state.master = ctx.createGain();
      state.music = ctx.createGain();
      state.sfx = ctx.createGain();
      state.music.gain.value = 0.55;
      state.sfx.gain.value = 0.7;
      state.music.connect(state.master);
      state.sfx.connect(state.master);
      state.master.connect(ctx.destination);
    }
    if (state.ctx.state === "suspended") state.ctx.resume();
    applyMute();
  }

  function applyMute() {
    if (!state.master) return;
    state.master.gain.value = state.muted ? 0 : 1;
  }

  function start() {
    unlock();
    if (state.playing) return;
    state.playing = true;
    state.step = 0;
    state.nextTime = state.ctx.currentTime + 0.05;
    state.timer = setInterval(schedule, 25);
  }

  function setZone(zone) { state.zone = zone | 0; }
  function setSpeed(speed) { state.speed = speed; }

  function blip(freq, dur, type, peak) {
    if (!state.ctx || state.muted) return;
    tone(freq, state.ctx.currentTime, dur, type, peak, state.sfx);
  }

  function sfx(kind) {
    if (!state.ctx) return;
    if (kind === "pickup") blip(740, 0.09, "triangle", 0.22);
    if (kind === "power") { blip(520, 0.08, "square", 0.16); blip(780, 0.12, "square", 0.14); }
    if (kind === "whoosh") blip(220, 0.08, "sawtooth", 0.08);
    if (kind === "jump") blip(340, 0.1, "triangle", 0.16);
    if (kind === "hit") blip(90, 0.22, "sawtooth", 0.28);
    if (kind === "combo") { blip(660, 0.07, "square", 0.12); blip(880, 0.1, "square", 0.12); }
    if (kind === "close") { blip(980, 0.06, "triangle", 0.14); blip(1240, 0.1, "triangle", 0.12); }
    if (kind === "zone") { blip(392, 0.12, "triangle", 0.14); blip(523, 0.16, "triangle", 0.12); }
  }

  function toggle() {
    state.muted = !state.muted;
    localStorage.setItem(MUTE_KEY, state.muted ? "1" : "0");
    unlock();
    applyMute();
    return state.muted;
  }

  global.BodyRunAudio = {
    unlock,
    start,
    setZone,
    setSpeed,
    sfx,
    toggle,
    muted: () => state.muted,
  };
})(window);
