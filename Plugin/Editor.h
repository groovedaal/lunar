// A plain, temporary panel: every parameter as a knob, switch or menu, grouped as in the browser.
#pragma once
#include "Processor.h"
#include <juce_audio_utils/juce_audio_utils.h>
#include <vector>

class Editor final : public juce::AudioProcessorEditor, private juce::Timer
{
public:
    explicit Editor (Processor&);
    ~Editor() override;
    void paint (juce::Graphics&) override;
    void resized() override;

private:
    struct Look : juce::LookAndFeel_V4 { Look(); };
    struct Cell;
    struct About;
    struct Section { std::unique_ptr<juce::Label> title; std::vector<Cell*> cells; };

    Processor& proc;
    Look look;
    juce::Label name;
    juce::ComboBox presetBox;
    juce::TextButton prev { "<" }, next { ">" }, run { "RUN" }, info { "i" };
    std::unique_ptr<juce::AudioProcessorValueTreeState::ButtonAttachment> runLink;
    juce::Viewport view;
    juce::Component content;
    juce::OwnedArray<Cell> cells;
    std::vector<Section> sections;
    std::unique_ptr<About> about;

    void section (const juce::String& title, const std::vector<int>& indices);
    Cell& add (Section&, std::unique_ptr<Cell>);
    void step (int by);
    int place (int width);
    void timerCallback() override;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (Editor)
};
