#include "Processor.h"
#include "LunarRecordings.h"
#include <algorithm>
#include <cmath>
#include <utility>

using namespace juce;

static_assert (lunar::kPanelParams == lunar::kNumParams && lunar::kPanelPlates == lunar::kPlates && lunar::kPanelDrones == lunar::kDrones);

namespace {

AudioProcessorValueTreeState::ParameterLayout layout()
{
    AudioProcessorValueTreeState::ParameterLayout out;
    out.add (std::make_unique<AudioParameterBool> (ParameterID { "run", 1 }, "RUN", false));
    const auto& init = lunar::presets().front().values;   // a new instance opens on the first preset
    int place = 1;
    for (const int index : lunar::hostOrder())
    {
        const auto& s = *std::find_if (lunar::specs().begin(), lunar::specs().end(), [index] (const auto& q) { return q.index == index; });
        const lunar::Spec* spec = &s; const ParameterID id { s.id, ++place };   // Audio Units sort by this number
        const float def = init[(size_t) s.index];
        switch (s.unit)
        {
            case lunar::Unit::Switch:
                out.add (std::make_unique<AudioParameterBool> (id, s.name, def > .5f));
                break;
            case lunar::Unit::Choice:
            {
                StringArray choices; for (const auto& c : s.choices) choices.add (c);
                out.add (std::make_unique<AudioParameterChoice> (id, s.name, choices, (int) std::lround (def)));
                break;
            }
            case lunar::Unit::Octave:
                out.add (std::make_unique<AudioParameterInt> (id, s.name, (int) s.min, (int) s.max, (int) std::lround (def),
                    AudioParameterIntAttributes().withStringFromValueFunction ([spec] (int v, int) { return String (lunar::format (*spec, (float) v)); })));
                break;
            default:
            {
                NormalisableRange<float> range (s.min, s.max);
                if (s.logarithmic())
                    range = NormalisableRange<float> (s.min, s.max,
                        [] (float a, float b, float x) { return a * std::pow (b / a, x); },
                        [] (float a, float b, float v) { return std::log (v / a) / std::log (b / a); },
                        [] (float a, float b, float v) { return jlimit (a, b, v); });
                out.add (std::make_unique<AudioParameterFloat> (id, s.name, range, def,
                    AudioParameterFloatAttributes()
                        .withStringFromValueFunction ([spec] (float v, int) { return String (lunar::format (*spec, v)); })
                        .withValueFromStringFunction ([spec] (const String& t) { return lunar::parse (*spec, t.toStdString()); })));
            }
        }
    }
    return out;
}

} // namespace

Processor::Processor()
    : AudioProcessor (BusesProperties().withOutput ("Output", AudioChannelSet::stereo(), true)),
      state (*this, nullptr, "LUNAR", layout())
{
    for (const auto& s : lunar::specs())
    {
        const auto i = (size_t) s.index;
        inner[i] = lunar::presets().front().values[i];
        params[i] = state.getParameter (s.id);
        raw[i] = params[i] != nullptr ? state.getRawParameterValue (s.id) : &inner[i];
    }
    for (auto& t : turns) t = -1.f;
    runs = state.getRawParameterValue ("run");
}

bool Processor::isBusesLayoutSupported (const BusesLayout& layouts) const
{
    return layouts.getMainInputChannelSet().isDisabled() && layouts.getMainOutputChannelSet() == AudioChannelSet::stereo();
}

void Processor::prepareToPlay (double sampleRate, int)
{
    engine = std::make_unique<lunar::Engine>();
    engine->prepare (sampleRate);
    engine->load (LunarRecordings::recordings_wav, (size_t) LunarRecordings::recordings_wavSize);
    for (int i = 0; i < lunar::kPlates; ++i) { held[i] = 0; latched[i] = down[i] = false; }
    panelBend = 0;   // a plate or a bend held on the panel comes back with the new engine
    pending = Jump;
}

void Processor::read()
{
    auto& t = engine->target;
    for (size_t i = 0; i < raw.size(); ++i) if (raw[i] != nullptr) t[i] = raw[i]->load (std::memory_order_relaxed);
}

