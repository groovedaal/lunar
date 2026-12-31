# Lunar

A drone instrument by Groovedaal, inspired by the structure of the Elta Music Solar 42N. It is a VST3, AU and standalone app for macOS 13 or later.

Six drones circle a centre at different speeds. A light shines from one side, and each drone gets louder, brighter or higher as it passes through it.

- `Source/Engine.h`: the whole sound engine, plain C++17 with no dependencies, The reverb comes from Warpsynth.
- Keyboard: twelve plates with their own pitch and switch, six drone pads, hold and pitch bend. Plates can play notes, move the drones, or both.
- `Web/`: the interface, shown inside the plugin's window.
- `Web/presets.js`: parameters and presets.
- `Web/design/`: a copy of the shared design system, made by `Tools/sync-design.js`.
- `Plugin/`, `CMakeLists.txt`: the plugin. `Source/WebEditor.*` and `Panel.cmake` show the page in `Web/` inside its window.
- The host sees 63 parameters, in pages of eight: playing, effects, and one page for each drone (`hostOrder()` in `Plugin/Params.cpp`). The others are on the panel and saved with the set.
- `Web/help.js`: the text that explains each control.
- `Assets/`: the icon. `icon.png` is drawn from `icon.svg` with `Tools/icon.swift`.
- The two machines, E and F, have ten sounds: an electronic signal, and nine made of real recordings: gongs, voices, motors, drops, strings, creaks, sighs, gates and rubber soles. There are 22 presets.
- `Source/recordings.wav`: those recordings, cut by `Tools/recordings.py`, which lists every original file.
- Drag a drone to another orbit and the two change places, each taking the speed of its new orbit.
- `Tests/`: `bash engine.sh` checks the engine and the presets in seconds, `swift page.swift` checks the interface on macOS, `bash plugin.sh` checks parameters, saved state and held notes in the plugin.

## Build

Needs CMake and Xcode's command line tools. The first configuration downloads JUCE, and the build installs the VST3 and AU in your user plug-in folders.

    cmake -B build -DCMAKE_BUILD_TYPE=Release
    cmake --build build -j8

## Licence

(c) Copyright 2026. Groovedaal. Lunar is free software under the GNU Affero General Public License, version 3 (see `LICENSE`): you can use, study, change and share it, and any version you share, or offer over a network, must come with its source under the same licence.

It uses JUCE 9, under its AGPLv3 option. The FifteenTwenty typeface, by Stewart C. Russell, is dual-licensed CC0 and WTFPL (stated inside each file).

The recordings are edited: cut, filtered and levelled. They come from:

- Voice: [OM AUM MANTRA MALE CHANT Bb](https://freesound.org/people/CarlosCarty/sounds/522687/) by CarlosCarty, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Throat singing: [Tuvan singers](https://zenodo.org/records/4966580) recorded by Christopher Bergevin and others, CC0.
- Strings, gongs and bowed metal: [Musical Instrument Samples](https://theremin.music.uiowa.edu/MIS.html), University of Iowa Electronic Music Studios, free to use in any project.
- Iron gates, rubber soles, sighs and breathing: CC0 sounds from [BigSoundBank](https://bigsoundbank.com) by Joseph Sardin, Thibaud Vaerman and Denis Chardonnet.
- Doors, wood, engines and water: CC0 sounds from OpenGameArt by w.forster.1, AntumDeluge, laleksic, Spring Spring, YCbCr, jwiese, qubodup, bart, CeoxBlackj and Independent.nu, and public domain ones from Wikimedia Commons by leonmire, MKFI and ezwa (sighs). Links in `Tools/recordings.py`.
