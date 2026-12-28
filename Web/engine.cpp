// The Lunar engine exposed as C functions for WebAssembly.
#include "../Source/Engine.h"
#include <emscripten/emscripten.h>
#include <memory>
#define API extern "C" EMSCRIPTEN_KEEPALIVE
using namespace lunar;

static std::unique_ptr<Engine> eng; static float outL[1024], outR[1024], info[20];
API void start (double sr) { eng = std::make_unique<Engine>(); eng->prepare (sr); }
API float* params() { return eng->target.data(); }
API void snap() { eng->snap(); }
API void place() { eng->place(); }
API void turn (int i, float angle) { eng->turn (i, angle); }
API void run (int on) { eng->run (on != 0); }
API void pad (int i, int down) { eng->pad (i, down != 0); }
API void key (int i, int down, float press) { eng->key (i, down != 0, press); }
API void bend (float x) { eng->bend (x); }
API float* left() { return outL; }
API float* right() { return outR; }
API void process (int n) { eng->process (outL, outR, std::min (n, 1024)); }
API float* display()   // two peaks, then angle, light and level of each drone
{
    for (int i = 0; i < 2; ++i) { info[i] = eng->peak[i]; eng->peak[i] = 0; }
    for (int i = 0; i < kDrones; ++i) { info[2 + i] = eng->drones[i].angle; info[8 + i] = eng->drones[i].light; info[14 + i] = eng->drones[i].amp; }
    return info;
}
