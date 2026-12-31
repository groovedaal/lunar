#!/bin/bash
# Checks the engine and the presets in a few seconds. macOS only. Usage: bash Tests/engine.sh
set -uo pipefail
cd "$(dirname "$0")/.."
OUT=$(mktemp -d); trap 'rm -r "$OUT"' EXIT
clang++ -O2 -std=c++17 -ISource -IPlugin Tests/engine.cpp Plugin/Params.cpp -o "$OUT/engine" || exit 1
osascript -l JavaScript -e 'ObjC.import("Foundation"); new Function(ObjC.unwrap($.NSString.stringWithContentsOfFileEncodingError("Web/presets.js", 4, null)) + "; return PRESETS.map(p => expandPreset(p).join(\"\\n\")).join(\"\\n\")")()' >"$OUT/values" || exit 1
pids=(); n=0
part() { "$OUT/engine" "$@" >"$OUT/$((n)).log" 2>&1 & pids+=($!); n=$((n + 1)); }
part values "$OUT/values"; part machines; for i in 0 1 2; do part presets $i 3; done; for i in 1 2; do part limits $i; done
bad=0; for p in "${pids[@]}"; do wait "$p" || bad=1; done
cat "$OUT"/*.log; [ $bad = 0 ] && echo "all passed" || echo "some failed"; exit $bad
