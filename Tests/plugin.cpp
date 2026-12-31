// Checks on the plugin without a host: what the host sees, the saved state and the notes held by MIDI. Run it with Tests/plugin.sh.
#include "Processor.h"
#include <iostream>

static int failures = 0;
static void check (const juce::String& name, bool ok, const juce::String& detail = {})
{
    if (! ok) ++failures;
    std::cout << (ok ? "ok    " : "FAIL  ") << name << (ok || detail.isEmpty() ? juce::String() : ": " + detail) << std::endl;
}

static void block (Processor& p, const juce::MidiBuffer& notes = {})
{
    juce::AudioBuffer<float> audio (2, 256); juce::MidiBuffer m (notes); p.processBlock (audio, m);
}
static juce::MidiBuffer note (int n, bool on)
{
    juce::MidiBuffer m; m.addEvent (on ? juce::MidiMessage::noteOn (1, n, .8f) : juce::MidiMessage::noteOff (1, n), 0); return m;
}

int main()
{
    juce::ScopedJuceInitialiser_GUI gui;

    //--- What the host sees
    Processor p; juce::StringArray names; bool sorted = true; int last = 0;
    for (auto* q : p.getParameters())
    {
        names.add (q->getName (64)); sorted = sorted && q->getVersionHint() > last; last = q->getVersionHint();
    }
    const auto page = [&] (int n) { return names.joinIntoString (", ", n * 8, 8); };
    check ("few enough parameters for Live to show them", names.size() <= lunar::kHostLimit, juce::String (names.size()));
    check ("the first page is for playing", page (0) == "RUN, LIGHT, DEPTH, ORBIT, KEY LEVEL, DRIVE MIX, SPACE MIX, VOLUME", page (0));
    check ("the second is for effects", page (1) == "LEFT CUTOFF, LEFT RESO, RIGHT CUTOFF, RIGHT RESO, DRIVE, SPACE DECAY, SHIMMER, SPACE TONE", page (1));
    check ("then a page for each drone", page (2) == "A ON, A LEVEL, A TONE, A PITCH, A TENSION, A WIDTH, A TO LEVEL, A SPEED", page (2));
    check ("machines have their own controls", page (6) == "E ON, E LEVEL, E TONE, E PITCH, E CLOCK, E BEND, E CHOP, E RANDOM", page (6));
    check ("Audio Units keep the same order", sorted);

    //--- State: every value comes back, whether the host sees it or not
    p.setRateAndBufferSizeDetails (48000, 256); p.prepareToPlay (48000, 256);
    juce::Random random (1);
    for (const auto& s : lunar::specs()) p.setValue (s.index, s.min + (s.max - s.min) * random.nextFloat());
    juce::MemoryBlock saved; p.getStateInformation (saved);
    Processor q; q.setStateInformation (saved.getData(), (int) saved.getSize());
    juce::StringArray lost;
    for (const auto& s : lunar::specs())
        if (std::abs (p.getValue (s.index) - q.getValue (s.index)) > 1e-4f * (s.max - s.min)) lost.add (s.id);
    check ("every value comes back with the set", lost.isEmpty(), lost.joinIntoString (", "));
    const auto xml = juce::AudioProcessor::getXmlFromBinary (saved.getData(), (int) saved.getSize());
    check ("all of them are written in the format of 0.3", xml != nullptr && xml->getNumChildElements() == (int) lunar::specs().size() + 1);

    //--- Presets reach the values the host does not see
    p.load (1); juce::StringArray wrong;
    for (const auto& s : lunar::specs())
        if (std::abs (p.getValue (s.index) - lunar::presets()[1].values[(size_t) s.index]) > 1e-4f * (s.max - s.min)) wrong.add (s.id);
    check ("a preset sets every value", wrong.isEmpty(), wrong.joinIntoString (", "));

    //--- The recordings are inside the plugin
    Processor v; v.load (0); v.setRateAndBufferSizeDetails (48000, 256); v.prepareToPlay (48000, 256);
    const auto E = [] (int k) { return lunar::kDroneBase + 4 * lunar::kDroneParams + k; };
    for (int i = 0; i < lunar::kDrones; ++i) v.setValue (lunar::kDroneBase + i * lunar::kDroneParams + lunar::ON, i == 4 ? 1.f : 0.f);
    v.setValue (E (lunar::MODE), (float) lunar::Voice); v.setValue (E (lunar::ATTACK), .02f); v.setValue (E (lunar::LIGHT_LEVEL), 0); v.run (true);
    for (int i = 0; i < 400; ++i) block (v);
    const auto heard = v.getDisplay(); check ("a machine plays its recordings", heard[0] > .01f, juce::String (heard[0]));

    //--- Notes held by MIDI
    p.setValue (lunar::HOLD_NOTES, 1);
    block (p, note (63, true)); block (p, note (63, false));
    check ("HOLD NOTES keeps a note", p.getMidiPlates() == 1u << 3);
    p.release(); block (p);
    check ("RELEASE ALL lets it go", p.getMidiPlates() == 0);
    p.run (true); block (p, note (63, true)); block (p, note (63, false));
    check ("a note is held again while the drones run", p.getMidiPlates() == 1u << 3);
    p.run (false); block (p);
    check ("STOP lets it go", p.getMidiPlates() == 0);
    p.setValue (lunar::HOLD_NOTES, 0); block (p, note (60, true));
    check ("notes still play after STOP", p.getMidiPlates() == 1u);
    block (p, note (60, false));
    check ("and end with the key", p.getMidiPlates() == 0);

    std::cout << (failures == 0 ? juce::String ("all passed") : juce::String (failures) + " failed") << std::endl;
    return failures;
}
