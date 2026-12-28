// Lunar engine by Groovedaal. Plain C++17, no dependencies: the same file
// is compiled to WebAssembly for the browser and, later, into the plugin.
//
// Six drones circle a centre at different speeds. A light shines from one side:
// the more light a drone receives, the louder, brighter or higher it can become.
#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <vector>

namespace lunar {

constexpr int kSwarms = 4, kDrones = 6, kOscs = 5, kTick = 16;
constexpr float kPi = 3.14159265358979f, kTau = 2 * kPi;

enum Global { GAIN, ROOT, PERIOD, DEPTH, LIGHT, DRIFT,
              CUT_L, RES_L, MODE_L, CUT_R, RES_R, MODE_R, SWEEP, SWEEP_TIME,
              DRIVE, DRIVE_MIX, SPACE, DECAY, SHIMMER, SPACE_TONE, kGlobals };
// Shared by all drones, then five tunings and five switches (swarms) or the machine controls
enum DroneParam { ON, LEVEL, PAN, NOTE, TONE, ATTACK, RELEASE, SPEED, PHASE, LIGHT_LEVEL, LIGHT_PITCH, LIGHT_TONE,
                  TUNE = 12, PLAY = 17, TENSION = 22, SPREAD = 23,
                  RATE = 12, FM = 13, FM_SLEW = 14, AM = 15, STEPS = 16, NOISE = 17, kDroneParams = 24 };
// Keyboard: twelve plates, each with its own pitch and switch
constexpr int kPlates = 12, kDroneBase = 32, kKeyBase = kDroneBase + kDrones * kDroneParams;
enum KeyParam { PITCH = kKeyBase, ENABLE = PITCH + kPlates, HOLD_DRONES = ENABLE + kPlates, KEY_MODE, KEY_LEVEL, KEY_SHAPE, KEY_SUB, KEY_TONE,
                KEY_ATTACK, KEY_RELEASE, KEY_OCTAVE, KEY_TOUCH, KEY_GLIDE, BEND_RANGE, BEND_NOTES, BEND_DRONES, VIB_RATE, VIB_DEPTH, HOLD_NOTES, BEND_STAYS, kNumParams };
enum KeyMode { PlayNotes, MoveDrones, PlayAndMove };

inline bool isDiscrete (int i)
{
    if (i < kDroneBase) return i == MODE_L || i == MODE_R;
    if (i >= kKeyBase) return i >= ENABLE && i <= KEY_MODE;
    return (i - kDroneBase) % kDroneParams == ON;
}

inline float clamp (float x, float a, float b) { return x < a ? a : x > b ? b : x; }
inline float softClip (float x) { x = clamp (x, -3.f, 3.f); return x * (27 + x * x) / (27 + 9 * x * x); }
inline float wrap (float x) { return x - std::floor (x); }

struct Random {
    uint32_t s = 0x9e3779b9;
    uint32_t next() { s ^= s << 13; s ^= s >> 17; s ^= s << 5; return s; }
    float uni() { return (float) (next() >> 8) * (1.f / 16777216.f); }
    float bi() { return uni() * 2 - 1; }
};

struct SineTable {
    float t[4097];
    SineTable() { for (int i = 0; i <= 4096; ++i) t[i] = std::sin (kTau * (float) i / 4096.f); }
    float operator() (float phase) const   // phase in cycles, any sign
    {
        phase -= std::floor (phase);
        const float x = phase * 4096.f; const int i = std::min ((int) x, 4095);
        return t[i] + (t[i + 1] - t[i]) * (x - (float) i);
    }
};
inline const SineTable& sine() { static SineTable s; return s; }

// Slow random movement: the small instability of players, reeds and old machines
struct Wander {
    float y = 0, from = 0, to = 0, x = 1, dx = 0;
    float tick (Random& r, float ticksPerMove)
    {
        if (x >= 1) { from = to; to = r.bi(); x = 0; dx = 1.f / (ticksPerMove * (0.6f + 0.8f * r.uni())); }
        x += dx; const float k = clamp (x, 0, 1);
        return y = from + (to - from) * k * k * (3 - 2 * k);
    }
};

struct DelayLine {
    std::vector<float> d; int w = 0, mask = 0;
    void size (int n) { int s = 1; while (s < n + 4) s <<= 1; d.assign ((size_t) s, 0.f); mask = s - 1; w = 0; }
    void push (float x) { d[(size_t) w] = x; w = (w + 1) & mask; }
    float at (float delay) const { const float p = (float) (w - 1 + mask + 1) - delay; const int i = (int) p; const float f = p - (float) i; const float a = d[(size_t) (i & mask)], b = d[(size_t) ((i + 1) & mask)]; return a + (b - a) * f; }
};

//--- Space: 16 modulated delays that feed each other, from a room to a minute of decay
struct Space {
    static constexpr int N = 16;
    DelayLine line[N], ap[8]; float lp[N] {}, hp[N] {}, len[N] {}, g[N] {}, ph[N] {}, sr = 48000, decay = -1, shim = 0;
    DelayLine up; float upPhase = 0, upLp = 0, gate = 0;
    void prepare (float rate)
    {
        sr = rate; static const float ms[N] { 31.3f, 37.1f, 41.9f, 47.3f, 53.9f, 59.3f, 64.7f, 71.9f, 78.1f, 83.9f, 91.3f, 97.7f, 104.3f, 111.1f, 118.9f, 127.3f };
        for (int i = 0; i < N; ++i) { len[i] = ms[i] * 0.001f * sr; line[i].size ((int) len[i] + 200); ph[i] = (float) i * 0.137f; }
        static const float am[8] { 4.7f, 7.9f, 12.1f, 19.3f, 5.3f, 8.9f, 13.7f, 21.1f }; for (int i = 0; i < 8; ++i) ap[i].size ((int) (am[i] * 0.001f * sr) + 8);
        up.size ((int) (sr * 0.3f)); for (int i = 0; i < 8; ++i) apLen[i] = am[i] * 0.001f * sr;
    }
    float apLen[8] {};
    float diffuse (int i, float x) { const float d = ap[i].at (apLen[i]), v = x - d * 0.62f; ap[i].push (v); return d + v * 0.62f; }
    void process (float& x, float& y, float mix, float seconds, float shimmer, float tone)
    {
        if (seconds != decay) { decay = seconds; for (int i = 0; i < N; ++i) g[i] = std::pow (10.f, -3.f * len[i] / sr / std::max (0.3f, seconds)); }
        float a = x, b = y; for (int i = 0; i < 4; ++i) { a = diffuse (i, a); b = diffuse (i + 4, b); }
        // octave-up voice inside the loop
        const float w = sr * 0.12f; upPhase += 1.f / w; if (upPhase >= 1) upPhase -= 1;
        const float p2 = upPhase < 0.5f ? upPhase + 0.5f : upPhase - 0.5f;
        const float s = up.at (w * (1 - upPhase) + 2) * (0.5f - 0.5f * sine() (upPhase + 0.25f)) + up.at (w * (1 - p2) + 2) * (0.5f - 0.5f * sine() (p2 + 0.25f));
        upLp += 0.3f * (s - upLp); const float lift = upLp * shimmer * 0.5f;
        float o[N], sum = 0; const float damp = 0.12f + 0.8f * tone * tone;
        for (int i = 0; i < N; ++i)
        {
            ph[i] += (0.11f + 0.021f * (float) i) / sr; if (ph[i] > 1) ph[i] -= 1;
            const float d = line[i].at (len[i] + 14 + 11 * sine() (ph[i]));
            lp[i] += damp * (d - lp[i]); hp[i] += 0.0035f * (lp[i] - hp[i]);
            o[i] = (lp[i] - hp[i]) * g[i]; sum += o[i];
        }
        sum *= 2.f / N; float L = 0, R = 0;
        for (int i = 0; i < N; ++i)
        {
            line[i].push (o[i] - sum + ((i & 1) ? b : a) * 0.32f + ((i & 2) ? lift : -lift) * 0.5f + 1e-15f);
            const float sign = (i & 4) ? -1.f : 1.f; if (i & 1) R += o[i] * sign; else L += o[i] * sign;
        }
        up.push (softClip ((L + R) * 0.5f));
        // Longer decays store more energy, so the return is turned down to match
        const float level = 0.95f / std::sqrt (0.6f + 0.32f * std::sqrt (std::max (0.3f, seconds)));
        const float dry = std::cos (mix * kPi * 0.5f), wet = std::sin (mix * kPi * 0.5f) * level;
        x = x * dry + L * wet; y = y * dry + R * wet;
    }
};

//--- Filter: 12 dB state-variable with overdriven integrators, after the Soviet Polivoks.
// The lows stay in place as resonance rises, and high resonance growls instead of whistling.
struct DirtyFilter {
    float a = 0, b = 0;
    float run (float x, float g, float k, bool band)
    {
        const float d = 1 / (1 + g * (g + k)), hp = (x - (g + k) * a - b) * d, v1 = g * hp, bp = v1 + a;
        a = 1.4f * softClip ((bp + v1 + 0.02f) * (1 / 1.4f)) - 0.02f;
        const float v2 = g * a * 0.5f + g * bp * 0.5f, lp = v2 + b; b = 2.2f * softClip ((lp + v2) * (1 / 2.2f));
        return band ? bp * (0.5f + 0.5f * k) * 1.3f : lp;
    }
};

inline float blep (float t, float dt)
{
    if (t < dt) { t /= dt; return t + t - t * t - 1; }
    if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
    return 0;
}

struct Drone {
    float angle = 0, light = 0, amp = 0, env = 0, tone[2] {};
    float phase[kOscs] {}, last[kOscs] {}; Wander wander[kOscs], swell;                  // swarm
    float clock = 0, osc = 0, held = 0, bend = 0, sub = 0, hiss[2] {}; bool high = false; // machine
};

// One voice per plate, so held chords never steal from each other
struct Plate { bool down = false; float env = 0, touch = 0, press = 0, amp = 0, phase[2] {}, sub = 0, lp[2][2] {}; Wander wander[2]; };

class Engine {
public:
    std::array<float, kNumParams> target {}, p {};
    Drone drones[kDrones];
    Plate plates[kPlates];
    float peak[2] {};

