// The plugin around Engine.h: parameters, presets, state and MIDI.
#pragma once
#include "Engine.h"
#include "Params.h"
#include <juce_audio_processors/juce_audio_processors.h>
#include <array>
#include <atomic>
#include <memory>

class Processor final : public juce::AudioProcessor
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

    juce::AudioProcessorValueTreeState state;
    std::atomic<bool> pads[lunar::kDrones] {};   // held from the panel

private:
    enum Load { None, Glide, Jump };
    std::unique_ptr<lunar::Engine> engine;
    std::array<std::atomic<float>*, lunar::kNumParams> raw {};   // null for slots the engine leaves unused
    std::atomic<float>* runs = nullptr;
    std::atomic<int> program { 0 }, pending { Jump };
    float phase[lunar::kDrones] {}, press[lunar::kPlates] {};
    int held[lunar::kPlates] {};
    bool latched[lunar::kPlates] {}, down[lunar::kPlates] {};

    void read();
    void midi (const juce::MidiBuffer&);
    void releaseKeys();

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (Processor)
};
