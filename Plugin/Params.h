// Parameters and presets for the plugin. Mirrors Web/presets.js: keep both in step.
#pragma once
#include "Engine.h"
#include <array>
#include <string>
#include <vector>

namespace lunar {

enum class Unit { Plain, Note, Seconds, Hertz, Rate, Octave, Semitones, Times, Degrees, Pan, Switch, Choice };

struct Spec {
    int index;                         // place in Engine::target
    std::string id, name, label;       // id never changes (host automation); name for the host; label for the panel
    float min, max, def;
    Unit unit;
    std::vector<std::string> choices;
    bool logarithmic() const { return min > 0 && unit != Unit::Note; }
};

// Every parameter the engine reads, in index order. Unused slots have no entry.
const std::vector<Spec>& specs();

// What the host sees besides RUN, which comes first: indices in the order of its controllers, eight to a page.
// The rest are only on the panel and in the state. Live fills its own panel only up to 64 parameters, and VST3 adds one for bypass.
constexpr int kHostLimit = 63;
const std::vector<int>& hostOrder();
float fit (const Spec&, float value);   // inside the range, and whole where the control moves in steps

struct Preset { std::string name, about; std::array<float, kNumParams> values; };
const std::vector<Preset>& presets();

std::string format (const Spec&, float value);
float parse (const Spec&, const std::string& text);

} // namespace lunar