    void prepare (double rate)
    {
        sr = (float) rate; space.prepare (sr);
        for (auto& d : drones) for (int i = 0; i < kOscs; ++i) { d.phase[i] = rnd.uni(); d.wander[i].to = rnd.bi(); d.wander[i].x = rnd.uni(); }
    }
    void snap() { p = target; for (int i = 0; i < kDrones; ++i) drones[i].angle = at (i, PHASE); }
    // New settings glide in over a few seconds; the drones jump to their new places, unheard
    void place() { morph = 1; for (int i = 0; i < kDrones; ++i) drones[i].angle = target[(size_t) index (i, PHASE)]; }
    void turn (int i, float angle) { drones[std::clamp (i, 0, kDrones - 1)].angle = wrap (angle); }
    void run (bool on) { running = on; }
    void pad (int i, bool down) { pads[std::clamp (i, 0, kDrones - 1)] = down; }
    void bend (float x) { bendTo = clamp (x, -1, 1); }
    void key (int i, bool down, float press)
    {
        i = std::clamp (i, 0, kPlates - 1); auto& k = plates[i]; k.press = clamp (press, 0, 1);
        if (down && ! k.down) { if (k.env <= 0) k.touch = k.press; lastKey = i; }
        k.down = down;
        if (! down && lastKey == i) { lastKey = -1; for (int j = 0; j < kPlates; ++j) if (plates[j].down) lastKey = j; }
    }
    void process (float* L, float* R, int n) { for (int i = 0; i < n; i += kTick) tick (L + i, R + i, std::min (kTick, n - i)); }

private:
    float sr = 48000; Random rnd; Space space; bool running = false, pads[kDrones] {};
    float bendTo = 0, bendNow = 0, shift = 0, vibPhase = 0, droneBend = 0; int lastKey = -1;
    DirtyFilter filter[2]; Wander sweep[2]; float lastIn[2] {}, dcX[2] {}, dcY[2] {}, limiter = 1, morph = 0;

