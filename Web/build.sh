#!/bin/bash
# Usage: activate emsdk (3.1.74), then: bash build.sh
set -euo pipefail
cd "$(dirname "$0")"
em++ engine.cpp -O3 -msimd128 -ffast-math -fno-finite-math-only -std=c++20 --no-entry -sSTANDALONE_WASM -sALLOW_MEMORY_GROWTH=1 -sERROR_ON_UNDEFINED_SYMBOLS=0 -o engine.wasm
printf '// engine.cpp compiled to WebAssembly by build.sh\nconst ENGINE = "%s";\n' "$(base64 < engine.wasm | tr -d '\n')" > engine.js
