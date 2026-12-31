// Lunar engine by Groovedaal. Plain C++17, no dependencies.
//
// Six drones circle a centre at different speeds. A light shines from one side:
// the more light a drone receives, the louder, brighter or higher it can become.
#pragma once
#include "Recordings.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <iterator>
#include <cstdint>
#include <cstring>
#include <vector>

namespace lunar {

constexpr int kSwarms = 4, kDrones = 6, kOscs = 5, kTick = 16;
constexpr float kPi = 3.14159265358979f, kTau = 2 * kPi;

enum Global { GAIN, ROOT, PERIOD, DEPTH, LIGHT, DRIFT,
              CUT_L, RES_L, MODE_L, CUT_R, RES_R, MODE_R, SWEEP, SWEEP_TIME,
              DRIVE, DRIVE_MIX, SPACE, DECAY, SHIMMER, SPACE_TONE,
              ORBIT };   // six slots: the ring of each drone, counted from the centre. Only the map uses it
// Shared by all drones, then five tunings and five switches (swarms) or the machine controls
enum DroneParam { ON, LEVEL, PAN, NOTE, TONE, ATTACK, RELEASE, SPEED, PHASE, LIGHT_LEVEL, LIGHT_PITCH, LIGHT_TONE,
                  TUNE = 12, PLAY = 17, TENSION = 22, SPREAD = 23,
                  RATE = 12, FM = 13, FM_SLEW = 14, AM = 15, STEPS = 16, NOISE = 17, MODE = 18, kDroneParams = 24 };
// Keyboard: twelve plates, each with its own pitch and switch
constexpr int kPlates = 12, kDroneBase = 32, kKeyBase = kDroneBase + kDrones * kDroneParams;
enum KeyParam { PITCH = kKeyBase, ENABLE = PITCH + kPlates, HOLD_DRONES = ENABLE + kPlates, KEY_MODE, KEY_LEVEL, KEY_SHAPE, KEY_SUB, KEY_TONE,
                KEY_ATTACK, KEY_RELEASE, KEY_OCTAVE, KEY_TOUCH, KEY_GLIDE, BEND_RANGE, BEND_NOTES, BEND_DRONES, VIB_RATE, VIB_DEPTH, HOLD_NOTES, BEND_STAYS, kNumParams };
enum KeyMode { PlayNotes, MoveDrones, PlayAndMove };

inline bool isDiscrete (int i)
{
    if (i < kDroneBase) return i == MODE_L || i == MODE_R || (i >= ORBIT && i < ORBIT + kDrones);
    if (i >= kKeyBase) return i >= ENABLE && i <= KEY_MODE;
    const int d = (i - kDroneBase) / kDroneParams, k = (i - kDroneBase) % kDroneParams;
    return k == ON || (d >= kSwarms && k == MODE);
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

// A piece of a recording, from a few milliseconds to a whole strike
struct Grain
{
    const Recording* tape = nullptr;                                    // null when it is free
    double at = 0; float step = 0, left = 0, right = 0;                 // where it reads, how fast, and how loud on each side
    float age = 0, ages = 0, edge = 0.5f;                               // in a cloud: it swells and goes, with these parts of its life at each end
    bool struck = false; float level = 0, soft = 0;                     // or it is struck, and rings
};

struct Drone {
    float angle = 0, light = 0, amp = 0, env = 0, tone[2] {};
    float phase[kOscs] {}, last[kOscs] {}; Wander wander[kOscs], swell;                  // swarm
    float clock = 0, osc = 0, held = 0, bend = 0, sub = 0, hiss[2] {}; bool high = false; // machine
    static constexpr int kGrains = 24;                                                    // the other sounds of a machine
    Grain grains[kGrains]; int mode = 0, step = 0, head = 0, clip[2] { -1, -1 }; float duck = 1, leap = 0, wait = 0, from[2] {}, scan[2] { -1, -1 }, pace[2] {};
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
    // The contents of Source/recordings.wav, which must outlive the engine. Without it only Signal sounds
    void load (const void* wav, size_t bytes) { tape = wav != nullptr && bytes >= 44 + (size_t) kTapeLength * 2 ? static_cast<const char*> (wav) + 44 : nullptr; }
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
    float sr = 48000; const char* tape = nullptr; Random rnd; Space space; bool running = false, pads[kDrones] {};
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
        if (i < kSwarms) swarm (i, d, note, rise, l, r, n); else machines (i, d, note + rise, l, r, n);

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

    // Another mode comes in through a short silence, so that it never clicks
    void machines (int i, Drone& d, float note, float* L, float* R, int n)
    {
        const int want = std::clamp ((int) std::lround (at (i, MODE)), 0, kModes - 1);
        if (want != d.mode && (d.amp <= 0 || d.duck <= 0))
        {
            d.mode = want; if (want != Signal) d.clock = 1;   // the first beat comes at once
            for (auto& g : d.grains) g.tape = nullptr;
            d.clip[0] = d.clip[1] = -1; d.scan[0] = d.scan[1] = -1; d.wait = 0;
        }
        if (d.mode == Signal) machine (i, d, note, L, R, n); else recorded (i, d, note, L, R, n);
        const float to = want == d.mode ? 1.f : 0.f; if (d.duck == to) return;
        const float move = (to > d.duck ? 1.f : -1.f) / (0.015f * sr);
        for (int s = 0; s < n; ++s) { d.duck = clamp (d.duck + move, 0, 1); L[s] *= d.duck; R[s] *= d.duck; }
    }

    float sample (const Recording& r, int i) const
    {
        if (i < 0 || i >= r.length) return 0;
        int16_t v; std::memcpy (&v, tape + 2 * (r.start + i), 2); return (float) v * (1.f / 32768.f);
    }

    // One of the recordings of a sound, sooner one near the note, so that voices and strings keep their size
    int pick (int mode, bool rough, int kind, float note)
    {
        int best = -1; float least = 1e9f;
        for (int k = 0; k < (int) std::size (kRecordings); ++k)
        {
            const auto& r = kRecordings[k]; if (r.mode != mode || r.rough != rough || (kind >= 0 && r.kind != kind)) continue;
            float score = std::fabs (note - r.note) + 10 * rnd.uni();
            if (score < least) { least = score; best = k; }
        }
        return best;
    }

    // Starts a grain at a place of its recording, in samples of the tape. Without a free one, it is left out
    Grain* sow (Drone& d, int clip, double at, float note, float gain, float side)
    {
        if (clip < 0) return nullptr;
        for (auto& g : d.grains)
            if (g.tape == nullptr)
            {
                const auto& r = kRecordings[clip]; g = {}; g.at = clamp ((float) at, 0, (float) r.length - 8); g.tape = &r;
                g.step = clamp (std::exp2 ((note - r.note) / 12), 0.05f, 6) * (float) r.rate / sr;
                g.left = gain * std::sqrt (1 - side); g.right = gain * std::sqrt (1 + side); return &g;
            }
        return nullptr;
    }

    // Real recordings, played as clouds of short overlapping pieces or struck whole. The same six controls drive all of them
    void recorded (int i, Drone& d, float note, float* L, float* R, int n)
    {
        if (tape == nullptr) return;
        static const float leaps[8] { -12, -4.98f, 3.16f, 4.98f, 7.02f, 12, 14.04f, 19.02f };                 // pure intervals, so chance stays in tune
        static const float loud[kModes] { 0, 1.7f, 1.2f, 1.4f, 2.1f, 1.3f, 1.6f, 1.8f, 1.5f, 1.8f };
        const int mode = d.mode; const float drift = p[DRIFT], fm = at (i, FM), slew = at (i, FM_SLEW), smooth = slew * slew, am = at (i, AM), steps = at (i, STEPS), noise = at (i, NOISE);
        const float hertz = at (i, RATE) * (1 + 0.1f * drift * d.wander[0].tick (rnd, sr / kTick * 3)), time = (float) n / sr;
        const auto chance = [&] { return rnd.uni() < steps ? leaps[rnd.next() >> 29] : 0.f; };
        const auto rough = [&] { return rnd.uni() < noise; };
        note += 0.15f * drift * d.wander[1].tick (rnd, sr / kTick * 4);

        d.clock += hertz * time; const bool beat = d.clock >= 1; if (beat) d.clock = wrap (d.clock);
        const bool high = d.clock < 0.5f; d.bend += (1 - std::exp (-time / (0.0004f + 0.6f * smooth))) * ((high ? fm : 0) - d.bend);
        if (beat && mode != Drops) d.leap = chance();

        const bool struck = mode == Bell || mode == Drops; float length = 0, gate = 1;
        if (mode == Bell && beat)
        {
            const float own = note + d.leap, side = 0.35f * rnd.bi();
            for (int k = 0; k < 3; ++k)                                                                       // the bell, a softer one behind it, and the metal around them
            {
                const float gain = k == 2 ? noise : (k == 1 ? 0.35f : 1) * (1 - 0.7f * noise), to = own + (k == 1 ? 0.07f * rnd.bi() - 12 : 0); if (gain < 0.01f) continue;
                if (auto* g = sow (d, pick (Bell, k == 2, -1, to), 0, to, gain * (0.75f + 0.25f * rnd.uni()), k == 1 ? -side : side)) { g->struck = true; g->level = 1; }
            }
        }
        else if (mode == Drops && rnd.uni() < hertz * time)                                                   // drops fall when they like: CLOCK is the average
        {
            const bool rain = rough(); const float to = note + chance() + rnd.bi() * (0.3f + drift); const int clip = pick (Drops, rain, -1, to);
            const double place = rain && clip >= 0 ? rnd.uni() * 0.8f * (float) kRecordings[clip].length : 0;
            if (auto* g = sow (d, clip, place, to, 0.3f + 0.7f * rnd.uni(), 0.8f * rnd.bi())) { g->struck = true; g->level = 1; }
        }
        else if (mode == Voice && noise > 0.97f)                                                              // with NOISE all the way up, the men of the throat come out
        {
            const float breath = std::min (0.25f + 11 * slew, std::max (0.25f, 3 / hertz)); d.wait -= time;
            for (; d.wait <= 0; d.wait += length / 9 * (0.4f + 1.2f * rnd.uni()))
            {
                const float who = rnd.uni(), to = note + (note > 53 ? (who < 0.65f ? -12.f : 0.f) : who < 0.2f ? 7.02f : who < 0.35f ? 12.f : 0.f) + rnd.bi() * (0.03f + 0.12f * drift);
                const int clip = pick (Voice, true, 1, to); length = breath; if (clip < 0) break;
                const auto& r = kRecordings[clip]; const float whole = (float) r.length / (float) r.rate / std::exp2 ((to - r.note) / 12); length = std::min (breath, whole);
                if (auto* g = sow (d, clip, (1 - length / whole) * rnd.uni() * (float) r.length, to, 0.5f + 0.4f * rnd.uni(), 0.85f * rnd.bi())) { g->ages = length; g->edge = 0.25f; }
            }
            gate = high ? 1 : 1 - am;
        }
        else if (mode == Voice)                                                                               // every beat, a deep man's voice starts a whole om. A short one is taken from the middle, so it still closes from "o" to "m"
        {
            const auto low = [] (float to) { while (to > 50) to -= 12; return to; };                          // sung any higher, he would turn into a gnome
            int singing = 0; for (const auto& g : d.grains) singing += g.tape != nullptr;
            if (beat && singing < 8)
            {
                const float own = low (note + d.leap), whole = 1.5f + 30 * smooth;
                for (int k = 0; k < 3; ++k)                                                                   // the voice, the same man at the other side, and breathing
                {
                    const float gain = k == 2 ? 0.5f * noise : (k == 1 ? 0.45f : 1) * (1 - 0.7f * noise); if (gain < 0.01f) continue;
                    const float to = own + (k == 1 && own > 45 && rnd.uni() < 0.4f ? -12 : 0) + rnd.bi() * (0.02f + 0.08f * drift); const int clip = pick (Voice, k == 2, 0, to); if (clip < 0) continue;
                    const auto& r = kRecordings[clip]; const float all = (float) r.length / (float) r.rate / std::exp2 ((to - r.note) / 12), length = std::min (whole * (k == 1 ? 0.8f : 1), all);
                    if (auto* g = sow (d, clip, (k == 2 ? 0 : std::max (0.f, 0.66f - 0.65f * length / all)) * (float) r.length, to, gain, k == 0 ? 0.15f * rnd.bi() : (k == 1 ? 0.7f : 0.4f) * (rnd.uni() < 0.5f ? -1.f : 1.f)))
                    { g->ages = length; g->edge = clamp (0.5f / length, 0.02f, 0.3f); }
                }
            }
            gate = high ? 1 : 1 - am;
        }
        else if (mode == Strings)
        {
            if (beat || d.clip[0] < 0) for (int& c : d.clip) c = pick (Strings, false, -1, note);             // another bow
            length = 0.09f + 0.6f * slew; d.wait -= time;
            for (; d.wait <= 0; d.wait += length / 10 * (0.5f + rnd.uni()))
            {
                const bool raw = rough(); const float to = note + (rnd.uni() < 0.5f ? d.leap : 0) + rnd.bi() * (0.05f + 0.12f * drift);
                const int clip = raw ? pick (Strings, true, -1, to) : d.clip[rnd.next() >> 31];
                if (clip < 0) continue;
                const float reach = std::exp2 ((to - kRecordings[clip].note) / 12) * length * kTapeRate, room = std::max (0.f, (float) kRecordings[clip].length - reach);
                if (auto* g = sow (d, clip, rnd.uni() * room, to, 0.7f + 0.3f * rnd.uni(), 0.75f * rnd.bi())) g->ages = length;
            }
            gate = high ? 1 : 1 - am;
        }
        else if (mode == Motor)                                                                               // a closed groove: every beat returns to the same place of the tape
        {
            if (beat || d.clip[0] < 0)
            {
                for (int k = 0; k < 2; ++k)
                    if (d.clip[k] < 0 || rnd.uni() < 0.04f + 0.4f * steps) { d.clip[k] = pick (Motor, false, -1, note); d.from[k] = rnd.uni() * 0.7f * (float) kRecordings[d.clip[k]].length; }
                d.scan[0] = 0;
            }
            d.scan[0] += time * kTapeRate; length = 0.06f + 0.22f * slew; d.wait -= time;
            for (; d.wait <= 0; d.wait += length / 9 * (0.5f + rnd.uni()))
            {
                d.head ^= 1; const bool raw = rough(); const int clip = raw ? pick (Motor, true, -1, note) : d.clip[d.head]; const float size = (float) kRecordings[clip].length;
                const float place = (raw ? rnd.uni() * size : d.from[d.head] + d.scan[0]) + rnd.bi() * 0.012f * kTapeRate;
                const float to = note + d.leap + (rnd.uni() < 0.3f ? -12 : 0) + rnd.bi() * (0.1f + 0.2f * drift);  // the lower ones give it weight
                if (auto* g = sow (d, clip, std::fmod (std::max (0.f, place), size * 0.9f), to, 0.7f + 0.3f * rnd.uni(), 0.7f * rnd.bi())) g->ages = length;
            }
            const float push = 1 - d.clock; gate = 1 - am * (1 - push * push);
        }
        else if (mode >= Creak)                                                                               // every beat starts a slow passage over one creak, sigh, gate or sole
        {
            if (beat && mode == Soles) d.clock -= rnd.uni();                                                  // feet keep no time
            if (beat && ! (mode == Sighs && d.scan[d.head ^ 1] >= 0)) { d.head ^= 1; const int h = d.head; d.clip[h] = pick (mode, rough(), -1, note); d.scan[h] = 0; d.pace[h] = (1 - 0.8f * slew) * (0.75f + 0.5f * rnd.uni()); d.from[h] = d.leap; }  // a sigh is never cut by the next one
            length = 0.06f + 0.1f * slew; d.wait -= time; const float reach = 1 - 0.85f * am;
            const auto fade = [&] (int h) { return mode == Sighs && am > 0 ? std::min (1.f, 2 * (1 - d.scan[h] / (reach * (float) kRecordings[d.clip[h]].length))) : 1.f; };   // a shortened sigh dies away too
            for (int h = 0; h < 2; ++h)
                if (d.scan[h] >= 0 && (d.scan[h] += time * (float) kRecordings[d.clip[h]].rate * d.pace[h]) > reach * (float) kRecordings[d.clip[h]].length) d.scan[h] = -1;
            for (; d.wait <= 0; d.wait += length / 5 * (0.6f + 0.8f * rnd.uni()))
                for (int h = 0; h < 2; ++h)
                    if (d.scan[h] >= 0)
                        if (auto* g = sow (d, d.clip[h], d.scan[h] + rnd.bi() * 0.008f * (float) kRecordings[d.clip[h]].rate, note + d.from[h] + rnd.bi() * 0.15f * drift, (0.7f + 0.3f * rnd.uni()) * fade (h), (h ? 0.45f : -0.45f) + 0.3f * rnd.bi())) g->ages = length;
        }

        // Long rings make room for quick strikes
        const float ring = mode == Bell ? std::min (2.8f * std::pow (0.02f, am), 1.4f / hertz) : std::min (0.6f * std::pow (0.03f, am), 3 / hertz);
        const float fall = std::exp (-1 / (sr * ring)), touch = 1 - std::exp (-1 / (sr * (0.0006f + 0.08f * smooth))), open = 1 - std::exp (-1 / (sr * (0.002f + 0.03f * smooth)));
        float l[kTick] {}, r[kTick] {}; const float bent = std::exp2 ((mode == Voice ? 0.25f : 2) * d.bend);
        for (auto& g : d.grains)
        {
            if (g.tape == nullptr) continue;
            const float step = clamp (g.step * (g.struck ? std::exp2 (2 * fm * (1 - g.level)) : bent), 0.01f, 8), older = g.struck ? 0 : 1 / (g.ages * sr);
            for (int s = 0; s < n; ++s)
            {
                const int k = (int) g.at; const float f = (float) (g.at - k), a = sample (*g.tape, k - 1), b = sample (*g.tape, k), c = sample (*g.tape, k + 1), e = sample (*g.tape, k + 2);
                float y = b + 0.5f * f * (c - a + f * (2 * a - 5 * b + 4 * c - e + f * (3 * (b - c) + e - a)));
                if (g.struck) { g.level *= fall; g.soft += touch * (g.level - g.soft); y *= g.soft; }
                else { g.age += older; const float w = sine() (std::min (std::min (g.age, std::max (0.f, 1 - g.age)) / g.edge, 1.f) * 0.25f); y *= w * w; }
                l[s] += y * g.left; r[s] += y * g.right; g.at += step;
            }
            if (g.at >= g.tape->length || (g.struck ? g.level < 0.003f : g.age >= 1)) g.tape = nullptr;
        }
        for (int s = 0; s < n; ++s) { d.sub += open * ((struck ? 1 : gate) - d.sub); const float y = d.sub * loud[mode]; L[s] += l[s] * y; R[s] += r[s] * y; }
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