    static int index (int drone, int k) { return kDroneBase + drone * kDroneParams + k; }
    float at (int drone, int k) const { return p[(size_t) index (drone, k)]; }
    static float hz (float note) { return 440 * std::pow (2.f, (note - 69) / 12); }

    void tick (float* L, float* R, int n)
    {
        const float dt = (float) kTick / sr, glide = 1 - std::exp (-dt / (0.06f + 1.2f * morph)); morph = std::max (0.f, morph - dt / 4);
        for (int i = 0; i < kNumParams; ++i) p[(size_t) i] = isDiscrete (i) ? target[(size_t) i] : p[(size_t) i] + (target[(size_t) i] - p[(size_t) i]) * glide;
        float l[kTick] {}, r[kTick] {};
        bendNow += (bendTo - bendNow) * (1 - std::exp (-dt / 0.02f));
        const bool moves = p[KEY_MODE] > 0.5f && lastKey >= 0;
        shift += ((moves ? target[(size_t) (PITCH + lastKey)] + 12 * std::round (target[KEY_OCTAVE]) : 0) - shift) * (1 - std::exp (-dt * 3 / std::max (0.01f, p[KEY_GLIDE])));
        droneBend = shift + bendNow * p[BEND_RANGE] * p[BEND_DRONES];
        for (int i = 0; i < kDrones; ++i) drone (i, l, r, n, dt, glide);
        keyboard (l, r, n, dt);
        master (l, r, n);
        for (int s = 0; s < n; ++s) { L[s] = l[s]; R[s] = r[s]; }
    }

