// Checks on the engine and the presets, without the plugin or a browser. Tests/engine.sh runs its parts side by side.
#include "Engine.h"
#include "Params.h"
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <iostream>
#include <iterator>
#include <memory>

using namespace lunar;
static int failures = 0;
static void check (const std::string& name, bool ok, const std::string& info = "") { failures += ! ok; std::cout << (ok ? "ok    " : "FAIL  ") << name << "  " << info << "\n"; }
static const std::string& tape()
{
    static const std::string s = [] { std::ifstream f ("Source/recordings.wav", std::ios::binary); return std::string (std::istreambuf_iterator<char> (f), {}); }(); return s;
}
static std::unique_ptr<Engine> start (const std::array<float, kNumParams>& v, double rate = 48000) { auto e = std::make_unique<Engine>(); e->prepare (rate); e->load (tape().data(), tape().size()); e->target = v; e->snap(); return e; }
struct Heard { double rms = 0; float peak = 0, step = 0; bool fine = true; };
static Heard run (Engine& e, double seconds, std::ofstream* out = nullptr)
{
    Heard h; double sum = 0; long n = 0; float l[128], r[128], last = 0;
    for (int b = 0; b < (int) (seconds * 375); ++b)
    {
        e.process (l, r, 128);
        for (int i = 0; i < 128; ++i)
        {
            const float top = std::max (std::fabs (l[i]), std::fabs (r[i])); h.fine = h.fine && top < 10;   // false for NaN too
            h.peak = std::max (h.peak, top); h.step = std::max (h.step, std::fabs (l[i] - last)); last = l[i]; sum += l[i] * l[i] + r[i] * r[i]; n += 2;
            if (out) { out->write ((char*) &l[i], 4); out->write ((char*) &r[i], 4); }
        }
    }
    h.rms = std::sqrt (sum / (double) n); return h;
}
static std::string text (const Heard& h) { char b[64]; std::snprintf (b, sizeof b, "rms %.3f peak %.2f", h.rms, (double) h.peak); return b; }
static int at (int drone, int k) { return kDroneBase + drone * kDroneParams + k; }

int main (int count, char** args)
{
    const std::string part = count > 1 ? args[1] : "";
    if (part == "presets")   // engine presets <first> <step>
        for (size_t k = (size_t) std::atoi (args[2]); k < presets().size(); k += (size_t) std::atoi (args[3]))
        {
            const auto& p = presets()[k]; auto e = start (p.values); check (p.name + ": silent before starting", run (*e, .5).peak < 1e-4f);
            e->run (true); const auto a = run (*e, 40); check (p.name + ": sounds without clipping", a.fine && a.rms > .02 && a.peak < .9f, text (a));
            e->run (false); run (*e, 95); check (p.name + ": fades to silence", run (*e, 1).rms < .001);
        }
    if (part == "values")    // engine values <file written by Web/presets.js>
    {
        std::ifstream in (args[2]); size_t wrong = 0, read = 0; double x;
        for (const auto& p : presets()) for (float v : p.values) if (in >> x) { ++read; wrong += std::fabs (x - v) > 1e-4 * std::max (1.0, std::fabs (x)); }
        check ("the panel and the plugin have the same presets", wrong == 0 && read == presets().size() * kNumParams && ! (in >> x), std::to_string (read) + " values, " + std::to_string (wrong) + " differ");
    }
    if (part == "machines")
    {
        const char* names[] { "Signal", "Bell", "Voice", "Motor", "Drops", "Strings", "Creak", "Sighs", "Gates", "Soles" };
        auto solo = presets()[0].values; for (int d = 0; d < kDrones; ++d) solo[(size_t) at (d, ON)] = 0;
        const auto set = [&] (int k, float v) { solo[(size_t) at (4, k)] = v; };
        solo[SPACE] = solo[SWEEP] = solo[DRIVE_MIX] = 0; solo[CUT_L] = solo[CUT_R] = .9f; set (ON, 1); set (LEVEL, .7f); set (NOTE, 12); set (ATTACK, .02f); set (LIGHT_LEVEL, 0); set (RATE, 3);
        for (int m = 0; m < kModes; ++m) { set (MODE, (float) m); auto e = start (solo); e->run (true); const auto h = run (*e, 8); check (std::string (names[m]) + " sounds", h.fine && h.rms > .03 && h.peak < .9f, text (h)); }
        set (MODE, 0); auto e = start (solo); e->run (true); run (*e, 1); float jump = 0; bool fine = true;
        for (int k = 0; k < 40; ++k) { e->target[(size_t) at (4, MODE)] = (float) ((k * 3 + 1) % kModes); const auto h = run (*e, .3); fine = fine && h.fine; jump = std::max (jump, h.peak); }
        check ("changing the sound while it plays", fine && jump < .9f);
    }
    if (part == "limits")    // everything at random, often at its limits
    {
        Random r; r.s = (uint32_t) std::atoi (args[2]) * 7919u + 1; float worst = 0; bool fine = true;
        for (int k = 0; k < 16 && fine; ++k)
        {
            auto e = start (presets()[r.next() % presets().size()].values, k % 2 ? 44100 : 96000); e->run (true);
            for (int j = 0; j < 25 && fine; ++j)
            {
                for (const auto& s : specs()) if (r.uni() < .4f) { const float u = r.uni(), x = u < .3f ? 0 : u > .7f ? 1 : r.uni(); e->target[(size_t) s.index] = fit (s, s.min + (s.max - s.min) * x); }
                for (int i = 0; i < kPlates; ++i) if (r.uni() < .3f) e->key (i, r.uni() < .6f, r.uni());
                e->bend (r.bi()); const auto h = run (*e, .15); fine = h.fine; worst = std::max (worst, h.peak);
            }
        }
        check ("random settings stay finite and in range", fine && worst <= 1.001f);
    }
    if (part == "render")    // engine render <folder> <seconds>: raw stereo floats at 48 kHz
        for (size_t k = 0; k < presets().size(); ++k) { std::ofstream f (std::string (args[2]) + "/" + std::to_string (k) + ".f32", std::ios::binary); auto e = start (presets()[k].values); e->run (true); run (*e, std::atof (args[3]), &f); }
    return failures;
}
