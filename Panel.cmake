# Adds the Lunar panel to a JUCE plugin target:
#   include(Panel.cmake)
#   lunar_add_panel(<target>)
# The target must be created with NEEDS_WEB_BROWSER TRUE, and must not define JUCE_WEB_BROWSER=0.
set(LUNAR_PANEL_DIR ${CMAKE_CURRENT_LIST_DIR})
function(lunar_add_panel target)
    set(web ${LUNAR_PANEL_DIR}/Web)
    if(NOT TARGET LunarPanelData)   # the plugin and its tests share it
    juce_add_binary_data(LunarPanelData HEADER_NAME LunarPanelData.h NAMESPACE LunarPanelData SOURCES
        ${web}/index.html ${web}/layout.css ${web}/app.js ${web}/presets.js ${web}/help.js
        ${web}/design/fonts.css ${web}/design/tokens.css ${web}/design/material.css ${web}/design/material.js)
    set_target_properties(LunarPanelData PROPERTIES POSITION_INDEPENDENT_CODE ON)
    endif()
    target_sources(${target} PRIVATE ${LUNAR_PANEL_DIR}/Source/WebEditor.cpp)
    target_include_directories(${target} PRIVATE ${LUNAR_PANEL_DIR}/Source)
    target_compile_definitions(${target} PUBLIC JUCE_WEB_BROWSER=1)
    target_link_libraries(${target} PRIVATE LunarPanelData juce::juce_gui_extra)
endfunction()