    void drone (int i, float* L, float* R, int n, float dt, float glide)
    {
        auto& d = drones[i]; const bool on = pads[i] || (running && p[HOLD_DRONES] > 0.5f && at (i, ON) > 0.5f);
        if (running || pads[i]) d.angle = wrap (d.angle + dt * at (i, SPEED) / std::max (1.f, p[PERIOD]));
        const float lit = 0.5f + 0.5f * sine() (d.angle - p[LIGHT] + 0.25f); d.light += (lit * lit * (3 - 2 * lit) - d.light) * glide;

        // Straight, linear fades, as a slow hand on a fader
        const float seconds = std::max (0.005f, at (i, on ? ATTACK : RELEASE)); d.env = clamp (d.env + (on ? dt : -dt) / seconds, 0, 1);
        const float depth = p[DEPTH], swell = 1 + 0.25f * p[DRIFT] * d.swell.tick (rnd, 7 / dt);
        const float shade = 1 - depth * at (i, LIGHT_LEVEL) * (1 - d.light), level = at (i, LEVEL);
        const float gain = d.env * d.env * (3 - 2 * d.env) * level * level * shade * shade * swell;
        if (gain < 1e-5f && d.amp < 1e-5f) { d.amp = 0; return; }

        const float note = p[ROOT] + at (i, NOTE) + droneBend, rise = depth * at (i, LIGHT_PITCH) * d.light;
        float l[kTick] {}, r[kTick] {};
        if (i < kSwarms) swarm (i, d, note, rise, l, r, n); else machine (i, d, note + rise, l, r, n);

        const float bright = clamp (at (i, TONE) + depth * at (i, LIGHT_TONE) * (d.light - 0.5f), 0, 1);
        const float g = 1 - std::exp (-kTau * std::min (0.4f, 60 * std::pow (260.f, bright) / sr));
        const float pan = 0.5f + 0.5f * at (i, PAN), pl = std::cos (pan * kPi / 2) * 1.41f, pr = std::sin (pan * kPi / 2) * 1.41f, step = (gain - d.amp) / (float) n;
        for (int s = 0; s < n; ++s)
        {
            d.amp += step; d.tone[0] += g * (l[s] - d.tone[0]); d.tone[1] += g * (r[s] - d.tone[1]);
            L[s] += d.tone[0] * d.amp * pl; R[s] += d.tone[1] * d.amp * pr;
        }
    }

    // Five free saws that never quite agree. Light raises every other one, so the chord bends and beats.
    void swarm (int i, Drone& d, float note, float rise, float* L, float* R, int n)
    {
        const float drift = p[DRIFT], tension = at (i, TENSION) * at (i, TENSION) * 0.9f, spread = at (i, SPREAD);
        for (int o = 0; o < kOscs; ++o)
        {
            const float play = at (i, PLAY + o);
            const float cents = d.wander[o].tick (rnd, sr / kTick * (2.5f + (float) o * 1.3f)) * drift * 0.22f;
            const float inc = clamp (hz (note + at (i, TUNE + o) + cents + (o & 1 ? rise : 0)) / sr, 0, 0.2f);
            const float place = spread * ((float) o - 2) * 0.5f, a = 0.5f + 0.5f * place, gl = std::cos (a * kPi / 2) * 0.3f * play, gr = std::sin (a * kPi / 2) * 0.3f * play;
            const float* push = &d.last[(o + 1) % kOscs]; float& ph = d.phase[o];
            for (int s = 0; s < n; ++s)
            {
                const float w = inc * std::max (0.f, 1 + tension * *push * 2);
                ph += w; if (ph >= 1) ph -= 1;
                const float ramp = 2 * ph - 1 - blep (ph, std::max (1e-6f, w)), y = ramp + 0.18f * (1 - ramp * ramp) - 0.12f;   // the bow of a real capacitor
                d.last[o] += 0.2f * (y - d.last[o]); L[s] += y * gl; R[s] += y * gr;
            }
        }
    }