void Processor::processBlock (AudioBuffer<float>& buffer, MidiBuffer& messages)
{
    ScopedNoDenormals noDenormals;
    if (engine == nullptr || buffer.getNumChannels() < 2) { buffer.clear(); return; }
    auto& e = *engine;
    read();
    const bool running = runs->load (std::memory_order_relaxed) > .5f;
    e.run (running);
    if (std::exchange (wasRunning, running) && ! running) releasing = true;   // stopping lets held notes go, from the panel or by automation

    // A new patch glides in while the orbits run and jumps when they are still; a restored session always jumps
    const auto load = pending.exchange (None);
    if (load == Jump || (load == Glide && ! running)) e.snap();
    else if (load == Glide) e.place();
    for (int i = 0; i < lunar::kDrones; ++i)
    {
        const float at = e.target[(size_t) (lunar::kDroneBase + i * lunar::kDroneParams + lunar::PHASE)];
        if (load == None && at != phase[i]) e.turn (i, at);   // moving POSITION moves the drone
        phase[i] = at;
        e.pad (i, pads[i].load (std::memory_order_relaxed));
    }

    readPanel();
    midi (messages);
    e.process (buffer.getWritePointer (0), buffer.getWritePointer (1), buffer.getNumSamples());
    show();
    for (int c = 2; c < buffer.getNumChannels(); ++c) buffer.clear (c, 0, buffer.getNumSamples());
}

// A plate sounds while a note, a latch or the panel holds it
void Processor::sync (int i, bool retrigger)
{
    const bool want = held[i] > 0 || latched[i] || panelKeys[i] > 0;
    if (want != down[i] || (want && retrigger)) engine->key (i, want, press[i]);
    down[i] = want;
}

void Processor::readPanel()
{
    auto& e = *engine;
    // The panel lets its held plates go when HOLD NOTES ends; this does it while its window is closed
    const bool hold = e.target[lunar::HOLD_NOTES] > .5f;
    if (holding && ! hold) for (auto& k : keys) k = 0.f;
    holding = hold;

    for (int i = 0; i < lunar::kDrones; ++i)
        if (const float angle = turns[i].exchange (-1.f); angle >= 0) e.turn (i, angle);
    for (int i = 0; i < lunar::kPlates; ++i)
        if (const float now = keys[i].load (std::memory_order_relaxed); now != panelKeys[i])
        {
            panelKeys[i] = now;
            if (now > 0) press[i] = now;
            sync (i, now > 0);
        }
    if (const float now = bends.load (std::memory_order_relaxed); now != panelBend) e.bend (panelBend = now);
}

// Two peaks, then the angle, light and level of each drone
void Processor::show()
{
    auto& e = *engine;
    for (size_t i = 0; i < 2; ++i) { display[i] = jmax (display[i].load(), e.peak[i]); e.peak[i] = 0; }
    for (size_t i = 0; i < lunar::kDrones; ++i)
    {
        const auto& d = e.drones[i];
        display[2 + i] = d.angle; display[8 + i] = d.light; display[14 + i] = d.amp;
    }
}

// Temporary until the MIDI design of step 3: each note plays the plate of its pitch class
void Processor::midi (const MidiBuffer& messages)
{
    auto& e = *engine;
    const bool hold = e.target[lunar::HOLD_NOTES] > .5f;
    if (! hold) for (auto& l : latched) l = false;
    if (releasing.exchange (false)) for (int i = 0; i < lunar::kPlates; ++i) { held[i] = 0; latched[i] = false; }
    for (const auto meta : messages)
    {
        const auto m = meta.getMessage();
        if (m.isNoteOn())
        {
            const int i = m.getNoteNumber() % lunar::kPlates; press[i] = .1f + .9f * m.getFloatVelocity();
            if (hold) latched[i] = ! latched[i]; else ++held[i];
            sync (i, true);
        }
        else if (m.isNoteOff())
        {
            const int i = m.getNoteNumber() % lunar::kPlates;
            if (held[i] > 0) --held[i];
            sync (i, false);
        }
        else if (m.isPitchWheel()) e.bend ((float) (m.getPitchWheelValue() - 8192) / 8192.f);
        else if (m.isAllNotesOff() || m.isAllSoundOff()) for (int i = 0; i < lunar::kPlates; ++i) { held[i] = 0; latched[i] = false; }
    }
    uint32_t plates = 0;
    for (int i = 0; i < lunar::kPlates; ++i) { sync (i, false); if (held[i] > 0 || latched[i]) plates |= 1u << i; }
    midiPlates = plates;
}

int Processor::getNumPrograms() { return (int) lunar::presets().size(); }

