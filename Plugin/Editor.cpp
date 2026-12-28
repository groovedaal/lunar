#include "Editor.h"

using namespace juce;

namespace {
const Colour kBack (0xff0b161c), kPanel (0xff111f26), kLine (0xff24353d), kText (0xffe8f0f2), kDim (0xff7d8f96), kAccent (0xff35d0f7);
constexpr int kCellW = 84, kCellH = 96, kTitleH = 26, kGap = 28, kHeadH = 52, kMargin = 16;

const lunar::Spec& spec (int index)
{
    for (const auto& s : lunar::specs()) if (s.index == index) return s;
    jassertfalse; return lunar::specs().front();
}
} // namespace

Editor::Look::Look()
{
    setDefaultSansSerifTypefaceName (Font::getDefaultMonospacedFontName());
    setColour (ResizableWindow::backgroundColourId, kBack);
    setColour (Slider::rotarySliderFillColourId, kAccent);
    setColour (Slider::rotarySliderOutlineColourId, kLine);
    setColour (Slider::thumbColourId, kText);
    setColour (Slider::textBoxTextColourId, kText);
    setColour (Slider::textBoxOutlineColourId, Colours::transparentBlack);
    setColour (Slider::textBoxBackgroundColourId, Colours::transparentBlack);
    setColour (Slider::textBoxHighlightColourId, kAccent.withAlpha (.4f));
    setColour (Label::textColourId, kDim);
    setColour (TextEditor::textColourId, kText);
    setColour (TextEditor::backgroundColourId, kPanel);
    setColour (TextEditor::highlightColourId, kAccent.withAlpha (.4f));
    setColour (TextButton::buttonColourId, kPanel);
    setColour (TextButton::buttonOnColourId, kAccent);
    setColour (TextButton::textColourOffId, kText);
    setColour (TextButton::textColourOnId, kBack);
    setColour (ComboBox::backgroundColourId, kPanel);
    setColour (ComboBox::textColourId, kText);
    setColour (ComboBox::outlineColourId, kLine);
    setColour (ComboBox::arrowColourId, kDim);
    setColour (PopupMenu::backgroundColourId, kPanel);
    setColour (PopupMenu::textColourId, kText);
    setColour (PopupMenu::highlightedBackgroundColourId, kAccent);
    setColour (PopupMenu::highlightedTextColourId, kBack);
    setColour (ScrollBar::thumbColourId, kLine);
}

//--- One control: a knob, a switch, a menu, or a drone pad
struct Editor::Cell : Component
{
    using Tree = AudioProcessorValueTreeState;
    int span = 1;
    Label label;
    Slider knob;
    TextButton button;
    ComboBox box;
    std::unique_ptr<Tree::SliderAttachment> knobLink;
    std::unique_ptr<Tree::ButtonAttachment> buttonLink;
    std::unique_ptr<Tree::ComboBoxAttachment> boxLink;

    Cell (Tree& tree, const lunar::Spec& s)
    {
        label.setText (s.label, dontSendNotification);
        label.setJustificationType (Justification::centred);
        label.setFont (FontOptions (11.f));
        if (s.unit == lunar::Unit::Switch)
        {
            button.setButtonText (s.label);
            button.setClickingTogglesState (true);
            addAndMakeVisible (button);
            buttonLink = std::make_unique<Tree::ButtonAttachment> (tree, s.id, button);
        }
        else if (s.unit == lunar::Unit::Choice)
        {
            span = 2;
            for (size_t i = 0; i < s.choices.size(); ++i) box.addItem (s.choices[i], (int) i + 1);
            addAndMakeVisible (label);
            addAndMakeVisible (box);
            boxLink = std::make_unique<Tree::ComboBoxAttachment> (tree, s.id, box);
        }
        else
        {
            knob.setSliderStyle (Slider::RotaryHorizontalVerticalDrag);
            knob.setTextBoxStyle (Slider::TextBoxBelow, false, kCellW - 4, 16);
            addAndMakeVisible (label);
            addAndMakeVisible (knob);
            knobLink = std::make_unique<Tree::SliderAttachment> (tree, s.id, knob);
            if (auto* p = tree.getParameter (s.id)) knob.setDoubleClickReturnValue (true, p->convertFrom0to1 (p->getDefaultValue()));
        }
    }

