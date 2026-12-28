One frame for every instrument, printed in halftone dots on black, with other materials to explore. TONEWORK, WARPSYNTH and LUNAR share layout, type, controls and behaviour. What changes is the display, the playing surface, the mark and one signal colour.

## Principles

1. **Less, but physical.** Few elements, and each one has a body: a cap stands up, a slot sinks, the chassis has a texture. No large area is left as one flat fill. Outline and Soyuz are drawings instead: there, line does what depth does.
2. **One signal.** Each instrument has a single accent. It means selected, on, or moved from rest. The instrument's name and mark wear it too, and nothing else.
3. **Cold, and one second ink.** Greys lean to blue; signals are cobalt, sea green and cyan. The second ink is a warm orange, `hover`, and means only one thing: your hand is on this. Never for warnings: use a word or a shape.
4. **Shape before colour.** On is a larger dot, locked is a square, playing is a dark cap. Every state can be read in black and white.

## Writing

- The interface is in English.
- In capitals: the instrument's name, categories, sections, and the labels of controls, buttons and tabs. `RESONANCE`, `RELEASE ALL`, `SLOW MOVEMENT`.
- In normal case: values, preset names, options in a list, help. `12.4 kHz`, `Mare Tranquillitatis`, `Harmonic series`.
- Values keep a space before the unit, and a plus sign when zero is the centre: `+7.02`, `-5 st`.
- "Groovedaal" is never on the main screen. It is in the panel opened by the small i at the end of the header, with the version.

## Directions

The material is a theme. **`halftone` is the chosen one: build every instrument in it.** The others stay here as explorations. Set `data-theme`; parts and layout stay the same.

- **`panel`**: painted metal, moulded caps, engraved lines. After Dieter Rams and Teenage Engineering.
- **`replica`**: a photograph of hardware. Worn black enamel, white silkscreen frames, fluted knobs, ivory caps, ribbed ends. After the Polivoks and Atomika. Its knobs, caps and black keys are path-traced pictures.
- **`outline`**: the panel as its own technical drawing, white line on black, with an oscilloscope for a display. After Moog's line art and Animoog.
- **`powder`**: powder-coated steel, turned metal tops, section names as tabs, plates with metal contacts. After SOMA.
- **`halftone`**: Soyuz, printed on a cheap press. Knobs, waves, envelopes and the orbit map are made of dots on one screen.
- **`soyuz`**: a single colour, the instrument's own, for every line and letter; the display is a filled plane. After the Soyuz console and Soviet print.

## Colour

- Fill the body with `chassis`, groups with `surface`, `surface-2`, `surface-3`, and anything you press with `key`.
- The display is always dark, except in `soyuz` and `halftone`, where it is filled with the instrument's colour: `screen`, with `screen-raised` for its tiles.
- Set `data-instrument` on the root. It points `--signal` to `tonework`, `warpsynth` or `lunar`, and `--lit` to the brighter version used inside the display.
- `ink` for all text on the body, values included, and `on-key` for text on a cap: Regular draws a hairline, and grey makes it disappear. `ink-muted` is for secondary notes set in bold. `line` for the border of a control; `rule` only divides.
- Focus is a solid 3px ring in `--signal`, 3px away from the control.

## Type

One family, **FifteenTwenty**, a pen plotter face: single strokes, round ends, no serifs. Size, weight and case make the difference.

- **Capitals** for what you find a control by: `name`, `title` and `label`. **Normal case** for what changes or what you read: `preset`, `value` and `body`.
- `name` is in capitals, weight 600, normal letter spacing and in `--signal`, the instrument's own colour. Once per screen.
- Take the whole style, not the family alone: `font: var(--text-label)`. The `font` shorthand leaves the letter spacing out: `preset` and others that have it need `letter-spacing` too.
- Weights: 600 (Demi) for the name, 700 (Bold) for titles and labels, 400 (Regular) for the rest. Light, Ultra Light and the obliques have no role: do not use them for emphasis.
- It has plain letters, figures and basic punctuation only: no accents, no ñ, no × or °. Write the interface in English, and `x` or `deg` where a sign is missing.
- Its letters are small for their size and float 0.2em above the baseline. The stylesheet moves them down 0.23em to centre them; in JUCE, centre by the drawn outline, not by the font's metrics.
- Nothing smaller than `value`. The dot matrix is for one title on the display, never for labels.
- It can be shipped with open source: by Stewart C. Russell, dual licensed CC0 and WTFPL. Martian Mono stays in the files as a spare and sets nothing.

## Layout

- The reference is 1210 by 834, the iPad Pro 11 in landscape. Larger hosts scale the whole interface; the proportions stay.
- From top to bottom: header, display, pages, controls, playing surface. LUNAR turns its display upright; the order stays.
- The module is 8px (`space-2`). Anything you press is at least `cap`, 44px, in both directions.
- Two or four controls to a row in a section, five in LUNAR's oscillators.

## Texture and depth

- `shadow-cap` for buttons, `shadow-knob` for knobs, `shadow-well` for the display and slots. Light comes from above.
- Every chassis has a texture; see Textures. Patterns with strong contrast stay in narrow strips with no text.
- Corners: `radius-1` in Panel, Replica and Powder, 7px in Outline, `radius-0` in Soyuz and Halftone.

## Icons and marks

Solid forms on a 16px grid: square, triangle, circle, bars. They are part of the bundle. No outlines, no emoji. The marks are a proposal: square, triangle, circle.

## Hover and press

Only colour changes. Nothing grows, moves, bounces or ripples.

- **Hover**: the edge of the control takes `hover`, the second colour; in Halftone, Soyuz and Outline its words do too. Inside the display it is `hover-lit`.
- **Press**: the control fills with it, and its words turn `on-hover`.
- On again, it returns to `signal`. The second colour never marks a state, only the hand.
- The change takes 90ms. Nothing depends on hover, because the iPad has none.

## Print

In `halftone` a shader prints tone as round dots on a 45 degree screen, 4.6px apart. Small dots are light tone; large ones melt together into solid ink.

- **Printed**: knobs, waveforms, the area under the envelope, the orbit map, the path a bend strip has moved, and a crescendo in the free space beside the page buttons. **Never printed**: text, lines, frames and icons.
- A control that is on bleeds a few dots over its edge.
- Dots stay where they are when the pointer passes. Only their ink changes, to `hover`. A knob in the hand prints solid.
- The bundle does it by itself on any `.gd` in this direction. For your own markup call `Groovedaal.Halftone(root)`, and `update()` when you change something. A picture of your own takes the class `gd-print` and a function `gdTone(x, y, width, height)` that returns the ink at a point, 0 to 1. JUCE draws the same dots with `Halftone.h`. It rests while nothing changes or plays.
- Without WebGL the drawn version, as in Soyuz, stays in its place.

## Motion

Things move only when sound does: the playhead, the orbits, the meter. With reduced motion, the orbits stay still.
