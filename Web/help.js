// What every control does, in one or two plain sentences. Shown by pointing at the control, or with the small "i" of its section.
// The keys are those of presets.js. Tests/page.swift checks that no control is left without its text.
const HELP = {
  global: {
    gain: 'Overall loudness.', root: 'The note everything is built on. Moving it moves the drones and the plates together.', period: 'How long a drone at normal speed takes to go once around the map.',
    depth: 'How much the light changes the drones. At 0 it makes no difference where they are.', light: 'Where the light shines from.', drift: 'Small random changes in pitch and loudness, so that nothing stands still.',
    cutL: 'Where the left filter starts to work. In Low-pass, lower is darker.', resL: 'Emphasises the sound around the cutoff. High values growl.', modeL: 'Low-pass removes the highs. Band-pass keeps only the sound around the cutoff.',
    cutR: 'Where the right filter starts to work. In Low-pass, lower is darker.', resR: 'Emphasises the sound around the cutoff. High values growl.', modeR: 'Low-pass removes the highs. Band-pass keeps only the sound around the cutoff.',
    sweep: 'How far both filters wander by themselves. At 0 they stay still.', sweepTime: 'How often the filters set off for a new place. Short times are restless, long ones barely noticeable.',
    drive: 'Strength of the distortion. Low values thicken the sound, high ones break it.', driveMix: 'How much distorted sound you hear beside the clean one. At 0 there is no distortion.',
    space: 'How much reverb you hear, from close by to far away.', decay: 'How long the reverb takes to fade.', shimmer: 'Adds a voice one octave higher inside the reverb.', spaceTone: 'Dark reverb to the left, bright to the right.'
  },
  drone: {
    on: 'Switches this drone on or off. It fades in and out at its own pace.', level: 'Loudness of this drone.', pan: 'Places this drone to the left or to the right.', note: 'Pitch of this drone above or below the root, in semitones. 12 is one octave.', tone: 'Dark to the left, bright to the right.',
    attack: 'How long this drone takes to appear.', release: 'How long this drone takes to disappear.', speed: 'How fast it circles the map. 2 is twice as fast, and negative values go the other way round.',
    lightLevel: 'How much this drone fades when it is in the dark. At 0 it is always equally loud.', lightPitch: 'How far the light bends its pitch. In a swarm only oscillators 2 and 4 move, so the chord changes.', lightTone: 'Positive values make it brighter in the light and darker in the dark. Negative values do the opposite.',
    tune: 'Pitch of this oscillator above the drone, in semitones. Two that are almost equal beat slowly against each other.', play: 'Switches this oscillator on or off.', tension: 'Makes the five oscillators push each other. From smooth to rough and unstable.', spread: 'Separates the five oscillators across the stereo image. 0 is mono.',
    rate: 'Speed of the clock that drives this machine. Slow, it is a rhythm. Very fast, it becomes a buzz.', fm: 'Moves the pitch up and back on every beat of the clock, like a siren. Negative values move it down.', fmSlew: 'Softens the pitch jumps. At 0 they are sudden, at high values they slide.',
    am: 'Silences half of every beat, so the sound is cut into pieces.', steps: 'Gives every beat a different pitch, chosen at random.', noise: 'Goes from a pitched tone to wind and radio noise.'
  },
  keys: {
    pitch: 'Pitch of this plate above the lowest note of the keyboard, in semitones. In-between values are allowed.', enable: 'Switches this plate on or off.', holdDrones: 'On, the drones play by themselves and each pad switches one on or off. Off, a drone sounds only while you hold its pad.',
    mode: 'What a plate does when you touch it: play a note, move the pitch of all the drones, or both.', level: 'Loudness of the plates.', shape: 'The wave: soft to the left, bright in the middle, hollow to the right.', sub: 'Adds a pure tone one octave below.', tone: 'Dark to the left, bright to the right.',
    attack: 'How long a note takes to appear.', release: 'How long a note takes to fade after you let go.', octave: 'Moves the twelve plates by whole octaves.', touch: 'How much the way you play matters: how low you touch the plate, or how hard you press the key. At 0 every note is the same.',
    glide: 'How long the drones take to slide to a new pitch when the plates move them.', bendRange: 'How far the BEND strip moves the pitch, in semitones.', bendNotes: 'Lets BEND move the notes of the plates.', bendDrones: 'Lets BEND move the drones.',
    vibRate: 'Speed of the vibrato.', vibDepth: 'How much the pitch of the notes trembles.', holdNotes: 'Keeps notes sounding after you let go. Touch a lit plate again to stop it.', bendStays: 'On, BEND stays where you leave it. Off, it springs back to the middle.'
  }
};
const SECTION_HELP = {
  swarm: 'A swarm is five oscillators that never quite agree, like a small string section. OSC 1 to 5 set the chord it plays.',
  machine: 'A machine is one rough voice driven by a clock. Start with CLOCK for the speed, then add BEND for a siren, CHOP for a rhythm, RANDOM for chirps or NOISE for radio and wind. E and F have the same controls.',
  sound: 'How loud, how high and how bright this drone is, and where it sits between left and right.',
  lightSide: 'Drones change as they pass from the dark side of the map to the light. These knobs choose what changes in this one.',
  time: 'How slowly this drone comes and goes, and how fast it circles the map.',
  system: 'Settings for all six drones at once. On the map you can drag a drone along its orbit, or drag the light around the rim. Drag knobs up and down, hold Shift for fine steps, and double-click to return to the preset.',
  space: 'Reverb: the room around the sound, from small to endless.',
  left: 'Shapes the left side of the whole sound. Set it differently from the right one to widen the sound.', right: 'Shapes the right side of the whole sound. Set it differently from the left one to widen the sound.',
  movement: 'Both filters wander by themselves, each on its own path.', distortion: 'Adds dirt to the whole sound, after the filters and before the reverb.',
  notes: 'The sound of the notes you play on the twelve plates. It is separate from the drones.', envelope: 'How the notes of the plates begin and end.', vibrato: 'A regular trembling of the pitch, only for the notes of the plates.',
  plates: 'The twelve plates at the bottom are the keyboard. The lower you touch one, the louder and brighter it sounds. Here you choose whether they play notes, move the drones, or both.',
  bend: 'The BEND strip, above the plates. Choose how far it goes, what it moves and whether it springs back.',
  tuning: 'The pitch of each plate. Choose a ready-made scale from the list, or tune the plates one by one.'
};
const BUTTON_HELP = {
  prev: 'Previous preset.', next: 'Next preset.', preset: 'Complete sounds to start from.', go: 'Starts the drones and their orbits. Press again to stop: each one fades out at its own pace.', core: 'Starts or stops the drones.', meter: 'How loud the left and right sides are.', info: 'Version and credits.',
  undo: 'Takes back the last change.', reset: 'Returns to the original preset.', copy: 'Copies all the settings as text, to keep or share them.', scale: 'Ready-made tunings. Choosing one changes the pitch of the twelve plates.',
  octDown: 'Moves the plates one octave down.', octUp: 'Moves the plates one octave up.', release: 'Stops every held note, played here or on a MIDI keyboard.', bend: 'Drag to the sides to bend the pitch. What it moves is on the KEYBOARD page.',
  sun: 'The light. Drag it around the rim: drones change as they pass through it.', swarmBody: 'A swarm: five oscillators together. Tap to edit it, or drag it along its orbit.', machineBody: 'A machine: a rough voice driven by a clock. Tap to edit it, or drag it along its orbit.',
  pad: 'Plays or switches this drone and shows its controls. Also on the keys 1 to 6.', plate: 'Plays a note. The lower you touch, the louder and brighter. Also on the keys Q to ].'
};
const PAGE_HELP = ['The controls of one drone. Choose it on the map.', 'Settings for the whole instrument, and the reverb.', 'The filters and the distortion that every sound goes through.', 'The sound of the plates, and how they behave.', 'The pitch of each plate.'];