    // Held down, the drone sounds even when HOLD DRONES is off or RUN is off
    Cell (std::atomic<bool>& pad)
    {
        button.setButtonText ("PAD");
        button.onStateChange = [this, &pad] { pad = button.isDown(); };
        addAndMakeVisible (button);
    }

    void resized() override
    {
        auto r = getLocalBounds().reduced (3);
        if (box.isVisible()) { label.setBounds (r.removeFromTop (16)); box.setBounds (r.removeFromTop (26)); }
        else if (knob.isVisible()) { label.setBounds (r.removeFromTop (16)); knob.setBounds (r); }
        else button.setBounds (r.withSizeKeepingCentre (r.getWidth(), 30).withY (r.getY() + 18));
    }
};

//--- The signature and the version, out of the way
struct Editor::About : Component
{
    About() { setInterceptsMouseClicks (true, false); }
    void paint (Graphics& g) override
    {
        g.fillAll (kBack.withAlpha (.94f));
        auto r = getLocalBounds().withSizeKeepingCentre (360, 170);
        g.setColour (kLine); g.drawRect (r);
        r.reduce (24, 20);
        g.setColour (kText); g.setFont (FontOptions (24.f)); g.drawText ("LUNAR", r.removeFromTop (34), Justification::centredLeft);
        g.setColour (kDim); g.setFont (FontOptions (13.f));
        g.drawText ("A drone instrument.", r.removeFromTop (22), Justification::centredLeft);
        g.drawText ("Groovedaal", r.removeFromTop (22), Justification::centredLeft);
        g.drawText (String ("Version ") + JucePlugin_VersionString, r.removeFromTop (22), Justification::centredLeft);
        g.setColour (kLine); g.drawText ("Click to close", r.removeFromBottom (18), Justification::centredLeft);
    }
    void mouseDown (const MouseEvent&) override { setVisible (false); }
};

Editor::Editor (Processor& p) : AudioProcessorEditor (p), proc (p)
{
    setLookAndFeel (&look);
    name.setText ("LUNAR", dontSendNotification);
    name.setFont (FontOptions (22.f));
    name.setColour (Label::textColourId, kText);
    addAndMakeVisible (name);

    for (int i = 0; i < proc.getNumPrograms(); ++i) presetBox.addItem (proc.getProgramName (i), i + 1);
    presetBox.setSelectedItemIndex (proc.getCurrentProgram(), dontSendNotification);
    presetBox.onChange = [this] { proc.load (presetBox.getSelectedItemIndex()); };
    prev.onClick = [this] { step (-1); };
    next.onClick = [this] { step (1); };
    run.setClickingTogglesState (true);
    runLink = std::make_unique<AudioProcessorValueTreeState::ButtonAttachment> (proc.state, "run", run);
    info.onClick = [this] { about->setVisible (true); about->toFront (false); };
    for (auto* c : std::initializer_list<Component*> { &presetBox, &prev, &next, &run, &info }) addAndMakeVisible (c);

    using namespace lunar;
    section ("WHOLE SYSTEM", { GAIN, ROOT, PERIOD, DEPTH, LIGHT, DRIFT });
    section ("SPACE", { SPACE, DECAY, SHIMMER, SPACE_TONE });
    section ("LEFT FILTER", { MODE_L, CUT_L, RES_L });
    section ("RIGHT FILTER", { MODE_R, CUT_R, RES_R });
    section ("FILTER MOVEMENT", { SWEEP, SWEEP_TIME });
    section ("DISTORTION", { DRIVE, DRIVE_MIX });
    for (int i = 0; i < kDrones; ++i)
    {
        const int b = kDroneBase + i * kDroneParams;
        std::vector<int> v { ON, LEVEL, NOTE, TONE, PAN };
        if (i < kSwarms) { v.insert (v.end(), { TENSION, SPREAD }); for (int o = 0; o < kOscs; ++o) v.push_back (TUNE + o); for (int o = 0; o < kOscs; ++o) v.push_back (PLAY + o); }
        else v.insert (v.end(), { RATE, FM, FM_SLEW, STEPS, AM, NOISE });
        v.insert (v.end(), { LIGHT_LEVEL, LIGHT_PITCH, LIGHT_TONE, ATTACK, RELEASE, SPEED, PHASE });
        for (auto& k : v) k += b;
        section (String::charToString ((juce_wchar) ('A' + i)) + (i < kSwarms ? " SWARM" : " MACHINE"), v);
        add (sections.back(), std::make_unique<Cell> (proc.pads[i]));
    }
    section ("KEYBOARD", { KEY_MODE, HOLD_DRONES, HOLD_NOTES, KEY_OCTAVE, KEY_LEVEL, KEY_SHAPE, KEY_SUB, KEY_TONE, KEY_ATTACK, KEY_RELEASE,
                           KEY_TOUCH, VIB_DEPTH, VIB_RATE, KEY_GLIDE, BEND_RANGE, BEND_NOTES, BEND_DRONES });
    std::vector<int> plates; for (int i = 0; i < kPlates; ++i) plates.push_back (PITCH + i); for (int i = 0; i < kPlates; ++i) plates.push_back (ENABLE + i);
    section ("PLATES", plates);

    view.setViewedComponent (&content, false);
    view.setScrollBarsShown (true, false);
    addAndMakeVisible (view);
    about = std::make_unique<About>();
    addChildComponent (*about);

    setResizable (true, true);
    setResizeLimits (560, 420, 2000, 1600);
    setSize (1040, 760);
    startTimerHz (10);
}

