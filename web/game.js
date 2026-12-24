(function () {
  const SNAP = 376;
  const HEADER = 16;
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
  const KEY = "blood-body-run-best";

  const canvas = document.getElementById("view");
  const overlay = document.getElementById("overlay");
  const startBtn = document.getElementById("start");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const zoneEl = document.getElementById("zone");
  const factEl = document.getElementById("fact");

  let best = Number(localStorage.getItem(KEY) || "0") || 0;
  bestEl.textContent = String(best);

  const input = { bits: 0, pulse: 0 };
  function press(bit) { input.pulse |= bit; }
  function setHold(bit, on) {
    if (on) input.bits |= bit;
    else input.bits &= ~bit;
  }

  window.addEventListener("keydown", (e) => {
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
  });

  let touch = null;
  canvas.addEventListener("pointerdown", (e) => {
    touch = { x: e.clientX, y: e.clientY, t: Date.now() };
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

  startBtn.addEventListener("click", () => press(16));

  function readSnap(f32) {
    const obstacles = [];
    const pickups = [];
    const nObs = f32[11] | 0;
    const nPick = f32[12] | 0;
    for (let i = 0; i < nObs && i < OBS; i++) {
      const b = HEADER + i * 6;
      obstacles.push({
        kind: f32[b] | 0,
        lane: f32[b + 1] | 0,
        z: f32[b + 2],
        y: f32[b + 3],
        h: f32[b + 4],
        phase: f32[b + 5],
      });
    }
    const p0 = HEADER + OBS * 6;
    for (let i = 0; i < nPick && i < PICK; i++) {
      const b = p0 + i * 5;
      if ((f32[b + 4] | 0) === 0) continue;
      pickups.push({
        kind: f32[b] | 0,
        lane: f32[b + 1] | 0,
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
      obstacles,
      pickups,
    };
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
      const dt = Math.min(50, now - last);
      last = now;
      const bits = input.bits | input.pulse;
      input.pulse = 0;
      e.game_tick(handle, dt | 0, bits >>> 0);
      e.game_snapshot(handle, ptr, SNAP);
      const snap = readSnap(new Float32Array(e.memory.buffer, ptr, SNAP));
      renderer.draw(snap);
      scoreEl.textContent = String(snap.score);
      if (snap.score > best) {
        best = snap.score;
        localStorage.setItem(KEY, String(best));
      }
      bestEl.textContent = String(best);
      const zone = BodyRunRender.ZONE[snap.zone] || BodyRunRender.ZONE[0];
      zoneEl.textContent = zone.name;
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
          overlay.querySelector("h1").textContent = snap.phase === 2 ? "Run over" : "Blood Body Run";
          startBtn.textContent = snap.phase === 2 ? "Run again" : "Start run";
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
