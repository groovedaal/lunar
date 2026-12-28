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
const COMMON = {
  on: [0, 'On', 0, 1, 0], level: [1, 'Level', 0, 1, .6], pan: [2, 'Pan', -1, 1, 0, 'pan'], note: [3, 'Pitch', -24, 48, 0, 'st'], tone: [4, 'Tone', 0, 1, .6],
  attack: [5, 'Fade in', .02, 90, 8, 's'], release: [6, 'Fade out', .02, 90, 10, 's'], speed: [7, 'Speed', -3, 3, 1, 'x'], phase: [8, 'Position', 0, 1, 0, 'deg'],
  lightLevel: [9, 'To level', 0, 1, .7], lightPitch: [10, 'To pitch', -12, 12, 0, 'st'], lightTone: [11, 'To tone', -1, 1, .3]
};
const SWARM = { ...COMMON, tune: [12, 'Tune', -24, 48, 0, 'st'], play: [17, 'Play', 0, 1, 1], tension: [22, 'Tension', 0, 1, 0], spread: [23, 'Width', 0, 1, .6] };
const MACHINE = { ...COMMON, rate: [12, 'Clock', .03, 400, 1, 'rate'], fm: [13, 'Bend', -1, 1, 0], fmSlew: [14, 'Slew', 0, 1, .1], am: [15, 'Chop', 0, 1, 0], steps: [16, 'Random', 0, 1, 0], noise: [17, 'Noise', 0, 1, 0] };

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
const PRESET_SCALES = ['Harmonic series', 'Quarter tones', 'Major pentatonic', 'Minor pentatonic', 'Pure minor', 'Pure minor'];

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
      { note: 19.02, level: .55, tune: [0, 3.16, 7.02, 5, 12], pan: .4, speed: 1, phase: .5, lightLevel: .3, lightPitch: -2.04, attack: 10 }, { note: 24, level: .42, tune: [0, .05, 7.02, 14.04, 12], speed: -.5, phase: .3, lightLevel: .8, lightPitch: 2.04, attack: 15 }, { on: 0 }, { on: 0 }] }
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
