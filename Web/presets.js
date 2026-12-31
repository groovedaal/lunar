// Parameters: index, name, minimum, maximum, default, unit. A minimum above zero makes the knob logarithmic.
const DRONES = 6, SWARMS = 4, DRONE_BASE = 32, DRONE_STRIDE = 24, KEY_BASE = DRONE_BASE + DRONES * DRONE_STRIDE, PLATES = 12, PARAMS = KEY_BASE + 42;
const GLOBAL = {
  gain: [0, 'Volume', 0, 1, .7], root: [1, 'Root', 24, 60, 36, 'note'], period: [2, 'Orbit', 8, 900, 90, 's'], depth: [3, 'Depth', 0, 1, .8],
  light: [4, 'Light', 0, 1, 0, 'deg'], drift: [5, 'Drift', 0, 1, .4],
  cutL: [6, 'Cutoff', 0, 1, .6, 'hz'], resL: [7, 'Resonance', 0, 1, .2], modeL: [8, 'Left filter', 0, 1, 0, ['Low-pass', 'Band-pass']],
  cutR: [9, 'Cutoff', 0, 1, .6, 'hz'], resR: [10, 'Resonance', 0, 1, .2], modeR: [11, 'Right filter', 0, 1, 0, ['Low-pass', 'Band-pass']],
  sweep: [12, 'Wander', 0, 1, .3], sweepTime: [13, 'Every', 1, 180, 25, 's'], drive: [14, 'Drive', 0, 1, .2], driveMix: [15, 'Blend', 0, 1, .3],
  space: [16, 'Amount', 0, 1, .4], decay: [17, 'Decay', .5, 90, 12, 's'], shimmer: [18, 'Shimmer', 0, 1, 0], spaceTone: [19, 'Tone', 0, 1, .5]
};
// The ring of each drone on the map, from the centre outwards. No two share one
for (let i = 0; i < DRONES; i++) GLOBAL['orbit' + 'ABCDEF'[i]] = [20 + i, 'Orbit', 0, DRONES - 1, i, ['Orbit 1', 'Orbit 2', 'Orbit 3', 'Orbit 4', 'Orbit 5', 'Orbit 6']];
const COMMON = {
  on: [0, 'On', 0, 1, 0], level: [1, 'Level', 0, 1, .6], pan: [2, 'Pan', -1, 1, 0, 'pan'], note: [3, 'Pitch', -24, 48, 0, 'st'], tone: [4, 'Tone', 0, 1, .6],
  attack: [5, 'Fade in', .02, 90, 8, 's'], release: [6, 'Fade out', .02, 90, 10, 's'], speed: [7, 'Speed', -3, 3, 1, 'x'], phase: [8, 'Position', 0, 1, 0, 'deg'],
  lightLevel: [9, 'To level', 0, 1, .7], lightPitch: [10, 'To pitch', -12, 12, 0, 'st'], lightTone: [11, 'To tone', -1, 1, .3]
};
const SWARM = { ...COMMON, tune: [12, 'Tune', -24, 48, 0, 'st'], play: [17, 'Play', 0, 1, 1], tension: [22, 'Tension', 0, 1, 0], spread: [23, 'Width', 0, 1, .6] };
const MACHINE = { ...COMMON, rate: [12, 'Clock', .03, 400, 1, 'rate'], fm: [13, 'Bend', -1, 1, 0], fmSlew: [14, 'Slew', 0, 1, .1], am: [15, 'Chop', 0, 1, 0], steps: [16, 'Random', 0, 1, 0], noise: [17, 'Noise', 0, 1, 0],
  mode: [18, 'Sound', 0, 9, 0, ['Signal', 'Bell', 'Voice', 'Motor', 'Drops', 'Strings', 'Creak', 'Sighs', 'Gates', 'Soles']] };

