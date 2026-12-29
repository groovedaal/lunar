#!/bin/bash
# Builds and runs the checks on the plugin, in build-tests/. It installs nothing. Usage: bash Tests/plugin.sh
set -euo pipefail
cd "$(dirname "$0")/.."
JUCE=(); [ -d build/_deps/juce-src ] && JUCE=(-DFETCHCONTENT_SOURCE_DIR_JUCE="$PWD/build/_deps/juce-src")   # reuse the download
cmake -S . -B build-tests -DCMAKE_BUILD_TYPE=Release -DLUNAR_TESTS=ON ${JUCE[@]+"${JUCE[@]}"} >/dev/null
cmake --build build-tests --target LunarTests -j "$(sysctl -n hw.ncpu)" >build-tests/tests-build.log 2>&1 || { grep -E "error|Error" build-tests/tests-build.log; exit 1; }
build-tests/LunarTests_artefacts/Release/LunarTests