const String Processor::getProgramName (int index)
{
    return isPositiveAndBelow (index, getNumPrograms()) ? String (lunar::presets()[(size_t) index].name) : String();
}

// Hosts may repeat the current program when they restore a session: that must not undo the user's changes
void Processor::setCurrentProgram (int index)
{
    if (index != program.load()) load (index);
}

void Processor::load (int index)
{
    if (! isPositiveAndBelow (index, getNumPrograms())) return;
    program = index;
    const auto& v = lunar::presets()[(size_t) index].values;
    for (const auto& s : lunar::specs())
        setValue (s.index, v[(size_t) s.index]);
    pending = Glide;
    updateHostDisplay (ChangeDetails().withProgramChanged (true));
}

void Processor::getStateInformation (MemoryBlock& out)
{
    auto tree = state.copyState();
    for (const auto& s : lunar::specs())   // written like the host's parameters, so one can change sides without breaking a set
        if (params[(size_t) s.index] == nullptr)
        {
            auto child = tree.getChildWithProperty ("id", String (s.id));
            if (! child.isValid()) { child = ValueTree ("PARAM"); child.setProperty ("id", String (s.id), nullptr); tree.appendChild (child, nullptr); }
            child.setProperty ("value", getValue (s.index), nullptr);
        }
    tree.setProperty ("program", program.load(), nullptr);
    tree.setProperty ("version", JucePlugin_VersionString, nullptr);
    if (auto xml = tree.createXml()) copyXmlToBinary (*xml, out);
}

void Processor::setStateInformation (const void* data, int size)
{
    const auto xml = getXmlFromBinary (data, size);
    if (xml == nullptr || ! xml->hasTagName (state.state.getType())) return;
    const auto tree = ValueTree::fromXml (*xml);
    program = jlimit (0, getNumPrograms() - 1, (int) tree.getProperty ("program", 0));
    state.replaceState (tree);
    for (const auto& s : lunar::specs())
        if (const auto i = (size_t) s.index; params[i] == nullptr)
            inner[i] = lunar::fit (s, (float) tree.getChildWithProperty ("id", String (s.id)).getProperty ("value", lunar::presets().front().values[i]));
    pending = Jump;
}

//--- The panel. `program` is its preset: it was already saved with the state
AudioProcessorEditor* Processor::createEditor()
{
    panel.preset = program.load();
    if (getValue (lunar::HOLD_NOTES) < .5f) panel.latched = 0;
    return new lunar::WebEditor (*this, *this);
}

// Slots the engine leaves unused have no parameter and stay at zero
float Processor::getValue (int i) const { const auto* v = raw[(size_t) i]; return v != nullptr ? v->load() : 0.f; }
void Processor::beginGesture (int i) { if (auto* p = params[(size_t) i]) p->beginChangeGesture(); }
void Processor::setValue (int i, float v)
{
    if (auto* p = params[(size_t) i]) return p->setValueNotifyingHost (p->convertTo0to1 (v));
    for (const auto& s : lunar::specs())
        if (s.index == i && inner[(size_t) i].exchange (lunar::fit (s, v)) != lunar::fit (s, v))
            updateHostDisplay (ChangeDetails().withNonParameterStateChanged (true));   // the set has something to save
}
void Processor::endGesture (int i) { if (auto* p = params[(size_t) i]) p->endChangeGesture(); }

void Processor::loadValues (const std::vector<float>& values, bool place)
{
    const bool other = program.exchange (panel.preset) != panel.preset;
    for (int i = 0; i < lunar::kNumParams; ++i)
        if (raw[(size_t) i] != nullptr && std::abs (getValue (i) - values[(size_t) i]) > 1e-6f)
        {
            beginGesture (i); setValue (i, values[(size_t) i]); endGesture (i);
        }
    if (place) pending = Glide;
    if (other) updateHostDisplay (ChangeDetails().withProgramChanged (true));
}

void Processor::run (bool on)
{
    auto* p = state.getParameter ("run");
    p->beginChangeGesture(); p->setValueNotifyingHost (on ? 1.f : 0.f); p->endChangeGesture();
}

std::array<float, 20> Processor::getDisplay()
{
    panel.preset = program.load();   // the host may have changed it
    std::array<float, 20> out;
    for (size_t i = 0; i < out.size(); ++i) out[i] = i < 2 ? display[i].exchange (0) : display[i].load();
    return out;
}

AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new Processor(); }