const SWITCH = ['Off', 'On'], KEYS = {
  pitch: [0, 'Pitch', -24, 36, 0, 'st'], enable: [12, 'Plate', 0, 1, 1, SWITCH], holdDrones: [24, 'Hold drones', 0, 1, 1, SWITCH], mode: [25, 'Plates', 0, 2, 0, ['Play notes', 'Move the drones', 'Notes and drones']],
  level: [26, 'Level', 0, 1, .6], shape: [27, 'Shape', 0, 1, .3], sub: [28, 'Sub', 0, 1, .3], tone: [29, 'Tone', 0, 1, .45], attack: [30, 'Attack', .005, 30, .6, 's'], release: [31, 'Release', .02, 60, 4, 's'],
  octave: [32, 'Octave', -2, 2, 0, 'oct'], touch: [33, 'Touch', 0, 1, .7], glide: [34, 'Glide', .02, 60, 3, 's'], bendRange: [35, 'Bend', 0, 24, 2, 'st'], bendNotes: [36, 'Bend notes', 0, 1, 1, SWITCH], bendDrones: [37, 'Bend drones', 0, 1, 1, SWITCH],
  vibRate: [38, 'Vib rate', .1, 12, 4.5, 'rate'], vibDepth: [39, 'Vibrato', 0, 1, 0], holdNotes: [40, 'Hold notes', 0, 1, 0, SWITCH], bendStays: [41, 'Bend stays', 0, 1, 0, SWITCH]
};
const SCALES = {
  'Harmonic series': [0, 2.04, 3.86, 5.51, 7.02, 8.41, 9.69, 10.88, 12, 14.04, 15.86, 19.02], 'Pure minor': [0, 2.04, 3.16, 4.98, 7.02, 8.14, 9.96, 12, 14.04, 15.16, 16.98, 19.02],
  'Major pentatonic': [0, 2.04, 3.86, 7.02, 8.84, 12, 14.04, 15.86, 19.02, 20.84, 24, 26.04], 'Minor pentatonic': [0, 3.16, 4.98, 7.02, 9.96, 12, 15.16, 16.98, 19.02, 21.96, 24, 27.16],
  Chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 'Quarter tones': [0, .5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5]
};
const PRESET_SCALES = ['Harmonic series', 'Quarter tones', 'Major pentatonic', 'Minor pentatonic', 'Pure minor', 'Pure minor',
  'Pure minor', 'Pure minor', 'Minor pentatonic', 'Major pentatonic', 'Harmonic series', 'Quarter tones', 'Quarter tones', 'Pure minor', 'Minor pentatonic', 'Minor pentatonic', 'Pure minor', 'Harmonic series', 'Pure minor', 'Minor pentatonic', 'Pure minor', 'Major pentatonic'];

