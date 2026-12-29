#include "WebEditor.h"
#include <LunarPanelData.h>
#include <cmath>

namespace lunar {
namespace {

constexpr int kWidth = 1210, kHeight = 834;

std::optional<juce::WebBrowserComponent::Resource> serve (const juce::String& path)
{
    const auto name = path == "/" ? juce::String ("index.html") : path.fromLastOccurrenceOf ("/", false, false);
    const auto mime = name.endsWith (".html") ? "text/html" : name.endsWith (".css") ? "text/css" : "text/javascript";

    // The browser version's own engine. The plugin has its own, so the page gets an empty script.
    if (name == "engine.js" || name == "core.js")
        return juce::WebBrowserComponent::Resource { { std::byte { '\n' } }, mime };

    for (int i = 0; i < LunarPanelData::namedResourceListSize; ++i)
        if (name == LunarPanelData::originalFilenames[i])
        {
            int size = 0;
            const auto* data = reinterpret_cast<const std::byte*> (LunarPanelData::getNamedResource (LunarPanelData::namedResourceList[i], size));
            return juce::WebBrowserComponent::Resource { std::vector<std::byte> (data, data + size), mime };
        }
    return std::nullopt;
}

juce::WebBrowserComponent::Options options (std::function<void (const juce::var&)> receive)
{
    return juce::WebBrowserComponent::Options()
        .withNativeIntegrationEnabled()
        .withKeepPageLoadedWhenBrowserIsHidden()
        .withResourceProvider ([] (const auto& path) { return serve (path); })
        .withEventListener ("lunar", [receive = std::move (receive)] (const juce::var& message) { receive (message); });
}

juce::var numbers (const float* values, size_t count)
{
    juce::Array<juce::var> list;
    list.ensureStorageAllocated ((int) count);
    for (size_t i = 0; i < count; ++i) list.add (std::isfinite (values[i]) ? (double) values[i] : 0.0);
    return list;
}

bool inRange (int index, int size) { return index >= 0 && index < size; }

} // namespace

WebEditor::WebEditor (juce::AudioProcessor& owner, PanelHost& h)
    : AudioProcessorEditor (owner), host (h), browser (options ([this] (const juce::var& m) { receive (m); }))
{
    addAndMakeVisible (browser);
    browser.goToURL (juce::WebBrowserComponent::getResourceProviderRoot());
    setResizable (true, true);
    setSize (kWidth, kHeight);
    if (auto* limits = getConstrainer())   // the page scales itself to the window
    {
        limits->setFixedAspectRatio ((double) kWidth / kHeight);
        limits->setSizeLimits (kWidth * 3 / 5, kHeight * 3 / 5, kWidth * 2, kHeight * 2);
    }
    startTimerHz (30);
}

WebEditor::~WebEditor()
{
    stopTimer();
    endGestures();
    // Fingers leave with the window; held plates keep sounding
    for (int i = 0; i < kPanelPlates; ++i) if ((keysDown & ~host.panel.latched) >> i & 1) host.key (i, false, 0);
    for (int i = 0; i < kPanelDrones; ++i) if (padsDown >> i & 1) host.pad (i, false);
}

void WebEditor::paint (juce::Graphics& g) { g.fillAll (juce::Colour (0xffd3d9e0)); }   // seen for a moment while the page loads
void WebEditor::resized() { browser.setBounds (getLocalBounds()); }

void WebEditor::endGestures()
{
    for (int i = 0; i < kPanelParams; ++i)
        if (std::exchange (dragging[(size_t) i], false)) host.endGesture (i);
}

void WebEditor::receive (const juce::var& m)
{
    const auto type = m["t"].toString();
    const int i = m["i"];
    const auto v = (float) (double) m["v"];
    const bool on = m["on"];

    if (type == "hello")
    {
        // A page that starts, or starts again, has nothing under a finger
        endGestures();
        for (size_t k = 0; k < seen.size(); ++k) seen[k] = host.getValue ((int) k);
        seenPreset = host.panel.preset;
        seenRunning = host.isRunning();
        keysDown = host.panel.latched;
        auto* reply = new juce::DynamicObject();
        reply->setProperty ("hello", true);
        reply->setProperty ("values", numbers (seen.data(), seen.size()));
        reply->setProperty ("preset", seenPreset);
        reply->setProperty ("running", seenRunning);
        reply->setProperty ("latched", (int) host.panel.latched);
        reply->setProperty ("bend", host.panel.bend);
        reply->setProperty ("midi", (int) (seenMidi = host.getMidiPlates()));
        browser.emitEventIfBrowserIsVisible ("lunar", juce::var (reply));
        ready = true;
    }
    else if (type == "begin" && inRange (i, kPanelParams)) { if (! std::exchange (dragging[(size_t) i], true)) host.beginGesture (i); }
    else if (type == "end" && inRange (i, kPanelParams))   { if (std::exchange (dragging[(size_t) i], false)) host.endGesture (i); }
    else if (type == "param" && inRange (i, kPanelParams))
    {
        const bool single = ! dragging[(size_t) i];
        if (single) host.beginGesture (i);
        host.setValue (i, v);
        if (single) host.endGesture (i);
        seen[(size_t) i] = host.getValue (i);
    }
    else if (type == "preset")
    {
        const auto* list = m["values"].getArray();
        if (list == nullptr || list->size() != kPanelParams) return;
        std::vector<float> values;
        for (const auto& x : *list) values.push_back ((float) (double) x);
        host.panel.preset = seenPreset = m["preset"];
        host.loadValues (values, m["place"]);
        for (size_t k = 0; k < seen.size(); ++k) seen[k] = host.getValue ((int) k);
    }
    else if (type == "turn" && inRange (i, kPanelDrones)) host.turn (i, v);
    else if (type == "pad" && inRange (i, kPanelDrones))  { padsDown = on ? padsDown | 1u << i : padsDown & ~(1u << i); host.pad (i, on); }
    else if (type == "key" && inRange (i, kPanelPlates))  { keysDown = on ? keysDown | 1u << i : keysDown & ~(1u << i); host.key (i, on, m.hasProperty ("v") ? v : 0.7f); }
    else if (type == "latched") host.panel.latched = (uint32_t) (int) m["mask"];
    else if (type == "release") host.release();
    else if (type == "bend")    { host.panel.bend = v; host.bend (v); }
    else if (type == "profile") juce::URL ("https://github.com/groovedaal").launchInDefaultBrowser();   // a link would replace the panel
    else if (type == "run")     { host.run (on); seenRunning = on; }
}

// Sends the page only what changed: automation, a recalled project, and the moving drones
void WebEditor::timerCallback()
{
    if (! ready) return;
    auto* out = new juce::DynamicObject();
    const juce::var message (out);

    juce::Array<juce::var> set;
    for (size_t k = 0; k < seen.size(); ++k)
        if (const float now = host.getValue ((int) k); ! dragging[k] && ! juce::exactlyEqual (now, seen[k]))
        {
            seen[k] = now;
            set.add ((int) k);
            set.add ((double) now);
        }
    if (! set.isEmpty()) out->setProperty ("set", set);
    if (host.panel.preset != seenPreset) out->setProperty ("preset", seenPreset = host.panel.preset);
    if (host.isRunning() != seenRunning) out->setProperty ("running", seenRunning = ! seenRunning);
    if (const auto plates = host.getMidiPlates(); plates != seenMidi) out->setProperty ("midi", (int) (seenMidi = plates));
    const auto display = host.getDisplay();
    out->setProperty ("display", numbers (display.data(), display.size()));
    browser.emitEventIfBrowserIsVisible ("lunar", message);
}

} // namespace lunar
