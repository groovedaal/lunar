// Parameters and presets for the plugin. Mirrors Web/presets.js: keep both in step.
#include "Params.h"
#include <cctype>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <map>
#include <utility>

namespace lunar {
namespace {

using Pairs = std::vector<std::pair<int, float>>;
const std::vector<std::string> kSwitch { "Off", "On" };
const char* const kNames = "ABCDEF";

void add (std::vector<Spec>& out, int index, std::string id, std::string name, std::string label,
          float min, float max, float def, Unit unit = Unit::Plain, std::vector<std::string> choices = {})
{
    if (unit == Unit::Switch) choices = kSwitch;
    out.push_back ({ index, std::move (id), std::move (name), std::move (label), min, max, def, unit, std::move (choices) });
}

std::vector<Spec> makeSpecs()
{
    std::vector<Spec> s; const auto U = Unit::Seconds;
    const std::vector<std::string> modes { "Low-pass", "Band-pass" };
    add (s, GAIN, "gain", "VOLUME", "VOLUME", 0, 1, .7f);
    add (s, ROOT, "root", "ROOT", "ROOT", 24, 60, 36, Unit::Note);
    add (s, PERIOD, "period", "ORBIT", "ORBIT", 8, 900, 90, U);
    add (s, DEPTH, "depth", "DEPTH", "DEPTH", 0, 1, .8f);
    add (s, LIGHT, "light", "LIGHT", "LIGHT", 0, 1, 0, Unit::Degrees);
    add (s, DRIFT, "drift", "DRIFT", "DRIFT", 0, 1, .4f);
    add (s, CUT_L, "cut_l", "LEFT CUTOFF", "CUTOFF", 0, 1, .6f, Unit::Hertz);
    add (s, RES_L, "res_l", "LEFT RESO", "RESONANCE", 0, 1, .2f);
    add (s, MODE_L, "mode_l", "LEFT FILTER", "MODE", 0, 1, 0, Unit::Choice, modes);
    add (s, CUT_R, "cut_r", "RIGHT CUTOFF", "CUTOFF", 0, 1, .6f, Unit::Hertz);
    add (s, RES_R, "res_r", "RIGHT RESO", "RESONANCE", 0, 1, .2f);
    add (s, MODE_R, "mode_r", "RIGHT FILTER", "MODE", 0, 1, 0, Unit::Choice, modes);
    add (s, SWEEP, "sweep", "FILTER WANDER", "WANDER", 0, 1, .3f);
    add (s, SWEEP_TIME, "sweep_time", "WANDER EVERY", "EVERY", 1, 180, 25, U);
    add (s, DRIVE, "drive", "DRIVE", "DRIVE", 0, 1, .2f);
    add (s, DRIVE_MIX, "drive_mix", "DRIVE MIX", "BLEND", 0, 1, .3f);
    add (s, SPACE, "space", "SPACE MIX", "AMOUNT", 0, 1, .4f);
    add (s, DECAY, "decay", "SPACE DECAY", "DECAY", .5f, 90, 12, U);
    add (s, SHIMMER, "shimmer", "SHIMMER", "SHIMMER", 0, 1, 0);
    add (s, SPACE_TONE, "space_tone", "SPACE TONE", "TONE", 0, 1, .5f);

    const float tunes[kOscs] { 0, .05f, 12, 7.02f, 12.04f };
    for (int i = 0; i < kDrones; ++i)
    {
        const int b = kDroneBase + i * kDroneParams;
        const std::string x (1, (char) (kNames[i] + 32)), X (1, kNames[i]);
        const auto D = [&] (int k, const char* id, const char* label, float min, float max, float def, Unit unit = Unit::Plain)
        { add (s, b + k, x + "_" + id, X + " " + label, label, min, max, def, unit); };
        D (ON, "on", "ON", 0, 1, 0, Unit::Switch);
        D (LEVEL, "level", "LEVEL", 0, 1, .6f);
        D (PAN, "pan", "PAN", -1, 1, 0, Unit::Pan);
        D (NOTE, "note", "PITCH", -24, 48, 0, Unit::Semitones);
        D (TONE, "tone", "TONE", 0, 1, .6f);
        D (ATTACK, "attack", "FADE IN", .02f, 90, 8, U);
        D (RELEASE, "release", "FADE OUT", .02f, 90, 10, U);
        D (SPEED, "speed", "SPEED", -3, 3, 1, Unit::Times);
        D (PHASE, "phase", "POSITION", 0, 1, 0, Unit::Degrees);
        D (LIGHT_LEVEL, "light_level", "TO LEVEL", 0, 1, .7f);
        D (LIGHT_PITCH, "light_pitch", "TO PITCH", -12, 12, 0, Unit::Semitones);
        D (LIGHT_TONE, "light_tone", "TO TONE", -1, 1, .3f);
        if (i < kSwarms)
        {
            for (int o = 0; o < kOscs; ++o)
            {
                const auto n = std::to_string (o + 1);
                add (s, b + TUNE + o, x + "_osc" + n, X + " OSC " + n, "OSC " + n, -24, 48, tunes[o], Unit::Semitones);
            }
            for (int o = 0; o < kOscs; ++o)
            {
                const auto n = std::to_string (o + 1);
                add (s, b + PLAY + o, x + "_play" + n, X + " OSC " + n + " ON", "OSC " + n, 0, 1, 1, Unit::Switch);
            }
            D (TENSION, "tension", "TENSION", 0, 1, 0);
            D (SPREAD, "spread", "WIDTH", 0, 1, .6f);
        }
        else
        {
            D (RATE, "rate", "CLOCK", .03f, 400, 1, Unit::Rate);
            D (FM, "fm", "BEND", -1, 1, 0);
            D (FM_SLEW, "fm_slew", "SLEW", 0, 1, .1f);
            D (AM, "am", "CHOP", 0, 1, 0);
            D (STEPS, "steps", "RANDOM", 0, 1, 0);
            D (NOISE, "noise", "NOISE", 0, 1, 0);
        }
    }

    for (int i = 0; i < kPlates; ++i)
    {
        const auto n = std::to_string (i + 1);
        add (s, PITCH + i, "plate" + n + "_pitch", "PLATE " + n + " PITCH", n, -24, 36, 0, Unit::Semitones);
    }
    for (int i = 0; i < kPlates; ++i)
    {
        const auto n = std::to_string (i + 1);
        add (s, ENABLE + i, "plate" + n, "PLATE " + n, n, 0, 1, 1, Unit::Switch);
    }
    add (s, HOLD_DRONES, "hold_drones", "HOLD DRONES", "HOLD DRONES", 0, 1, 1, Unit::Switch);
    add (s, KEY_MODE, "key_mode", "PLATES", "PLATES", 0, 2, 0, Unit::Choice, { "Play notes", "Move the drones", "Notes and drones" });
    add (s, KEY_LEVEL, "key_level", "KEY LEVEL", "LEVEL", 0, 1, .6f);
    add (s, KEY_SHAPE, "key_shape", "KEY SHAPE", "SHAPE", 0, 1, .3f);
    add (s, KEY_SUB, "key_sub", "KEY SUB", "SUB", 0, 1, .3f);
    add (s, KEY_TONE, "key_tone", "KEY TONE", "TONE", 0, 1, .45f);
    add (s, KEY_ATTACK, "key_attack", "KEY ATTACK", "ATTACK", .005f, 30, .6f, U);
    add (s, KEY_RELEASE, "key_release", "KEY RELEASE", "RELEASE", .02f, 60, 4, U);
    add (s, KEY_OCTAVE, "key_octave", "OCTAVE", "OCTAVE", -2, 2, 0, Unit::Octave);
    add (s, KEY_TOUCH, "key_touch", "TOUCH", "TOUCH", 0, 1, .7f);
    add (s, KEY_GLIDE, "key_glide", "GLIDE", "GLIDE", .02f, 60, 3, U);
    add (s, BEND_RANGE, "bend_range", "BEND", "BEND", 0, 24, 2, Unit::Semitones);
    add (s, BEND_NOTES, "bend_notes", "BEND NOTES", "BEND NOTES", 0, 1, 1, Unit::Switch);
    add (s, BEND_DRONES, "bend_drones", "BEND DRONES", "BEND DRONES", 0, 1, 1, Unit::Switch);
    add (s, VIB_RATE, "vib_rate", "VIB RATE", "VIB RATE", .1f, 12, 4.5f, Unit::Rate);
    add (s, VIB_DEPTH, "vib_depth", "VIBRATO", "VIBRATO", 0, 1, 0);
    add (s, HOLD_NOTES, "hold_notes", "HOLD NOTES", "HOLD NOTES", 0, 1, 0, Unit::Switch);
    add (s, BEND_STAYS, "bend_stays", "BEND STAYS", "BEND STAYS", 0, 1, 0, Unit::Switch);
    return s;
}

//--- Presets: only what differs from the defaults, as in Web/presets.js
struct DroneData { Pairs set; std::vector<float> tune; };
struct PresetData { const char* name; const char* about; const char* scale; Pairs g; DroneData d[kDrones]; };
const DroneData kOff { { { ON, 0 } }, {} };

const std::map<std::string, std::array<float, kPlates>>& scales()
{
    static const std::map<std::string, std::array<float, kPlates>> s {
        { "Harmonic series", { 0, 2.04f, 3.86f, 5.51f, 7.02f, 8.41f, 9.69f, 10.88f, 12, 14.04f, 15.86f, 19.02f } },
        { "Pure minor", { 0, 2.04f, 3.16f, 4.98f, 7.02f, 8.14f, 9.96f, 12, 14.04f, 15.16f, 16.98f, 19.02f } },
        { "Major pentatonic", { 0, 2.04f, 3.86f, 7.02f, 8.84f, 12, 14.04f, 15.86f, 19.02f, 20.84f, 24, 26.04f } },
        { "Minor pentatonic", { 0, 3.16f, 4.98f, 7.02f, 9.96f, 12, 15.16f, 16.98f, 19.02f, 21.96f, 24, 27.16f } },
        { "Chromatic", { 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 } },
        { "Quarter tones", { 0, .5f, 1, 1.5f, 2, 2.5f, 3, 3.5f, 4, 4.5f, 5, 5.5f } } };
    return s;
}

// Tunings are in semitones: 7.02 is a pure fifth, 3.86 a pure major third, 9.69 the seventh harmonic
const PresetData kPresets[] {
    { "Mare Tranquillitatis", "A calm open fifth. Overtones appear as each drone turns towards the light.", "Harmonic series",
      { { ROOT, 36 }, { PERIOD, 80 }, { CUT_L, .62f }, { CUT_R, .65f }, { SWEEP, .35f }, { SPACE, .5f }, { DECAY, 18 }, { DRIVE, .15f }, { DRIVE_MIX, .25f }, { GAIN, .92f } },
      { { { { LEVEL, .8f }, { TONE, .5f }, { ATTACK, 4 }, { LIGHT_LEVEL, .35f } }, { 0, .04f, 12, 12.05f, 19.02f } },
        { { { NOTE, 7.02f }, { LEVEL, .62f }, { TONE, .5f }, { PAN, -.4f }, { SPEED, 1.31f }, { PHASE, .3f }, { ATTACK, 9 } }, { 0, .03f, 12, -.04f, 24 } },
        { { { NOTE, 12 }, { LEVEL, .55f }, { TONE, .55f }, { PAN, .4f }, { SPEED, -.77f }, { PHASE, .55f }, { ATTACK, 14 } }, { 0, 3.86f, 7.02f, 12.03f, 14.04f } },
        { { { NOTE, 24 }, { LEVEL, .42f }, { TONE, .6f }, { SPEED, 1.93f }, { PHASE, .75f }, { ATTACK, 18 }, { LIGHT_LEVEL, 1 } }, { 0, .06f, 7.02f, 9.69f, 12 } },
        kOff,
        { { { NOTE, 36 }, { NOISE, 1 }, { LEVEL, .28f }, { RATE, .11f }, { AM, .6f }, { TONE, .7f }, { SPEED, .6f }, { PHASE, .5f }, { ATTACK, 16 }, { LIGHT_LEVEL, .9f } }, {} } } },
    { "Regolith", "Low, grainy and heavy. Two machines grind under a swarm that never settles.", "Quarter tones",
      { { ROOT, 29 }, { PERIOD, 60 }, { CUT_L, .52f }, { RES_L, .55f }, { CUT_R, .57f }, { RES_R, .6f }, { SWEEP, .6f }, { SWEEP_TIME, 18 }, { DRIVE, .65f }, { DRIVE_MIX, .6f },
        { SPACE, .3f }, { DECAY, 7 }, { SPACE_TONE, .35f }, { DRIFT, .7f }, { GAIN, .8f } },
      { { { { LEVEL, .85f }, { TONE, .55f }, { ATTACK, 3 }, { LIGHT_LEVEL, .3f }, { TENSION, .25f } }, { 0, .11f, -.09f, 12.08f, 7.1f } },
        { { { NOTE, 12 }, { LEVEL, .55f }, { TONE, .55f }, { PAN, -.5f }, { SPEED, 1.4f }, { PHASE, .4f }, { TENSION, .4f }, { LIGHT_PITCH, -1 } }, { 0, .2f, 5.9f, 12, 13.1f } },
        { { { NOTE, 19 }, { LEVEL, .4f }, { PAN, .5f }, { SPEED, -.9f }, { PHASE, .65f }, { LIGHT_PITCH, 1.05f } }, { 0, .1f, -.12f, 1.05f, 12 } },
        kOff,
        { { { NOTE, 5 }, { LEVEL, .5f }, { RATE, 5.3f }, { FM, .35f }, { FM_SLEW, .25f }, { AM, .5f }, { NOISE, .15f }, { TONE, .5f }, { PAN, -.3f }, { SPEED, .8f }, { PHASE, .2f }, { LIGHT_LEVEL, .8f } }, {} },
        { { { NOTE, 24 }, { LEVEL, .42f }, { RATE, .7f }, { STEPS, .5f }, { FM_SLEW, .5f }, { NOISE, .6f }, { TONE, .55f }, { PAN, .5f }, { SPEED, 1.7f }, { PHASE, .7f }, { LIGHT_LEVEL, .95f } }, {} } } },
    { "Zero phase", "Ten saws almost in unison. Listen to the beats slow down, stop and turn around.", "Major pentatonic",
      { { ROOT, 33 }, { PERIOD, 120 }, { CUT_L, .68f }, { RES_L, .15f }, { CUT_R, .68f }, { RES_R, .15f }, { SWEEP, .4f }, { SWEEP_TIME, 40 }, { SPACE, .35f }, { DECAY, 9 },
        { DRIFT, .15f }, { DRIVE, .2f }, { DRIVE_MIX, .3f }, { GAIN, .85f } },
      { { { { LEVEL, .8f }, { TONE, .6f }, { ATTACK, 5 }, { LIGHT_LEVEL, .2f }, { LIGHT_PITCH, .12f }, { SPREAD, 1 } }, { 0, .02f, -.02f, .05f, 12.01f } },
        { { { NOTE, 12 }, { LEVEL, .65f }, { TONE, .6f }, { SPEED, -1.21f }, { PHASE, .5f }, { LIGHT_LEVEL, .5f }, { LIGHT_PITCH, -.1f }, { SPREAD, 1 }, { ATTACK, 10 } }, { 0, .015f, -.03f, .01f, 12.02f } },
        { { { NOTE, 19.02f }, { LEVEL, .5f }, { SPEED, .63f }, { PHASE, .25f }, { LIGHT_LEVEL, .9f }, { LIGHT_PITCH, .08f }, { SPREAD, 1 }, { ATTACK, 16 } }, { 0, .02f, -.015f, .04f, 0 } },
        kOff, kOff, kOff } },
    { "Far side", "Mostly dark. Voices surface for a moment inside a very long space and leave.", "Minor pentatonic",
      { { ROOT, 38 }, { PERIOD, 45 }, { DEPTH, 1 }, { CUT_L, .60f }, { RES_L, .35f }, { CUT_R, .70f }, { RES_R, .4f }, { MODE_R, 1 }, { SWEEP, .5f }, { SWEEP_TIME, 30 },
        { SPACE, .78f }, { DECAY, 50 }, { SHIMMER, .25f }, { SPACE_TONE, .45f }, { DRIVE, .1f }, { DRIVE_MIX, .2f }, { DRIFT, .5f }, { GAIN, .95f } },
      { { { { LEVEL, .62f }, { TONE, .4f }, { LIGHT_LEVEL, .6f }, { ATTACK, 6 } }, { 0, .05f, 12, 7.02f, 0 } },
        { { { NOTE, 14.04f }, { LEVEL, .6f }, { PAN, -.6f }, { SPEED, 1.37f }, { PHASE, .33f }, { LIGHT_LEVEL, 1 }, { ATTACK, 8 } }, { 0, .04f, 3.16f, 7.02f, 12 } },
        { { { NOTE, 22.18f }, { LEVEL, .55f }, { PAN, .6f }, { SPEED, -1.13f }, { PHASE, .6f }, { LIGHT_LEVEL, 1 }, { ATTACK, 8 } }, { 0, .03f, 4.98f, 7.02f, 12 } },
        { { { NOTE, 31.02f }, { LEVEL, .42f }, { SPEED, 2.1f }, { PHASE, .8f }, { LIGHT_LEVEL, 1 }, { TONE, .55f }, { ATTACK, 12 } }, { 0, .06f, 2.04f, 7.02f, 12 } },
        { { { NOTE, 36 }, { LEVEL, .28f }, { RATE, .23f }, { STEPS, .6f }, { FM_SLEW, 0 }, { AM, .9f }, { TONE, .6f }, { PAN, .7f }, { SPEED, -1.9f }, { PHASE, .1f }, { LIGHT_LEVEL, 1 } }, {} },
        { { { NOTE, 40 }, { NOISE, 1 }, { LEVEL, .32f }, { RATE, .07f }, { AM, .8f }, { PAN, -.5f }, { SPEED, .7f }, { PHASE, .5f }, { LIGHT_LEVEL, 1 } }, {} } } },
    { "Telemetry", "Clocks, chirps and radio noise from the two machines over a thin, cold chord.", "Pure minor",
      { { ROOT, 41 }, { PERIOD, 30 }, { CUT_L, .78f }, { RES_L, .4f }, { CUT_R, .74f }, { RES_R, .45f }, { SWEEP, .5f }, { SWEEP_TIME, 12 }, { SPACE, .45f }, { DECAY, 14 },
        { DRIVE, .3f }, { DRIVE_MIX, .35f }, { GAIN, .85f } },
      { { { { LEVEL, .6f }, { TONE, .45f }, { ATTACK, 5 }, { LIGHT_LEVEL, .4f } }, { 0, .03f, 12, 0, 0 } },
        { { { NOTE, 14.04f }, { LEVEL, .45f }, { PAN, -.4f }, { SPEED, 1.2f }, { PHASE, .4f }, { LIGHT_LEVEL, .9f } }, { 0, .04f, 7.02f, 0, 0 } },
        { { { NOTE, 22.18f }, { LEVEL, .4f }, { PAN, .4f }, { SPEED, -.8f }, { PHASE, .7f }, { LIGHT_LEVEL, .9f } }, { 0, .05f, 4.98f, 0, 0 } },
        kOff,
        { { { NOTE, 24 }, { LEVEL, .42f }, { RATE, 6.7f }, { STEPS, .45f }, { FM, .1f }, { FM_SLEW, 0 }, { AM, 1 }, { TONE, .65f }, { PAN, -.6f }, { SPEED, .9f }, { PHASE, .05f }, { LIGHT_LEVEL, .8f }, { ATTACK, 2 } }, {} },
        { { { NOTE, 17 }, { LEVEL, .4f }, { RATE, 1.3f }, { FM, .8f }, { FM_SLEW, .45f }, { AM, .3f }, { NOISE, .35f }, { TONE, .6f }, { PAN, .6f }, { SPEED, 1.6f }, { PHASE, .5f }, { LIGHT_LEVEL, .9f }, { ATTACK, 3 } }, {} } } },
    { "Terminator line", "Light bends the pitch. The chord slides between two harmonies as the drones cross over.", "Pure minor",
      { { ROOT, 34 }, { PERIOD, 70 }, { DEPTH, 1 }, { CUT_L, .66f }, { RES_L, .3f }, { CUT_R, .63f }, { RES_R, .3f }, { SWEEP, .3f }, { SPACE, .55f }, { DECAY, 24 },
        { SHIMMER, .12f }, { DRIVE, .25f }, { DRIVE_MIX, .35f }, { GAIN, .9f } },
      { { { { LEVEL, .75f }, { TONE, .52f }, { LIGHT_LEVEL, .2f }, { ATTACK, 4 } }, { 0, .04f, 7.02f, 12, 0 } },
        { { { NOTE, 12 }, { LEVEL, .6f }, { PAN, -.4f }, { SPEED, 1 }, { PHASE, 0 }, { LIGHT_LEVEL, .3f }, { LIGHT_PITCH, 1.96f }, { ATTACK, 8 } }, { 0, 7.02f, 3.16f, 12, 7.02f } },
        { { { NOTE, 19.02f }, { LEVEL, .55f }, { PAN, .4f }, { SPEED, 1 }, { PHASE, .5f }, { LIGHT_LEVEL, .3f }, { LIGHT_PITCH, -2.04f }, { ATTACK, 10 } }, { 0, 3.16f, 7.02f, 5, 12 } },
        { { { NOTE, 24 }, { LEVEL, .42f }, { SPEED, -.5f }, { PHASE, .3f }, { LIGHT_LEVEL, .8f }, { LIGHT_PITCH, 2.04f }, { ATTACK, 15 } }, { 0, .05f, 7.02f, 14.04f, 12 } },
        kOff, kOff } } };

std::array<float, kNumParams> expand (const PresetData& p)
{
    std::array<float, kNumParams> v {};
    for (const auto& s : specs()) v[(size_t) s.index] = s.def;
    for (const auto& [k, x] : p.g) v[(size_t) k] = x;
    for (int i = 0; i < kDrones; ++i)
    {
        const int b = kDroneBase + i * kDroneParams; v[(size_t) (b + ON)] = 1;   // a preset's drones are on unless it says otherwise
        for (const auto& [k, x] : p.d[i].set) v[(size_t) (b + k)] = x;
        for (size_t o = 0; o < p.d[i].tune.size(); ++o) v[(size_t) b + TUNE + o] = p.d[i].tune[o];
    }
    const auto& scale = scales().at (p.scale);
    for (int i = 0; i < kPlates; ++i) v[(size_t) (PITCH + i)] = scale[(size_t) i];
    return v;
}

std::string print (const char* f, double x) { char b[48]; std::snprintf (b, sizeof b, f, x); return b; }

} // namespace

const std::vector<Spec>& specs() { static const auto s = makeSpecs(); return s; }

const std::vector<int>& hostOrder()
{
    static const auto order = []
    {
        std::vector<int> o { LIGHT, DEPTH, PERIOD, KEY_LEVEL, DRIVE_MIX, SPACE, GAIN,          // playing, after RUN
                             CUT_L, RES_L, CUT_R, RES_R, DRIVE, DECAY, SHIMMER, SPACE_TONE };   // effects
        for (int i = 0; i < kDrones; ++i)                                                       // one page for each drone
        {
            const int b = kDroneBase + i * kDroneParams;
            for (int k : { ON, LEVEL, TONE, NOTE }) o.push_back (b + k);
            if (i < kSwarms) for (int k : { TENSION, SPREAD, LIGHT_LEVEL, SPEED }) o.push_back (b + k);
            else for (int k : { RATE, FM, AM, STEPS }) o.push_back (b + k);
        }
        o.resize ((size_t) kHostLimit - 1);   // the last one, RANDOM of drone F, does not fit
        return o;
    }();
    return order;
}

float fit (const Spec& d, float v)
{
    v = clamp (v, d.min, d.max);
    return d.unit == Unit::Switch || d.unit == Unit::Choice || d.unit == Unit::Octave ? std::round (v) : v;
}

const std::vector<Preset>& presets()
{
    static const auto all = [] { std::vector<Preset> v; for (const auto& p : kPresets) v.push_back ({ p.name, p.about, expand (p) }); return v; }();
    return all;
}

// The same text as fmt() in Web/app.js
std::string format (const Spec& d, float v)
{
    static const char* const notes[12] { "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B" };
    const std::string sign = v > 0 ? "+" : "";
    switch (d.unit)
    {
        case Unit::Seconds: return v < 1 ? print ("%.0f ms", std::round (v * 1000)) : v < 120 ? print (v < 10 ? "%.1f s" : "%.0f s", v) : print ("%.1f min", v / 60);
        case Unit::Hertz: { const double h = 25 * std::pow (640.0, (double) v); return h < 1000 ? print ("%.0f Hz", std::round (h)) : print ("%.1f kHz", h / 1000); }
        case Unit::Rate: return v < 1 ? print ("%.1f s", 1 / std::max (1e-6f, v)) : print (v < 10 ? "%.1f Hz" : "%.0f Hz", v);
        case Unit::Octave: { const int n = (int) std::lround (v); return (n > 0 ? "+" : "") + std::to_string (n); }
        case Unit::Semitones: return sign + print ("%.2f", v);
        case Unit::Times: return print ("%.2f\xc3\x97", v);
        case Unit::Degrees: return std::to_string ((int) std::lround (v * 360) % 360) + "\xc2\xb0";
        case Unit::Note:
        {
            const int n = (int) std::lround (v), c = (int) std::lround ((v - (float) n) * 100);
            return notes[((n % 12) + 12) % 12] + std::to_string ((int) std::floor (n / 12.0) - 1) + (c ? (c > 0 ? "+" : "") + std::to_string (c) : "");
        }
        case Unit::Pan: return std::fabs (v) < .01f ? "centre" : std::to_string ((int) std::lround (std::fabs (v) * 100)) + (v < 0 ? " L" : " R");
        case Unit::Switch:
        case Unit::Choice: return d.choices[(size_t) std::clamp ((int) std::lround (v), 0, (int) d.choices.size() - 1)];
        case Unit::Plain: break;
    }
    return (d.min < 0 ? sign : "") + std::to_string ((int) std::lround (v * 100));
}

float parse (const Spec& d, const std::string& text)
{
    std::string t; for (char c : text) t += (char) std::tolower ((unsigned char) c);
    const auto has = [&t] (const char* s) { return t.find (s) != std::string::npos; };
    for (size_t i = 0; i < d.choices.size(); ++i)
    {
        std::string c; for (char ch : d.choices[i]) c += (char) std::tolower ((unsigned char) ch);
        if (t == c) return (float) i;
    }
    const char* start = t.c_str(); while (*start && ! (std::isdigit ((unsigned char) *start) || *start == '-' || *start == '+' || *start == '.')) ++start;
    double x = std::strtod (start, nullptr);
    switch (d.unit)
    {
        case Unit::Seconds: x *= has ("ms") ? .001 : has ("min") ? 60 : 1; break;
        case Unit::Hertz: x = std::log (std::max (1.0, x * (has ("k") ? 1000 : 1)) / 25) / std::log (640.0); break;
        case Unit::Rate: if (has ("s") && ! has ("hz")) x = 1 / std::max (1e-6, x); break;
        case Unit::Degrees: x = std::fmod (x / 360 + 1, 1.0); break;
        case Unit::Pan: x = has ("cent") ? 0 : x / 100 * (has ("l") ? -1 : 1); break;
        case Unit::Note:
        {
            static const int steps[7] { 9, 11, 0, 2, 4, 5, 7 };   // a to g
            if (! t.empty() && t[0] >= 'a' && t[0] <= 'g')
            {
                size_t i = 1; int n = steps[t[0] - 'a'];
                if (i < t.size() && t[i] == '#') { ++n; ++i; }
                char* end = nullptr; const long octave = std::strtol (t.c_str() + i, &end, 10);
                const double cents = end && *end ? std::strtod (end, nullptr) : 0;
                x = (double) (n + 12 * (octave + 1)) + cents / 100;
            }
            break;
        }
        case Unit::Plain: x /= 100; break;
        default: break;
    }
    return std::clamp ((float) x, d.min, d.max);
}

} // namespace lunar
