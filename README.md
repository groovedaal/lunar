# Lunar

A drone instrument by Groovedaal, inspired by the structure of the Elta Music Solar 42N. It runs in the browser and as a VST3, AU and standalone app for macOS 13 or later, with the same interface.

Six drones circle a centre at different speeds. A light shines from one side, and each drone gets louder, brighter or higher as it passes through it.

- `Source/Engine.h`: the whole sound engine, plain C++17 with no dependencies, ready to be wrapped as a plugin. The reverb comes from Warpsynth.
- Keyboard: twelve plates with their own pitch and switch, six drone pads, hold and pitch bend. Plates can play notes, move the drones, or both.
- `Web/`: the browser version. `build.sh` compiles the engine to WebAssembly (emsdk 3.1.74). Serve the folder over HTTP and open `index.html`.
- `Web/presets.js`: parameters and presets.
- `Web/design/`: a copy of the shared design system, made by `Tools/sync-design.js`.
- `Plugin/`, `CMakeLists.txt`: the plugin. `Source/WebEditor.*` and `Panel.cmake` show the page in `Web/` inside its window.
- `Web/help.js`: the text that explains each control.
- `Tests/`: `swift page.swift` checks the interface on macOS, `node checks.js` for robustness, `node render.js <folder> <seconds>` to render every preset.
