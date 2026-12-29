// The plugin around Engine.h: parameters, presets, state, MIDI and the link to the panel.
#pragma once
#include "Engine.h"
#include "Params.h"
#include "WebEditor.h"
#include <juce_audio_processors/juce_audio_processors.h>
#include <array>
#include <atomic>
#include <memory>

class Processor final : public juce::AudioProcessor, public lunar::PanelHost
{
public:
    Processor();

    void prepareToPlay (double sampleRate, int blockSize) override;
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout&) const override;
    void processBlock (juce::AudioBuffer<float>&, juce::MidiBuffer&) override;
    using AudioProcessor::processBlock;

    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override { return true; }

    const juce::String getName() const override { return JucePlugin_Name; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return false; }
    bool isMidiEffect() const override { return false; }
    double getTailLengthSeconds() const override { return 0; }

    int getNumPrograms() override;
    int getCurrentProgram() override { return program.load(); }
    void setCurrentProgram (int index) override;
    const juce::String getProgramName (int index) override;
    void changeProgramName (int, const juce::String&) override {}
    void load (int preset);                          // always loads, even the current one

    void getStateInformation (juce::MemoryBlock&) override;
    void setStateInformation (const void* data, int size) override;

    //--- PanelHost, on the message thread. The audio thread picks the changes up at its next block
    float getValue (int index) const override;
    void beginGesture (int index) override;
    void setValue (int index, float value) override;
    void endGesture (int index) override;
    void loadValues (const std::vector<float>& values, bool place) override;
    void turn (int drone, float angle) override { turns[drone] = angle; }
    void pad (int drone, bool on) override { pads[drone] = on; }
    void key (int plate, bool on, float force) override { keys[plate] = on ? juce::jmax (.001f, force) : 0.f; }
    void bend (float amount) override { bends = amount; }
    void run (bool on) override;
    bool isRunning() const override { return runs->load() > .5f; }
    uint32_t getMidiPlates() const override { return midiPlates; }
    std::array<float, 20> getDisplay() override;

    juce::AudioProcessorValueTreeState state;
    std::atomic<bool> pads[lunar::kDrones] {};   // held from the panel

private:
    enum Load { None, Glide, Jump };
    std::unique_ptr<lunar::Engine> engine;
    std::array<std::atomic<float>*, lunar::kNumParams> raw {};   // null for slots the engine leaves unused
    std::array<juce::RangedAudioParameter*, lunar::kNumParams> params {};   // the same slots
    std::atomic<float>* runs = nullptr;
    std::atomic<int> program { 0 }, pending { Jump };
    std::atomic<float> turns[lunar::kDrones], keys[lunar::kPlates] {}, bends { 0 };   // from the panel: angle or -1, press or 0, bend
    std::array<std::atomic<float>, 20> display {};
    std::atomic<uint32_t> midiPlates { 0 };
    float phase[lunar::kDrones] {}, press[lunar::kPlates] {}, panelKeys[lunar::kPlates] {}, panelBend = 0;
    bool holding = false;
    int held[lunar::kPlates] {};
    bool latched[lunar::kPlates] {}, down[lunar::kPlates] {};

    void read();
    void midi (const juce::MidiBuffer&);
    void sync (int plate, bool retrigger);
    void readPanel();
    void show();

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (Processor)
};