Editor::~Editor() { setLookAndFeel (nullptr); }

void Editor::section (const String& title, const std::vector<int>& indices)
{
    Section s;
    s.title = std::make_unique<Label> (String(), title);
    s.title->setFont (FontOptions (13.f));
    s.title->setColour (Label::textColourId, kText);
    content.addAndMakeVisible (*s.title);
    sections.push_back (std::move (s));
    for (int i : indices) add (sections.back(), std::make_unique<Cell> (proc.state, spec (i)));
}

Editor::Cell& Editor::add (Section& s, std::unique_ptr<Cell> cell)
{
    auto* c = cells.add (std::move (cell));
    content.addAndMakeVisible (c);
    s.cells.push_back (c);
    return *c;
}

void Editor::step (int by)
{
    const int n = proc.getNumPrograms();
    proc.load ((proc.getCurrentProgram() + by + n) % n);
}

// Sections flow left to right and wrap; returns the height they need
int Editor::place (int width)
{
    const int cols = jmax (2, width / kCellW);
    int x = 0, y = 0, rowH = 0;
    for (auto& s : sections)
    {
        int units = 0; for (auto* c : s.cells) units += c->span;
        const int w = jmin (units, cols) * kCellW;
        if (x > 0 && x + w > width) { x = 0; y += rowH + kGap; rowH = 0; }
        s.title->setBounds (x, y, w, kTitleH);
        int cx = 0, cy = kTitleH;
        for (auto* c : s.cells)
        {
            if (cx + c->span * kCellW > w) { cx = 0; cy += kCellH; }
            c->setBounds (x + cx, y + cy, c->span * kCellW, kCellH);
            cx += c->span * kCellW;
        }
        rowH = jmax (rowH, cy + kCellH);
        x += w + kGap;
    }
    return y + rowH;
}

void Editor::paint (Graphics& g)
{
    g.fillAll (kBack);
    g.setColour (kLine);
    g.drawHorizontalLine (kHeadH, 0, (float) getWidth());
}

void Editor::resized()
{
    auto r = getLocalBounds();
    auto head = r.removeFromTop (kHeadH).reduced (kMargin, 11);
    name.setBounds (head.removeFromLeft (110));
    info.setBounds (head.removeFromRight (30));
    head.removeFromRight (8);
    run.setBounds (head.removeFromRight (80));
    head.removeFromRight (24);
    prev.setBounds (head.removeFromLeft (30));
    head.removeFromLeft (4);
    presetBox.setBounds (head.removeFromLeft (jmin (260, head.getWidth() - 40)));
    head.removeFromLeft (4);
    next.setBounds (head.removeFromLeft (30));

    view.setBounds (r.reduced (kMargin, 0).withTrimmedTop (kMargin));
    const int w = view.getWidth() - view.getScrollBarThickness();
    content.setSize (w, place (w) + kMargin);
    about->setBounds (getLocalBounds());
}

void Editor::timerCallback()
{
    if (presetBox.getSelectedItemIndex() != proc.getCurrentProgram())
        presetBox.setSelectedItemIndex (proc.getCurrentProgram(), dontSendNotification);
}
