# Lunar

A drone instrument by Groovedaal, inspired by the structure of the Elta Music Solar 42N. Step 1: a sound prototype that runs in the browser.

Six drones circle a centre at different speeds. A light shines from one side, and each drone gets louder, brighter or higher as it passes through it.

- `Source/Engine.h`: the whole sound engine, plain C++17 with no dependencies, ready to be wrapped as a plugin. The reverb comes from Warpsynth.
- Keyboard: twelve plates with their own pitch and switch, six drone pads, hold and pitch bend. Plates can play notes, move the drones, or both.
- `Web/`: the browser version. `build.sh` compiles the engine to WebAssembly (emsdk 3.1.74). Serve the folder over HTTP and open `index.html`.
- `Web/presets.js`: parameters and presets.
- `Tests/`: `node checks.js` for robustness, `node render.js <folder> <seconds>` to render every preset.