    // Two crude square oscillators: a clock that bends, chops and re-rolls a tone
    void machine (int i, Drone& d, float note, float* L, float* R, int n)
    {
        const float rate = at (i, RATE) * (1 + 0.1f * p[DRIFT] * d.wander[0].tick (rnd, sr / kTick * 3)) / sr, slew = 1 - std::exp (-1 / (sr * (0.0004f + 0.6f * at (i, FM_SLEW) * at (i, FM_SLEW))));
        const float fm = at (i, FM), am = at (i, AM), steps = at (i, STEPS), noise = at (i, NOISE);
        const float base = hz (note + 0.15f * p[DRIFT] * d.wander[1].tick (rnd, sr / kTick * 4)) / sr, open = std::min (0.7f, base * 14);
        for (int s = 0; s < n; ++s)
        {
            d.clock += rate; if (d.clock >= 1) { d.clock -= 1; d.held = rnd.bi(); }
            const bool high = d.clock < 0.5f;
            d.bend += slew * ((high ? fm : 0) + d.held * steps - d.bend);
            const float inc = clamp (base * std::exp2 (d.bend * 2), 1e-6f, 0.3f);
            d.osc += inc; if (d.osc >= 1) d.osc -= 1;
            const float half = d.osc < 0.5f ? d.osc + 0.5f : d.osc - 0.5f;
            const float sq = (d.osc < 0.5f ? 1.f : -1.f) + blep (d.osc, inc) - blep (half, inc);
            d.sub += 0.004f * ((high ? 1 : 1 - am) - d.sub);                                    // chopped, without clicks
            const float white = rnd.bi(); d.hiss[0] += open * (white - d.hiss[0]); d.hiss[1] += open * 0.3f * (d.hiss[0] - d.hiss[1]);
            const float hiss = (d.hiss[0] - d.hiss[1]) * 1.8f, tone = sq * 0.42f * (1 - noise), side = hiss * noise * 0.35f;
            L[s] += (tone + hiss * noise) * d.sub + side * d.sub; R[s] += (tone + hiss * noise) * d.sub - side * d.sub;
        }
    }

