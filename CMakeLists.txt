# Lunar as VST3, AU and standalone app. JUCE is downloaded on the first configure.
cmake_minimum_required(VERSION 3.22)
set(CMAKE_OSX_DEPLOYMENT_TARGET "13.0" CACHE STRING "Oldest macOS supported")
project(Lunar VERSION 0.5.0 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

include(FetchContent)
FetchContent_Declare(juce
    GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
    GIT_TAG 9.0.7
    GIT_SHALLOW TRUE)
FetchContent_MakeAvailable(juce)

# Checks on the plugin without a host: Tests/plugin.sh
option(LUNAR_TESTS "Build the tests" OFF)

# The tests never build the app, and its empty bundle would show up as a second, broken Lunar in macOS.
if(NOT LUNAR_TESTS)
    set(LUNAR_APP Standalone)
endif()

juce_add_plugin(Lunar
    PRODUCT_NAME "Lunar"
    COMPANY_NAME "Groovedaal"
    BUNDLE_ID com.groovedaal.lunar
    ICON_BIG ${CMAKE_CURRENT_SOURCE_DIR}/Assets/icon.png      # drawn from icon.svg
    PLUGIN_MANUFACTURER_CODE Grvd
    PLUGIN_CODE Lunr
    FORMATS VST3 AU ${LUNAR_APP}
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
    Plugin/Params.cpp)

target_include_directories(Lunar PRIVATE Source Plugin)

# The recordings of machines E and F
juce_add_binary_data(LunarRecordings HEADER_NAME LunarRecordings.h NAMESPACE LunarRecordings SOURCES Source/recordings.wav)
set_target_properties(LunarRecordings PROPERTIES POSITION_INDEPENDENT_CODE ON)
target_link_libraries(Lunar PRIVATE LunarRecordings)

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

if(LUNAR_TESTS)
    juce_add_console_app(LunarTests PRODUCT_NAME LunarTests NEEDS_WEB_BROWSER TRUE)
    target_sources(LunarTests PRIVATE Tests/plugin.cpp Plugin/Processor.cpp Plugin/Params.cpp)
    target_include_directories(LunarTests PRIVATE Source Plugin)
    lunar_add_panel(LunarTests)
    target_compile_definitions(LunarTests PRIVATE JUCE_USE_CURL=0 JucePlugin_Name="Lunar" JucePlugin_VersionString="${PROJECT_VERSION}")
    target_link_libraries(LunarTests PRIVATE juce::juce_audio_utils juce::juce_recommended_config_flags LunarRecordings)
endif()