// Tunings are in semitones: 7.02 is a pure fifth, 3.86 a pure major third, 9.69 the seventh harmonic
const PRESETS = [
  { name: 'Mare Tranquillitatis', about: 'A calm open fifth. Overtones appear as each drone turns towards the light.',
    g: { root: 36, period: 80, cutL: .62, cutR: .65, sweep: .35, space: .5, decay: 18, drive: .15, driveMix: .25, gain: .92 },
    d: [{ level: .8, tune: [0, .04, 12, 12.05, 19.02], tone: .5, attack: 4, lightLevel: .35 }, { note: 7.02, level: .62, tune: [0, .03, 12, -.04, 24], tone: .5, pan: -.4, speed: 1.31, phase: .3, attack: 9 },
      { note: 12, level: .55, tune: [0, 3.86, 7.02, 12.03, 14.04], tone: .55, pan: .4, speed: -.77, phase: .55, attack: 14 }, { note: 24, level: .42, tune: [0, .06, 7.02, 9.69, 12], tone: .6, speed: 1.93, phase: .75, attack: 18, lightLevel: 1 },
      { on: 0 }, { note: 36, noise: 1, level: .28, rate: .11, am: .6, tone: .7, speed: .6, phase: .5, attack: 16, lightLevel: .9 }] },
  { name: 'Regolith', about: 'Low, grainy and heavy. Two machines grind under a swarm that never settles.',
    g: { root: 29, period: 60, cutL: .52, resL: .55, cutR: .57, resR: .6, sweep: .6, sweepTime: 18, drive: .65, driveMix: .6, space: .3, decay: 7, spaceTone: .35, drift: .7, gain: .8 },
    d: [{ level: .85, tune: [0, .11, -.09, 12.08, 7.1], tone: .55, attack: 3, lightLevel: .3, tension: .25 }, { note: 12, level: .55, tune: [0, .2, 5.9, 12, 13.1], tone: .55, pan: -.5, speed: 1.4, phase: .4, tension: .4, lightPitch: -1 },
      { note: 19, level: .4, tune: [0, .1, -.12, 1.05, 12], pan: .5, speed: -.9, phase: .65, lightPitch: 1.05 }, { on: 0 },
      { note: 5, level: .5, rate: 5.3, fm: .35, fmSlew: .25, am: .5, noise: .15, tone: .5, pan: -.3, speed: .8, phase: .2, lightLevel: .8 }, { note: 24, level: .42, rate: .7, steps: .5, fmSlew: .5, noise: .6, tone: .55, pan: .5, speed: 1.7, phase: .7, lightLevel: .95 }] },
  { name: 'Zero phase', about: 'Ten saws almost in unison. Listen to the beats slow down, stop and turn around.',
    g: { root: 33, period: 120, cutL: .68, resL: .15, cutR: .68, resR: .15, sweep: .4, sweepTime: 40, space: .35, decay: 9, drift: .15, drive: .2, driveMix: .3, gain: .85 },
    d: [{ level: .8, tune: [0, .02, -.02, .05, 12.01], tone: .6, attack: 5, lightLevel: .2, lightPitch: .12, spread: 1 }, { note: 12, level: .65, tune: [0, .015, -.03, .01, 12.02], tone: .6, speed: -1.21, phase: .5, lightLevel: .5, lightPitch: -.1, spread: 1, attack: 10 },
      { note: 19.02, level: .5, tune: [0, .02, -.015, .04, 0], speed: .63, phase: .25, lightLevel: .9, lightPitch: .08, spread: 1, attack: 16 }, { on: 0 }, { on: 0 }, { on: 0 }] },
  { name: 'Far side', about: 'Mostly dark. Voices surface for a moment inside a very long space and leave.',
    g: { root: 38, period: 45, depth: 1, cutL: .60, resL: .35, cutR: .70, resR: .4, modeR: 1, sweep: .5, sweepTime: 30, space: .78, decay: 50, shimmer: .25, spaceTone: .45, drive: .1, driveMix: .2, drift: .5, gain: .95 },
    d: [{ level: .62, tune: [0, .05, 12, 7.02, 0], tone: .4, lightLevel: .6, attack: 6 }, { note: 14.04, level: .6, tune: [0, .04, 3.16, 7.02, 12], pan: -.6, speed: 1.37, phase: .33, lightLevel: 1, attack: 8 },
      { note: 22.18, level: .55, tune: [0, .03, 4.98, 7.02, 12], pan: .6, speed: -1.13, phase: .6, lightLevel: 1, attack: 8 }, { note: 31.02, level: .42, tune: [0, .06, 2.04, 7.02, 12], speed: 2.1, phase: .8, lightLevel: 1, tone: .55, attack: 12 },
      { note: 36, level: .28, rate: .23, steps: .6, fmSlew: 0, am: .9, tone: .6, pan: .7, speed: -1.9, phase: .1, lightLevel: 1 }, { note: 40, noise: 1, level: .32, rate: .07, am: .8, pan: -.5, speed: .7, phase: .5, lightLevel: 1 }] },
  { name: 'Telemetry', about: 'Clocks, chirps and radio noise from the two machines over a thin, cold chord.',
    g: { root: 41, period: 30, cutL: .78, resL: .4, cutR: .74, resR: .45, sweep: .5, sweepTime: 12, space: .45, decay: 14, drive: .3, driveMix: .35, gain: .85 },
    d: [{ level: .6, tune: [0, .03, 12, 0, 0], tone: .45, attack: 5, lightLevel: .4 }, { note: 14.04, level: .45, tune: [0, .04, 7.02, 0, 0], pan: -.4, speed: 1.2, phase: .4, lightLevel: .9 }, { note: 22.18, level: .4, tune: [0, .05, 4.98, 0, 0], pan: .4, speed: -.8, phase: .7, lightLevel: .9 }, { on: 0 },
      { note: 24, level: .42, rate: 6.7, steps: .45, fm: .1, fmSlew: 0, am: 1, tone: .65, pan: -.6, speed: .9, phase: .05, lightLevel: .8, attack: 2 }, { note: 17, level: .4, rate: 1.3, fm: .8, fmSlew: .45, am: .3, noise: .35, tone: .6, pan: .6, speed: 1.6, phase: .5, lightLevel: .9, attack: 3 }] },
  { name: 'Terminator line', about: 'Light bends the pitch. The chord slides between two harmonies as the drones cross over.',
    g: { root: 34, period: 70, depth: 1, cutL: .66, resL: .3, cutR: .63, resR: .3, sweep: .3, space: .55, decay: 24, shimmer: .12, drive: .25, driveMix: .35, gain: .9 },
    d: [{ level: .75, tune: [0, .04, 7.02, 12, 0], tone: .52, lightLevel: .2, attack: 4 }, { note: 12, level: .6, tune: [0, 7.02, 3.16, 12, 7.02], pan: -.4, speed: 1, phase: 0, lightLevel: .3, lightPitch: 1.96, attack: 8 },
      { note: 19.02, level: .55, tune: [0, 3.16, 7.02, 5, 12], pan: .4, speed: 1, phase: .5, lightLevel: .3, lightPitch: -2.04, attack: 10 }, { note: 24, level: .42, tune: [0, .05, 7.02, 14.04, 12], speed: -.5, phase: .3, lightLevel: .8, lightPitch: 2.04, attack: 15 }, { on: 0 }, { on: 0 }] },
  { name: 'Crater bells', about: 'Two slow bells answer each other over a low chord. No two strikes come together for long.',
    g: { root: 33, period: 100, cutL: .7, cutR: .72, sweep: .2, space: .6, decay: 26, shimmer: .1, drive: .1, driveMix: .15, drift: .3, gain: .95 },
    d: [{ level: .62, tune: [0, .03, 12, 7.02, 0], tone: .42, attack: 6, lightLevel: .4 }, { note: 12, level: .42, tune: [0, .04, 7.02, 12, 14.04], pan: -.4, speed: 1.3, phase: .4, attack: 12, lightLevel: .9 }, { on: 0 }, { on: 0 },
      { mode: 1, note: 24, level: .72, rate: .14, steps: .55, am: .1, pan: -.45, speed: .7, phase: .1, attack: 2, tone: .75, lightLevel: .4 }, { mode: 1, note: 31.02, level: .6, rate: .19, steps: .7, am: .2, pan: .45, speed: -.9, phase: .6, attack: 4, tone: .75, lightLevel: .5 }] },
  { name: 'Dark choir', about: 'A deep om in the dark, one breath after another, over one wide swarm.',
    g: { root: 38, period: 75, cutL: .7, cutR: .7, sweep: .25, sweepTime: 40, space: .62, decay: 22, spaceTone: .4, drive: .1, driveMix: .2, drift: .6, gain: .84 },
    d: [{ level: .6, tune: [0, .05, 12, 12.06, 7.02], tone: .4, attack: 6, lightLevel: .3, spread: .9 }, { on: 0 }, { on: 0 }, { on: 0 },
      { mode: 2, note: 0, level: .8, rate: .1, fmSlew: 1, pan: -.4, speed: .8, phase: 0, attack: 5, tone: .7, lightLevel: .6 }, { mode: 2, note: 7.02, level: .7, rate: .13, fmSlew: 1, steps: .15, pan: .4, speed: -1.1, phase: .5, attack: 9, tone: .7, lightLevel: .7 }] },
  { name: 'Descent engine', about: 'Two motors turn at almost the same speed and slowly drift out of step.',
    g: { root: 28, period: 50, cutL: .58, resL: .35, cutR: .6, resR: .4, sweep: .45, sweepTime: 20, drive: .5, driveMix: .45, space: .25, decay: 6, drift: .5, gain: .85 },
    d: [{ level: .55, tune: [0, .06, -.05, 12.03, 7.02], tone: .45, attack: 4, lightLevel: .5, tension: .2 }, { note: 19.02, level: .32, pan: .3, speed: 1.6, phase: .5, attack: 14, lightLevel: 1 }, { on: 0 }, { on: 0 },
      { mode: 3, note: 12, level: .75, rate: 3.1, am: .6, noise: .15, pan: -.5, phase: .05, attack: 3, tone: .7, lightLevel: .4, lightPitch: .3 }, { mode: 3, note: 12, level: .72, rate: 3.25, am: .6, noise: .25, pan: .5, speed: .8, phase: .45, attack: 5, tone: .7, lightLevel: .4, lightPitch: -.3 }] },
  { name: 'Polar ice', about: 'Drops of ice fall around you, more of them where the light arrives.',
    g: { root: 41, period: 60, cutL: .8, cutR: .82, sweep: .2, space: .6, decay: 16, shimmer: .2, spaceTone: .65, drive: 0, driveMix: 0, drift: .3, gain: 1 },
    d: [{ level: .5, tune: [0, .03, 12, 7.02, 19.02], tone: .42, attack: 8, lightLevel: .4 }, { note: 24, level: .26, tune: [0, .05, 7.02, 14.04, 12], pan: .3, speed: -1.2, phase: .5, attack: 14, lightLevel: 1 }, { on: 0 }, { on: 0 },
      { mode: 4, note: 36, level: .75, rate: 2.4, steps: .8, am: .3, pan: -.2, phase: 0, attack: 3, tone: .85, lightLevel: .7 }, { mode: 4, note: 24, level: .75, rate: .9, steps: .7, am: .05, pan: .2, speed: 1.4, phase: .5, attack: 5, tone: .8, lightLevel: .7 }] },
  { name: 'Earthrise', about: 'A bright major chord comes up very slowly, with a bell at the top of the orbit.',
    g: { root: 38, period: 140, depth: .9, cutL: .72, cutR: .74, sweep: .3, sweepTime: 45, space: .55, decay: 20, shimmer: .25, spaceTone: .6, drive: .15, driveMix: .25, gain: .92 },
    d: [{ level: .65, tune: [0, .03, 12, 7.02, 12.05], tone: .45, attack: 10, lightLevel: .25 }, { note: 15.86, level: .48, tune: [0, .04, 12, -.03, 0], pan: -.45, speed: .8, phase: .9, attack: 18, lightLevel: .7 }, { note: 19.02, level: .46, tune: [0, .05, 12, 4.98, 0], pan: .45, speed: -.6, phase: .2, attack: 24, lightLevel: .7 },
      { note: 26.04, level: .36, tune: [0, .04, 9.96, 12, 0], speed: 1.2, phase: .5, attack: 30, lightLevel: 1 }, { mode: 1, note: 36, level: .5, rate: .08, steps: .4, am: 0, pan: .2, speed: 1, phase: 0, attack: 6, tone: .8, lightLevel: .9 }, { on: 0 }] },
  { name: 'Lost crew', about: 'Whispers and half words in a metal room, with water dripping somewhere behind.',
    g: { root: 40, period: 35, depth: 1, cutL: .72, resL: .3, cutR: .68, resR: .35, modeR: 1, sweep: .4, sweepTime: 15, space: .55, decay: 11, spaceTone: .4, drive: .25, driveMix: .3, drift: .7, gain: 1 },
    d: [{ level: .66, tune: [0, .07, 3.16, 12, -.05], tone: .4, attack: 5, lightLevel: .5 }, { on: 0 }, { on: 0 }, { on: 0 },
      { mode: 2, note: 5, level: .8, rate: 2.6, fmSlew: .35, steps: .4, am: .7, noise: .75, pan: -.6, speed: 1.3, phase: .1, attack: 2, tone: .75, lightLevel: .85 }, { mode: 4, note: 31.02, level: .7, rate: .7, steps: .5, fm: .12, am: .45, pan: .5, speed: -.7, phase: .55, attack: 3, tone: .7, lightLevel: .5 }] },
  { name: 'Moonquake', about: 'Slow strokes from very deep down, and dust that keeps falling after them.',
    g: { root: 26, period: 90, cutL: .5, resL: .5, cutR: .52, resR: .45, sweep: .4, sweepTime: 25, drive: .7, driveMix: .5, space: .4, decay: 14, spaceTone: .3, drift: .8, gain: .85 },
    d: [{ level: .7, tune: [0, .09, -.08, .04, 7.02], tone: .5, attack: 5, lightLevel: .5, tension: .35 }, { on: 0 }, { on: 0 }, { note: 17, level: .3, tune: [0, .1, 1.05, 12, 5.9], speed: 1.7, phase: .6, attack: 20, lightLevel: 1 },
      { mode: 3, note: 7.02, level: .85, rate: .28, am: .9, fm: -.12, fmSlew: .3, noise: .2, phase: .1, attack: 2, tone: .65, lightLevel: .3 }, { mode: 4, note: 36, level: .6, rate: 14, steps: .4, am: .9, noise: .8, pan: .3, speed: 1.2, phase: .4, attack: 6, tone: .8, lightLevel: .8 }] },
  { name: 'Libration', about: 'Four swarms and nothing else. The light tilts the chord one way and then the other.',
    g: { root: 35, period: 160, depth: 1, cutL: .66, cutR: .68, resL: .2, resR: .2, sweep: .35, sweepTime: 50, space: .5, decay: 17, drive: .2, driveMix: .3, drift: .35, gain: .9 },
    d: [{ level: .7, tune: [0, .03, 12, 7.02, 0], tone: .5, attack: 6, lightLevel: .2 }, { note: 7.02, level: .52, tune: [0, 4.98, .04, 12, -.03], pan: -.5, speed: .7, phase: .25, lightPitch: 2.04, attack: 10, lightLevel: .5 },
      { note: 14.04, level: .48, tune: [0, 5, .05, 12, 0], pan: .5, speed: .7, phase: .75, lightPitch: -2.04, attack: 14, lightLevel: .5 }, { note: 24, level: .36, tune: [0, 3.16, 7.02, 9.96, 12], speed: -.4, phase: .5, lightPitch: 1.82, attack: 20, lightLevel: .9 }, { on: 0 }, { on: 0 }] },
  { name: 'Night watch', about: 'Almost nothing: one low swarm, a small bell that keeps the time, and a lot of dark.',
    g: { root: 36, period: 120, cutL: .6, cutR: .62, sweep: .2, sweepTime: 60, space: .5, decay: 13, drive: .1, driveMix: .2, drift: .4, gain: 1 },
    d: [{ level: .62, tune: [0, .02, 7.02, 12, 0], tone: .38, attack: 8, lightLevel: .3 }, { on: 0 }, { on: 0 }, { on: 0 }, { mode: 1, note: 43.02, level: .75, rate: .5, am: .5, steps: .08, pan: .3, phase: .2, attack: 4, tone: .75, lightLevel: .75 }, { on: 0 }] },
  { name: 'Ocean of Storms', about: 'Wind, heavy rain and a motor far away. The weather changes with each orbit.',
    g: { root: 31, period: 40, depth: 1, cutL: .7, resL: .25, cutR: .72, resR: .25, sweep: .6, sweepTime: 14, space: .5, decay: 10, drive: .3, driveMix: .3, drift: .7, gain: .95 },
    d: [{ level: .55, tune: [0, .08, 7.02, 12.05, -.06], tone: .45, attack: 5, lightLevel: .6 }, { note: 14.04, level: .4, tune: [0, .06, 5, 12, 0], pan: -.4, speed: -1.4, phase: .3, attack: 9, lightLevel: 1 }, { on: 0 }, { on: 0 },
      { mode: 4, note: 36, level: .7, rate: 45, steps: 1, am: .75, noise: .7, speed: 1.1, phase: .1, attack: 6, tone: .8, lightLevel: .85 }, { mode: 3, note: 12, level: .6, rate: .6, am: .7, noise: .85, pan: .3, speed: .6, phase: .6, attack: 8, tone: .7, lightLevel: .8 }] },
  { name: 'Perigee', about: 'Everything close and heavy. All six drones together, with the filters near the edge.',
    g: { root: 33, period: 55, cutL: .62, resL: .6, cutR: .58, resR: .65, sweep: .5, sweepTime: 16, drive: .55, driveMix: .5, space: .35, decay: 9, drift: .4, gain: .8 },
    d: [{ level: .75, tune: [0, .06, -.05, 12.04, 12], tone: .6, attack: 3, lightLevel: .3, tension: .15 }, { note: 7.02, level: .55, tune: [0, .05, 12, -.04, 7.02], tone: .6, pan: -.5, speed: 1.2, phase: .3, attack: 5 }, { note: 12, level: .5, tune: [0, .07, 3.16, 7.02, 12], pan: .5, speed: -1.3, phase: .6, attack: 7 }, { note: 22, level: .4, tune: [0, .06, 12, 7.02, 2.04], speed: 2, phase: .8, attack: 9 },
      { mode: 3, note: 12, level: .6, rate: 6.2, am: .4, pan: -.3, speed: .9, phase: .5, attack: 4, tone: .7 }, { mode: 2, note: 24, level: .5, rate: 1.55, fmSlew: .4, am: .3, pan: .3, speed: 1.5, phase: .1, attack: 6, tone: .7 }] },
  { name: 'Last signal', about: 'A probe repeats its message while something with a voice tries to answer.',
    g: { root: 43, period: 45, depth: .9, cutL: .76, resL: .35, cutR: .74, resR: .4, sweep: .4, sweepTime: 18, space: .6, decay: 19, shimmer: .1, drive: .2, driveMix: .3, drift: .5, gain: .95 },
    d: [{ level: .5, tune: [0, .04, 7.02, -.03, 12], note: -12, tone: .42, attack: 5, lightLevel: .3 }, { note: 14.04, level: .34, tune: [0, .05, 12, 5, 0], pan: .4, speed: 1.1, phase: .5, attack: 12, lightLevel: 1 }, { on: 0 }, { on: 0 },
      { note: 24, level: .4, rate: 4.4, steps: .35, am: 1, fmSlew: 0, pan: -.6, speed: 1.3, phase: 0, attack: 2, tone: .65, lightLevel: .95 }, { mode: 2, note: 12, level: .5, rate: .8, steps: .5, fm: .06, fmSlew: .55, pan: .5, speed: 1.3, phase: .5, attack: 4, tone: .72, lightLevel: .95 }] },
  { name: 'Airlock', about: 'Old doors, stretched until every creak becomes a voice. A cello answers from the next room.',
    g: { root: 36, period: 65, depth: .9, cutL: .76, resL: .2, cutR: .74, resR: .25, sweep: .35, sweepTime: 22, space: .5, decay: 11, spaceTone: .45, drive: .15, driveMix: .25, drift: .6, gain: .95 },
    d: [{ level: .5, tune: [0, .05, -.04, 12, 7.02], tone: .38, attack: 6, lightLevel: .5 }, { on: 0 }, { on: 0 }, { on: 0 },
      { mode: 6, note: 7, level: .8, rate: .16, fmSlew: .75, steps: .3, noise: .2, pan: -.35, speed: .8, phase: .1, attack: 1, tone: .8, lightLevel: .5 }, { mode: 5, note: 0, level: .7, rate: .3, fmSlew: .3, steps: .35, noise: .25, am: .3, pan: .4, speed: -1.1, phase: .55, attack: 4, tone: .75, lightLevel: .8 }] },
  { name: 'Tether', about: 'Bowed strings under great tension: two low ones that rub against each other, and metal at the edges.',
    g: { root: 28, period: 110, cutL: .74, resL: .15, cutR: .76, resR: .15, sweep: .3, sweepTime: 35, space: .42, decay: 13, spaceTone: .5, drive: .2, driveMix: .3, drift: .7, gain: .95 },
    d: [{ level: .45, tune: [0, .04, 12, -.05, 7.02], tone: .35, attack: 8, lightLevel: .6 }, { on: 0 }, { on: 0 }, { on: 0 },
      { mode: 5, note: 0, level: .82, rate: .09, fmSlew: .7, steps: .2, pan: -.4, speed: .7, phase: .05, attack: 4, tone: .75, lightLevel: .4, lightPitch: .2 }, { mode: 5, note: 12, level: .72, rate: .13, fmSlew: .45, steps: .45, noise: .35, pan: .4, speed: -.9, phase: .5, attack: 9, tone: .8, lightLevel: .7, lightPitch: -.25 }] },
  { name: 'Perimeter', about: 'An iron gate moves by itself at the edge of the base. Somebody sighs, very close.',
    g: { root: 33, period: 70, depth: .9, cutL: .76, resL: .2, cutR: .74, resR: .2, sweep: .3, sweepTime: 28, space: .55, decay: 14, spaceTone: .45, drive: .1, driveMix: .2, drift: .6, gain: .95 },
    d: [{ level: .55, tune: [0, .05, 12, -.04, 7.02], tone: .36, attack: 7, lightLevel: .5 }, { note: 19.02, level: .3, tune: [0, .04, 3.16, 12, 0], tone: .4, pan: -.3, speed: 1.4, phase: .6, attack: 15, lightLevel: 1 }, { on: 0 }, { on: 0 },
      { mode: 8, note: 10, level: .72, rate: .13, fmSlew: .6, steps: .25, noise: .2, pan: -.4, speed: .7, phase: .05, attack: 1, tone: .78, lightLevel: .5 }, { mode: 7, note: 14, level: .75, rate: .11, fmSlew: .25, noise: .25, pan: .35, speed: -1.2, phase: .5, attack: 3, tone: .85, lightLevel: .7 }] },
  { name: 'Low gravity', about: 'A match in an empty gym, in slow motion. Rubber cries on wood under one long om.',
    g: { root: 38, period: 50, cutL: .78, cutR: .8, sweep: .25, sweepTime: 20, space: .6, decay: 9, spaceTone: .55, drive: .1, driveMix: .15, drift: .5, gain: .95 },
    d: [{ level: .45, tune: [0, .04, 12, 7.02, -.03], tone: .38, attack: 6, lightLevel: .5 }, { on: 0 }, { on: 0 }, { on: 0 },
      { mode: 9, note: 5, level: .68, rate: .9, fmSlew: .55, steps: .3, noise: .15, pan: -.3, speed: 1.3, phase: .1, attack: 1, tone: .75, lightLevel: .6 }, { mode: 2, note: 21.02, level: .62, rate: .12, fmSlew: .9, steps: .3, pan: .25, speed: -.8, phase: .5, attack: 8, tone: .75, lightLevel: .7 }] }
];

