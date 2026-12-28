#include "Processor.h"
#include "Editor.h"
#include <cmath>

using namespace juce;

namespace {

AudioProcessorValueTreeState::ParameterLayout layout()
{
    AudioProcessorValueTreeState::ParameterLayout out;
    out.add (std::make_unique<AudioParameterBool> (ParameterID { "run", 1 }, "RUN", false));
    const auto& init = lunar::presets().front().values;   // a new instance opens on the first preset
    for (const auto& s : lunar::specs())
    {
        const lunar::Spec* spec = &s; const ParameterID id { s.id, 1 }; const float def = init[(size_t) s.index];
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
    for (const auto& s : lunar::specs()) raw[(size_t) s.index] = state.getRawParameterValue (s.id);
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
    for (int i = 0; i < lunar::kPlates; ++i) { held[i] = 0; latched[i] = down[i] = false; }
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

    midi (messages);
    e.process (buffer.getWritePointer (0), buffer.getWritePointer (1), buffer.getNumSamples());
    for (int c = 2; c < buffer.getNumChannels(); ++c) buffer.clear (c, 0, buffer.getNumSamples());
}

// Temporary until the MIDI design of step 3: each note plays the plate of its pitch class
void Processor::midi (const MidiBuffer& messages)
{
    auto& e = *engine;
    const bool hold = e.target[lunar::HOLD_NOTES] > .5f;
    if (! hold) for (auto& l : latched) l = false;
    const auto sync = [&] (int i, bool retrigger)
    {
        const bool want = held[i] > 0 || latched[i];
        if (want != down[i] || (want && retrigger)) e.key (i, want, press[i]);
        down[i] = want;
    };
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
    for (int i = 0; i < lunar::kPlates; ++i) sync (i, false);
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
        if (auto* p = state.getParameter (s.id)) p->setValueNotifyingHost (p->convertTo0to1 (v[(size_t) s.index]));
    pending = Glide;
    updateHostDisplay (ChangeDetails().withProgramChanged (true));
}

void Processor::getStateInformation (MemoryBlock& out)
{
    auto tree = state.copyState();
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
    pending = Jump;
}

AudioProcessorEditor* Processor::createEditor() { return new Editor (*this); }

AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new Processor(); }
