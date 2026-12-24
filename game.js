(function () {
  const SNAP = 432;
  const HEADER = 32;
  const OBS = 40;
  const PICK = 24;
  const FACTS = [
    "The heart has four chambers. The right side sends blood to the lungs, and the left side sends blood to the rest of the body.",
    "Arteries carry blood away from the heart. Their thick elastic walls stretch with each heartbeat and help keep flow moving forward.",
    "In the alveoli, oxygen crosses a thin membrane into the blood, and carbon dioxide moves out of the blood into the air.",
    "Neurons send brief electrical impulses along their length. At a synapse, chemical messengers carry the signal to the next cell.",
    "The stomach mixes food with acid and enzymes, turning a meal into a thick liquid that can move into the intestine.",
    "Most nutrients are absorbed in the small intestine. Folds and tiny villi give its lining a very large surface area.",
  ];
  const ZONE_NAMES = ["Heart chambers", "Arteries", "Lung alveoli", "Brain neurons", "Stomach", "Intestines"];
  const KEY = "blood-body-run-best";

  const canvas = document.getElementById("view");
  const fx = document.getElementById("fx");
  const overlay = document.getElementById("overlay");
  const startBtn = document.getElementById("start");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const zoneEl = document.getElementById("zone");
  const factEl = document.getElementById("fact");
  const comboEl = document.getElementById("combo");
  const bannerEl = document.getElementById("banner");
  const callEl = document.getElementById("close-call");
  const muteBtn = document.getElementById("mute");
  const overScore = document.getElementById("over-score");
  const overBest = document.getElementById("over-best");
  const powerEl = document.getElementById("powers");

  let best = Number(localStorage.getItem(KEY) || "0") || 0;
  bestEl.textContent = String(best);
  muteBtn.textContent = BodyRunAudio.muted() ? "Unmute" : "Mute";

  const input = { bits: 0, pulse: 0 };
  function press(bit) { input.pulse |= bit; }
  function unlockAudio() {
    BodyRunAudio.unlock();
    BodyRunAudio.start();
  }

  window.addEventListener("keydown", (e) => {
    unlockAudio();
    if (e.repeat) return;
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") press(1);
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") press(2);
    if (e.key === "ArrowUp" || e.key === "w" || e.key === "W" || e.key === " ") {
      e.preventDefault();
      press(4);
      press(16);
    }
    if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") press(8);
    if (e.key === "Enter") press(16);
    if (e.key === "m" || e.key === "M") muteBtn.click();
  });

  let touch = null;
  canvas.addEventListener("pointerdown", (e) => {
    unlockAudio();
    touch = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener("pointerup", (e) => {
    if (!touch) return;
    const dx = e.clientX - touch.x;
    const dy = e.clientY - touch.y;
    touch = null;
    if (Math.hypot(dx, dy) < 24) {
      press(16);
      return;
    }
    if (Math.abs(dx) > Math.abs(dy)) press(dx < 0 ? 1 : 2);
    else press(dy < 0 ? 4 : 8);
  });

  startBtn.addEventListener("click", () => { unlockAudio(); press(16); });
  muteBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    unlockAudio();
    muteBtn.textContent = BodyRunAudio.toggle() ? "Unmute" : "Mute";
  });

  function readSnap(f32) {
    const obstacles = [];
    const pickups = [];
    const nObs = f32[11] | 0;
    const nPick = f32[12] | 0;
    for (let i = 0; i < nObs && i < OBS; i++) {
      const b = HEADER + i * 7;
      obstacles.push({
        kind: f32[b] | 0,
        lane: f32[b + 1],
        z: f32[b + 2],
        y: f32[b + 3],
        h: f32[b + 4],
        phase: f32[b + 5],
      });
    }
    const p0 = HEADER + OBS * 7;
    for (let i = 0; i < nPick && i < PICK; i++) {
      const b = p0 + i * 5;
      if ((f32[b + 4] | 0) === 0) continue;
      pickups.push({
        kind: f32[b] | 0,
        lane: f32[b + 1],
        z: f32[b + 2],
        y: f32[b + 3],
      });
    }
    return {
      phase: f32[0] | 0,
      score: f32[1] | 0,
      distance: f32[2],
      speed: f32[3],
      lane: f32[4] | 0,
      laneX: f32[5],
      jumpY: f32[6],
      sliding: f32[7] | 0,
      zone: f32[8] | 0,
      zoneFlash: f32[9],
      time: f32[10],
      hitFlash: f32[13],
      combo: f32[16] | 0,
      mult: f32[17] | 0,
      shield: f32[18] | 0,
      boost: f32[19],
      magnet: f32[20],
      doub: f32[21],
      events: f32[22] | 0,
      close: f32[23],
      shake: f32[24],
      obstacles,
      pickups,
    };
  }

  const particles = [];
  function burst(color) {
    for (let i = 0; i < 10; i++) {
      particles.push({
        x: 0.5 + (Math.random() - 0.5) * 0.2,
        y: 0.62,
        vx: (Math.random() - 0.5) * 0.4,
        vy: -Math.random() * 0.35,
        life: 0.45,
        color,
      });
    }
  }

  function drawFx(dt) {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    const w = Math.max(1, Math.floor(fx.clientWidth * dpr));
    const h = Math.max(1, Math.floor(fx.clientHeight * dpr));
    if (fx.width !== w || fx.height !== h) { fx.width = w; fx.height = h; }
    const ctx = fx.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.5 * dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, p.life * 2);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, 3 * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function handleEvents(snap) {
    const ev = snap.events;
    if (ev & 1) { BodyRunAudio.sfx("pickup"); burst("#8ed8ff"); }
    if (ev & 2) BodyRunAudio.sfx("whoosh");
    if (ev & 4) BodyRunAudio.sfx("jump");
    if (ev & 8) { BodyRunAudio.sfx("hit"); burst("#ff6b6b"); }
    if (ev & 16) BodyRunAudio.sfx("combo");
    if (ev & 32) { BodyRunAudio.sfx("close"); callEl.classList.remove("hidden"); }
    if (ev & 64) { BodyRunAudio.sfx("power"); burst("#f0c44a"); }
    if (ev & 128) {
      BodyRunAudio.sfx("zone");
      bannerEl.textContent = ZONE_NAMES[snap.zone] || ZONE_NAMES[0];
      bannerEl.classList.remove("hidden");
    }
    if (snap.close <= 0) callEl.classList.add("hidden");
    if (snap.zoneFlash <= 0) bannerEl.classList.add("hidden");
  }

  async function boot() {
    const renderer = BodyRunRender.create(canvas);
    const note = document.getElementById("accel-note");
    if (note) note.classList.toggle("hidden", renderer.mode !== "2d");
    const wasmUrl = new URL("game.wasm", window.location.href).href;
    const resp = await fetch(wasmUrl);
    if (!resp.ok) throw new Error("Could not load game.wasm");
    const bytes = await resp.arrayBuffer();
    const magic = new Uint8Array(bytes, 0, 4);
    if (magic[0] !== 0x00 || magic[1] !== 0x61 || magic[2] !== 0x73 || magic[3] !== 0x6d) {
      throw new Error("game.wasm did not load as WebAssembly");
    }
    const { instance } = await WebAssembly.instantiate(bytes, {});
    const e = instance.exports;
    if (typeof e.__wasm_call_ctors === "function") e.__wasm_call_ctors();
    const handle = e.game_boot(Date.now() >>> 0);
    const ptr = e.blood_alloc(SNAP * 4, 16) >>> 0;
    let last = performance.now();
    let lastZone = -1;
    let lastPhase = -1;

    function frame(now) {
      const dtMs = Math.min(50, now - last);
      const dt = dtMs / 1000;
      last = now;
      const bits = input.bits | input.pulse;
      input.pulse = 0;
      e.game_tick(handle, dtMs | 0, bits >>> 0);
      e.game_snapshot(handle, ptr, SNAP);
      const snap = readSnap(new Float32Array(e.memory.buffer, ptr, SNAP));
      const shake = snap.shake * 10;
      canvas.style.transform = shake > 0.05 ? `translate(${(Math.random() - 0.5) * shake}px, ${(Math.random() - 0.5) * shake}px)` : "";
      renderer.draw(snap);
      drawFx(dt);
      handleEvents(snap);
      BodyRunAudio.setZone(snap.zone);
      BodyRunAudio.setSpeed(snap.speed);
      scoreEl.textContent = String(snap.score);
      comboEl.textContent = snap.combo > 1 ? `${snap.combo} combo  x${snap.mult}` : "";
      const powers = [];
      if (snap.shield) powers.push("Shield");
      if (snap.boost > 0) powers.push("Boost");
      if (snap.magnet > 0) powers.push("Magnet");
      if (snap.doub > 0) powers.push("2x");
      powerEl.textContent = powers.join(" · ");
      if (snap.score > best) {
        best = snap.score;
        localStorage.setItem(KEY, String(best));
      }
      bestEl.textContent = String(best);
      zoneEl.textContent = ZONE_NAMES[snap.zone] || ZONE_NAMES[0];
      if (snap.zone !== lastZone || snap.zoneFlash > 2.8) {
        factEl.textContent = FACTS[snap.zone] || FACTS[0];
        factEl.classList.toggle("hidden", snap.phase === 0);
        lastZone = snap.zone;
      }
      if (snap.zoneFlash <= 0 && snap.phase === 1) factEl.classList.add("hidden");
      if (snap.phase !== lastPhase) {
        if (snap.phase === 1) overlay.classList.add("hidden");
        else {
          overlay.classList.remove("hidden");
          const over = snap.phase === 2;
          overlay.querySelector("h1").textContent = over ? "Run over" : "Blood Body Run";
          startBtn.textContent = over ? "Play Again" : "Start run";
          overScore.textContent = over ? `Score ${snap.score}` : "";
          overBest.textContent = over ? `Best ${best}` : "";
        }
        lastPhase = snap.phase;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  boot().catch((err) => {
    overlay.classList.remove("hidden");
    overlay.querySelector("p").textContent = String(err && err.message ? err.message : err);
  });
})();
