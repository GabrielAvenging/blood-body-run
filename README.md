# Blood Body Run

A Temple Run-style endless runner through the human body. You ride a red blood cell in three lanes, switching, jumping, and sliding past body hazards while the route loops through the heart, arteries, lungs, brain, stomach, and intestines.

Play: [https://gabrielavenging.github.io/blood-body-run/](https://gabrielavenging.github.io/blood-body-run/)

![Blood Body Run gameplay](docs/screenshot.png)

## How to play

- **Desktop:** Left/Right or A/D change lane. Up, W, or Space jumps. Down or S slides. Space or Enter starts a run.
- **Phone:** swipe left or right to change lane, swipe up to jump, swipe down to slide. Tap to start.
- Collect oxygen bubbles and nutrients. Speed rises with distance.
- Score and best score are stored in the browser with `localStorage`.
- Each zone shows a short anatomy fact when you enter it.
- Grab shield, boost, magnet, and 2x power-ups. Chain pickups and near-misses for a combo.
- An original funk groove plays from the first tap or key. Mute is saved in the browser.

## What is written in Blood

Game state, lanes, jumping and sliding, obstacle and pickup spawning, collisions, scoring, and zone progression live in Blood (`game.blood`) and compile to WebAssembly.

The browser host is HTML, CSS, and JavaScript:

- WebGL draws the third-person 3D view: vessel tunnels, zone dressing, low-poly obstacles, lighting, and fog.
- If WebGL is unavailable, a Canvas 2D renderer draws a perspective tunnel and lanes so the run stays playable.
- Keyboard, swipe, HUD, anatomy facts, and `localStorage` stay in the host.

Blood 0.0.22 can compile this game logic to `wasm32-unknown-unknown`, but it does not currently provide a browser canvas, WebGL, DOM, touch, or `localStorage` API. Those pieces stay in the thin JS host. High score persistence is therefore in JavaScript, while the score itself is simulated in Blood.

## Build

Needs Blood 0.0.22, Clang, and `wasm-ld` (`lld`).

```sh
curl -fsSLO https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh && sh install.sh
export PATH="$HOME/.blood/bin:$PATH"
bash scripts/build.sh
python3 -m http.server --directory dist 8080
```

Then open `http://127.0.0.1:8080/`.

`scripts/build.sh` runs `blood test`, `blood check`, builds `dist/game.wasm`, and copies the web host into `dist/`.

GitHub Pages serves the committed game files from the root of `main`: `index.html`, the JS and CSS, `game.wasm`, and `.nojekyll`.

## Credits

Written for the [Blood](https://github.com/anomalyco/blood) programming language by [Anomaly](https://github.com/anomalyco). Blood is MIT licensed and currently pre-alpha.

This project is MIT licensed. See [LICENSE](LICENSE).
