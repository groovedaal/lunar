# Lunar as VST3, AU and standalone app. JUCE is downloaded on the first configure.
cmake_minimum_required(VERSION 3.22)
set(CMAKE_OSX_DEPLOYMENT_TARGET "13.0" CACHE STRING "Oldest macOS supported")
project(Lunar VERSION 0.3.1 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

include(FetchContent)
FetchContent_Declare(juce
    GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
    GIT_TAG 9.0.7
    GIT_SHALLOW TRUE)
FetchContent_MakeAvailable(juce)

juce_add_plugin(Lunar
    PRODUCT_NAME "Lunar"
    COMPANY_NAME "Groovedaal"
    BUNDLE_ID com.groovedaal.lunar
    PLUGIN_MANUFACTURER_CODE Grvd
    PLUGIN_CODE Lunr
    FORMATS VST3 AU Standalone
    IS_SYNTH TRUE
    NEEDS_MIDI_INPUT TRUE
    NEEDS_MIDI_OUTPUT FALSE
    IS_MIDI_EFFECT FALSE
    EDITOR_WANTS_KEYBOARD_FOCUS FALSE
    COPY_PLUGIN_AFTER_BUILD TRUE
    VST3_CATEGORIES Instrument Synth
    AU_MAIN_TYPE kAudioUnitType_MusicDevice
    NEEDS_WEB_BROWSER TRUE
    NEEDS_CURL FALSE)

target_sources(Lunar PRIVATE
    Plugin/Processor.cpp
    Plugin/Editor.cpp
    Plugin/Params.cpp)

target_include_directories(Lunar PRIVATE Source Plugin)

# The interface: the page in Web/, inside the plugin window
include(Panel.cmake)
lunar_add_panel(Lunar)

target_compile_definitions(Lunar PUBLIC
    JUCE_USE_CURL=0
    JUCE_VST3_CAN_REPLACE_VST2=0)

target_link_libraries(Lunar
    PRIVATE
        juce::juce_audio_utils
    PUBLIC
        juce::juce_recommended_config_flags
        juce::juce_recommended_lto_flags
        juce::juce_recommended_warning_flags)