// Patches saved before the keyboard existed are shorter: this completes them
function keyDefaults(p) { const v = []; for (const [k, d] of Object.entries(KEYS)) v[d[0]] = p.k?.[k] ?? d[4]; const s = SCALES[PRESET_SCALES[PRESETS.indexOf(p)] || 'Pure minor']; for (let i = 0; i < PLATES; i++) { v[i] = s[i]; v[12 + i] = 1; } return v; }
function expandPreset(p) {
  const v = new Array(PARAMS).fill(0); for (const [k, d] of Object.entries(GLOBAL)) v[d[0]] = p.g[k] ?? d[4];
  for (let i = 0; i < DRONES; i++) { const s = p.d[i], set = i < SWARMS ? SWARM : MACHINE, base = DRONE_BASE + i * DRONE_STRIDE;
    for (const [k, d] of Object.entries(set)) if (k !== 'tune' && k !== 'play') v[base + d[0]] = s[k] ?? (k === 'on' ? 1 : d[4]);
    if (i < SWARMS) for (let o = 0; o < 5; o++) { v[base + 12 + o] = s.tune?.[o] ?? [0, .05, 12, 7.02, 12.04][o]; v[base + 17 + o] = s.play?.[o] ?? 1; } }
  keyDefaults(p).forEach((x, i) => { v[KEY_BASE + i] = x; }); return v;
}
if (typeof module !== 'undefined') module.exports = { DRONES, SWARMS, DRONE_BASE, DRONE_STRIDE, PARAMS, GLOBAL, SWARM, MACHINE, KEY_BASE, PLATES, KEYS, PRESETS, expandPreset };
