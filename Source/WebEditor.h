// The Lunar panel for the plugin: the page in Web/, shown inside the plugin window.
// It knows nothing about the processor. Implement PanelHost next to your processor and return a WebEditor from createEditor().
#pragma once
#include <juce_audio_processors/juce_audio_processors.h>
#include <juce_gui_extra/juce_gui_extra.h>
#include <array>
#include <cstdint>
#include <vector>

namespace lunar {

constexpr int kPanelParams = 218, kPanelPlates = 12, kPanelDrones = 6;   // the same sizes as Engine.h

// What the panel remembers while its window is closed. The processor owns it and saves `preset` with its state.
struct PanelState
{
    int preset = 0;
    uint32_t latched = 0;   // plates held by Hold notes, one bit each
    float bend = 0;
};

// Everything here is called on the message thread. Indices and values are those of Engine::target, in real units.
// Calls that reach the engine (turn, pad, key, bend, run, and a preset) must be handed to the audio thread.
class PanelHost
{
public:
    virtual ~PanelHost() = default;

    virtual float getValue (int index) const = 0;
    virtual void beginGesture (int index) = 0;
    virtual void setValue (int index, float value) = 0;
    virtual void endGesture (int index) = 0;

    // Sets every value. With `place`, call Engine::place() after the values arrive, or Engine::snap() if nothing sounds yet.
    virtual void loadValues (const std::vector<float>& values, bool place) = 0;

    virtual void turn (int drone, float angle) = 0;
    virtual void pad (int drone, bool down) = 0;
    virtual void key (int plate, bool down, float press) = 0;
    virtual void bend (float amount) = 0;
    virtual void run (bool on) = 0;
    virtual bool isRunning() const = 0;

    // RELEASE ALL and STOP: also let go of the notes held by MIDI
    virtual void release() {}

    // Plates held by MIDI, one bit each, so that the panel can light them
    virtual uint32_t getMidiPlates() const { return 0; }

    // Two peaks, then the angle, light and level of the six drones: the same 20 numbers as display() in Web/engine.cpp
    virtual std::array<float, 20> getDisplay() = 0;

    PanelState panel;
};

class WebEditor : public juce::AudioProcessorEditor, private juce::Timer
{
public:
    WebEditor (juce::AudioProcessor&, PanelHost&);
    ~WebEditor() override;
    void resized() override;
    void paint (juce::Graphics&) override;

private:
    void receive (const juce::var&);
    void timerCallback() override;
    void endGestures();

    PanelHost& host;
    std::array<float, kPanelParams> seen {};           // what the page last knew
    std::array<bool, kPanelParams> dragging {};
    uint32_t keysDown = 0, padsDown = 0, seenMidi = 0;
    int seenPreset = 0;
    bool seenRunning = false, ready = false;
    juce::WebBrowserComponent browser;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (WebEditor)
};

} // namespace lunar