    // Two oscillators and a sub for each plate. How far down the plate the finger sits sets level and brightness.
    void keyboard (float* L, float* R, int n, float dt)
    {
        vibPhase = wrap (vibPhase + dt * p[VIB_RATE]);
        const float offset = p[ROOT] + 24 + 12 * std::round (target[KEY_OCTAVE]) + bendNow * p[BEND_RANGE] * p[BEND_NOTES] + sine() (vibPhase) * p[VIB_DEPTH] * p[VIB_DEPTH];
        const bool sounds = p[KEY_MODE] < 0.5f || p[KEY_MODE] > 1.5f; const float shape = p[KEY_SHAPE], saw = 1 - std::fabs (2 * shape - 1), square = std::max (0.f, 2 * shape - 1), tri = std::max (0.f, 1 - 2 * shape);
        for (int i = 0; i < kPlates; ++i)
        {
            auto& k = plates[i]; const bool on = k.down && sounds && p[(size_t) (ENABLE + i)] > 0.5f;
            if (on) k.env += (1.05f - k.env) * (1 - std::exp (-dt * 3 / std::max (0.004f, p[KEY_ATTACK]))); else k.env -= k.env * (1 - std::exp (-dt * 5 / std::max (0.01f, p[KEY_RELEASE])));
            k.env = std::min (k.env, 1.f); if (k.env < 1e-5f && k.amp < 1e-5f) { k.env = k.amp = 0; continue; }
            k.touch += (k.press - k.touch) * (1 - std::exp (-dt / 0.05f));
            const float felt = 1 + p[KEY_TOUCH] * (k.touch - 1), gain = k.env * p[KEY_LEVEL] * p[KEY_LEVEL] * (0.15f + 0.85f * felt) * 0.4f, step = (gain - k.amp) / (float) n;
            const float note = offset + p[(size_t) (PITCH + i)], g = 1 - std::exp (-kTau * std::min (0.4f, hz (note) * (1 + 24 * p[KEY_TONE] * p[KEY_TONE] * felt) / sr));
            const float wide = ((float) i / (kPlates - 1) - 0.5f) * 0.3f;
            for (int o = 0; o < 2; ++o)
            {
                const float cents = (o ? 0.04f : -0.04f) + 0.08f * p[DRIFT] * k.wander[o].tick (rnd, sr / kTick * 2), inc = clamp (hz (note + cents) / sr, 1e-6f, 0.3f), own = 0.7f + (o ? wide : -wide), other = 0.3f - (o ? wide : -wide) * 0.5f;
                float a = k.amp; float* x = o ? R : L; float* y = o ? L : R; float& ph = k.phase[o];
                for (int s = 0; s < n; ++s)
                {
                    ph += inc; if (ph >= 1) ph -= 1; a += step;
                    const float half = ph < 0.5f ? ph + 0.5f : ph - 0.5f, edge = blep (ph, inc);
                    float v = saw * (2 * ph - 1 - edge) + square * 0.8f * ((ph < 0.5f ? 1.f : -1.f) + edge - blep (half, inc)) + tri * 1.3f * (4 * std::fabs (ph - 0.5f) - 1);
                    if (o == 0) { k.sub += inc * 0.5f; if (k.sub >= 1) k.sub -= 1; }
                    k.lp[o][0] += g * (v - k.lp[o][0]); k.lp[o][1] += g * (k.lp[o][0] - k.lp[o][1]);
                    v = (k.lp[o][1] + (o == 0 ? sine() (k.sub) * p[KEY_SUB] : 0)) * a; x[s] += v * own; y[s] += v * other;
                }
            }
            k.amp = gain;
        }
    }

    void master (float* L, float* R, int n)
    {
        const float move = p[SWEEP] * 0.32f, ticks = std::max (0.5f, p[SWEEP_TIME]) * sr / kTick, gain = p[GAIN] * p[GAIN] * 0.8f;
        const float drive = 1 + 28 * p[DRIVE] * p[DRIVE], mix = p[DRIVE_MIX], makeup = 0.9f / std::sqrt (drive);
        for (int c = 0; c < 2; ++c)
        {
            const float cut = clamp (p[c ? CUT_R : CUT_L] + move * sweep[c].tick (rnd, ticks), 0, 1), res = p[c ? RES_R : RES_L];
            const float fc = 25 * std::pow (640.f, cut), g = std::tan (kPi * std::min (0.24f, fc / (2 * sr))), k = 1.5f - 1.44f * std::sqrt (res);
            const bool band = p[c ? MODE_R : MODE_L] > 0.5f; float* x = c ? R : L;
            for (int s = 0; s < n; ++s)
            {
                float y = 0; const float mid = (lastIn[c] + x[s]) * 0.5f, now = x[s]; lastIn[c] = now;
                for (const float in : { mid, now })                                              // twice per sample, to keep the dirt clean
                {
                    const float f = filter[c].run (in, g, k, band);
                    y += 0.5f * (f * (1 - mix) + (softClip (f * drive + 0.25f) - softClip (0.25f)) * makeup * mix);
                }
                x[s] = y;
            }
        }
        for (int s = 0; s < n; ++s)
        {
            float x = L[s], y = R[s]; space.process (x, y, p[SPACE], p[DECAY], p[SHIMMER], p[SPACE_TONE]); x *= gain; y *= gain;
            for (int c = 0; c < 2; ++c) { float& z = c ? y : x; const float o = z - dcX[c] + 0.9985f * dcY[c]; dcX[c] = z; dcY[c] = o; z = o; }
            const float top = std::max (std::fabs (x), std::fabs (y)), want = top > 0.8f ? 0.8f / top : 1; limiter += (want < limiter ? 0.05f : 0.00003f) * (want - limiter);
            L[s] = softClip (x * limiter); R[s] = softClip (y * limiter);
            peak[0] = std::max (peak[0], std::fabs (L[s])); peak[1] = std::max (peak[1], std::fabs (R[s]));
        }
    }
};
} // namespace lunar
