#!/usr/bin/env python3
"""Cuts the recordings that machines E and F play into Source/recordings.wav and writes their table, Source/Recordings.h.

Usage, on a Mac: python3 Tools/recordings.py <folder with the original files>
Only needed to change the recordings: the result is in the repository. The originals, and their licences, are listed below.
"""
import array, math, os, random, subprocess, sys, tempfile
from concurrent.futures import ProcessPoolExecutor

RATE, AIR_RATE = 24000, 48000   # voices keep all their air
IOWA = 'University of Iowa Electronic Music Studios, Musical Instrument Samples, free for any project: https://theremin.music.uiowa.edu/MIS.html'
THROAT = 'Tuvan throat singing recorded by Bergevin and others, CC0: https://zenodo.org/records/4966580'
OM = 'OM AUM MANTRA MALE CHANT Bb, CC BY 4.0: https://freesound.org/people/CarlosCarty/sounds/522687/'
OGA = 'CC0, https://opengameart.org/content/'
SOURCES = {
    'bassE.aiff': (IOWA, 'Bass.arco.ff.sulE.E1B1'), 'bassA.aiff': (IOWA, 'Bass.arco.ff.sulA.C2B2'), 'celloC.aiff': (IOWA, 'Cello.arco.ff.sulC.C2A2'),
    'celloPP.aiff': (IOWA, 'Cello.arco.pp.sulC.C2Gb2'), 'celloG.aiff': (IOWA, 'Cello.arco.ff.sulG.G2B2'), 'celloGhi.aiff': (IOWA, 'Cello.arco.ff.sulG.B3Gb4'),
    'celloPz.aiff': (IOWA, 'Cello.pizz.ff.sulC.C2A2'), 'cymbow.aif': (IOWA, '20chinese.bow'), 'tam28bow.aif': (IOWA, '28tamtam.bow'), 'tam40.aif': (IOWA, '40tamtam.mf'),
    'thaiC4.aif': (IOWA, 'thaigong.C4.mf'), 'thaiG4.aif': (IOWA, 'thaigong.G4.mf'), 'mechmet.aif': (IOWA, 'MechanicalMetals'),
    'hinge.wav': (OGA + 'creaky-door-hinge-spooky', 'w.forster.1'), 'tree.flac': (OGA + 'tree-creaking', 'AntumDeluge'),
    'misc': (OGA + 'various-sound-effects', 'laleksic'), 'steam.wav': (OGA + 'steamboat-engine-sound', 'Spring Spring'), 'gen.mp3': (OGA + 'generator-loop', 'YCbCr'),
    'mech.flac': (OGA + 'enginemechanic-working-sound', 'jwiese'), 'fan.wav': (OGA + 'defect-motor-loop', 'qubodup'), 'boiler.wav': (OGA + 'steam-boiler-sound-loop', 'bart'),
    'drops.mp3': (OGA + 'water-drops', 'CeoxBlackj'), 'cave.flac': (OGA + 'dripping-water-loop', 'Independent.nu'),
    'door.mp3': ('Public domain, https://commons.wikimedia.org/wiki/File:Squeaky_door.ogg', 'leonmire'),
    'locker.mp3': ('Public domain, https://commons.wikimedia.org/wiki/File:Squeaky_door_hinge.ogg', 'MKFI'),
    **{'bsb%s' % n: ('CC0, https://bigsoundbank.com, sound ' + n, who) for n, who in (('0304.wav', 'Denis Chardonnet'), ('0683.wav', 'Joseph Sardin'), ('0938.wav', 'Thibaud Vaerman'), ('1043.wav', 'Joseph Sardin'), ('1404.wav', 'Joseph Sardin'), ('1405.wav', 'Joseph Sardin'),
        ('2195.wav', 'Joseph Sardin'), ('2355.wav', 'Joseph Sardin'), ('2357.wav', 'Joseph Sardin'), ('3447.wav', 'Joseph Sardin'), ('3449.wav', 'Joseph Sardin'), ('3450.wav', 'Joseph Sardin'), ('3451.wav', 'Joseph Sardin'))},
    **{n + '.mp3': ('Public domain, https://commons.wikimedia.org/wiki/File:' + n + '.ogg', 'ezwa') for n in ('Four_sighs', 'Three_sighs', 'Hm_and_sigh')},
    'om.*': (OM, 'CarlosCarty'), 'T*.wav': (THROAT, 'SoundboothRecordings'),
}

# Material: (file, start and length in seconds, pitch as a MIDI note, kind).
# "rough" is what the NOISE knob brings in. Creaks and drops have no clear pitch: theirs is the note at which they play at natural speed.
# The voice is one whole om: thirteen seconds of "o" and six of "m", on one steady note. It is never cut in pieces.
BANK = [
    ('Voice', False, [('om', 0, 19.4, 45.95, 0)]),
    ('Voice', True, [('bsb2195.wav', 0, 2.9, 45.95, 0), ('bsb2195.wav', 11.2, 3.1, 45.95, 0),   # breathing, and behind it the men of the throat
                      ('T1_1.wav', .3, 9, 45.65, 1), ('T1_1.wav', 9.5, 9, 45.65, 1), ('T1_1.wav', 18.7, 9, 45.65, 1), ('T2_2.wav', 12, 9, 50.3, 1), ('T3_2.wav', 2, 9, 52.3, 1)]),
    ('Motor', False, [('steam.wav', 0, 7, 44, 0), ('gen.mp3', .1, 5, 44.25, 0), ('mech.flac', 0, 1.8, 43.82, 0), ('fan.wav', 0, 3, 44, 0)]),
    ('Motor', True, [('boiler.wav', 2, 4, 44, 0), ('misc/grind_stone.wav', 0, 1.4, 44, 0), ('misc/grind_metal.wav', 0, 1.4, 44, 0), ('mechmet.aif', 9.8, .9, 44, 0), ('mechmet.aif', 11.7, 1.1, 44, 0)]),
    ('Bell', False, [('thaiC4.aif', .05, 5, 60.3, 0), ('thaiG4.aif', 0, 3.6, 67.15, 0)]),
    ('Bell', True, [('tam40.aif', 1, 7, 54, 0), ('cymbow.aif', .7, 4, 60, 0)]),
    ('Drops', False, [('cave.flac', 1.05, .45, 76, 0), ('cave.flac', 5.4, .5, 76, 0), ('cave.flac', 7.7, .45, 76, 0), ('cave.flac', 1.5, .6, 76, 0), ('cave.flac', 8.2, .7, 76, 0), ('drops.mp3', 4.45, .4, 76, 0), ('drops.mp3', 28.35, .4, 76, 0)]),
    ('Drops', True, [('drops.mp3', 11.7, 3, 76, 0), ('drops.mp3', 37.3, 2, 76, 0), ('misc/tap_water.wav', .3, 2, 76, 0)]),
    ('Strings', False, [('bassE.aiff', 1.9, 2.4, 27.99, 0), ('bassE.aiff', 20, 2, 31.9, 0), ('celloC.aiff', 3.4, 2.2, 36.16, 0), ('celloPP.aiff', 61, 2, 39.99, 0), ('celloC.aiff', 56.5, 1.7, 40.41, 0),
                        ('bassA.aiff', 49.6, 2.3, 44.68, 0), ('celloG.aiff', 14.5, 1.8, 44.29, 0), ('celloGhi.aiff', 9.6, 1.1, 59.16, 0), ('celloGhi.aiff', 72.9, 1.1, 65.5, 0)]),
    ('Strings', True, [('tam28bow.aif', 2.5, 5, 54.94, 0), ('cymbow.aif', .7, 4, 48, 0), ('celloG.aiff', 1.4, .8, 43.08, 0), ('celloC.aiff', 12, .7, 36.94, 0), ('celloPz.aiff', 88.6, .9, 43.72, 0)]),
    ('Creak', False, [('hinge.wav', 0, 3.2, 48, 0), ('door.mp3', 4.3, 1.3, 48, 0), ('door.mp3', 5.8, 1.5, 48, 0), ('locker.mp3', 2, 3.6, 48, 0), ('misc/door_creak_close.wav', .1, 1, 48, 0), ('tree.flac', .1, 1.8, 48, 0), ('tree.flac', 2.2, 1.3, 48, 0)]),
    ('Creak', True, [('misc/floor_creak1.wav', 0, 1.7, 48, 0), ('misc/floor_creak2.wav', 0, 1.9, 48, 0), ('misc/floor_creak3.wav', .1, 2.4, 48, 0), ('misc/grind_metal.wav', 0, 1.4, 48, 0), ('misc/door_creak_open.wav', .1, .7, 48, 0)]),
    ('Sighs', False, [('bsb1405.wav', .4, 1.4, 48, 0), ('bsb1405.wav', 1.8, 1.9, 48, 0), ('bsb1404.wav', .6, 4.6, 48, 0), ('Four_sighs.mp3', 1, 1.1, 48, 0), ('Four_sighs.mp3', 7.4, 1, 48, 0), ('Four_sighs.mp3', 13.1, 1.2, 48, 0), ('Three_sighs.mp3', 1.2, .8, 48, 0), ('Three_sighs.mp3', 6, 1.3, 48, 0), ('Three_sighs.mp3', 10.3, 1, 48, 0)]),
    ('Sighs', True, [('bsb2195.wav', 0, 2.9, 48, 0), ('bsb2195.wav', 11.2, 3.1, 48, 0), ('Hm_and_sigh.mp3', 3.6, 2.7, 48, 0)]),
    ('Gates', False, [('bsb0683.wav', 2.1, 1.4, 48, 0), ('bsb0683.wav', 6.7, 1.7, 48, 0), ('bsb0683.wav', 9.2, 1.3, 48, 0), ('bsb0683.wav', 17.4, 1, 48, 0), ('bsb0683.wav', 18.8, 3.5, 48, 0), ('bsb2355.wav', .1, 1.9, 48, 0), ('bsb2357.wav', .2, 1.4, 48, 0), ('bsb0304.wav', 0, 1.1, 48, 0)]),
    ('Gates', True, [('bsb1043.wav', 2.5, 4, 48, 0), ('bsb1043.wav', 14.2, 3, 48, 0), ('bsb1043.wav', 0, 1.2, 48, 0)]),
    ('Soles', False, [('bsb0938.wav', s, n, 48, 0) for s, n in ((.15, .5), (.65, .35), (1.3, .35), (1.65, .45), (2.8, .4), (4.8, .5), (6.4, .5), (8.6, .4), (10.1, .4), (10.6, .4))] + [('bsb3447.wav', 0, .7, 48, 0), ('bsb3450.wav', 0, 1.1, 48, 0), ('bsb3451.wav', .05, .9, 48, 0)]),
    ('Soles', True, [('bsb3449.wav', 0, 1.2, 48, 0), ('misc/floor_creak1.wav', 0, 1.7, 48, 0), ('misc/floor_creak3.wav', .1, 1.5, 48, 0)]),
]
STRUCK = ('Bell', 'Drops')
# How many more seconds of each sigh are left to die away, from the same recording
FALL = {('bsb1405.wav', .4): .15, ('bsb1405.wav', 1.8): 1.4, ('bsb1404.wav', .6): 1.2, ('Four_sighs.mp3', 1): .9, ('Four_sighs.mp3', 7.4): .8, ('Four_sighs.mp3', 13.1): .9,
        ('Three_sighs.mp3', 1.2): .9, ('Three_sighs.mp3', 6): .9, ('Three_sighs.mp3', 10.3): .9}


def load(path, rate):
    with tempfile.TemporaryDirectory() as d:
        out = os.path.join(d, 'x.wav')
        convert = ['afconvert', '-f', 'WAVE', '-d', 'LEF32@%d' % rate, '-c', '1']
        if subprocess.run(convert + ['--mix', path, out], capture_output=True).returncode:
            subprocess.run(convert + [path, out], check=True)
        data = open(out, 'rb').read()
    at = data.index(b'data') + 8
    x = array.array('f'); x.frombytes(data[at:at + (len(data) - at) // 4 * 4]); return x


def cut(job):
    folder, group, rough, (name, start, length, pitch, kind) = job
    rate = AIR_RATE if group == 'Voice' else RATE
    if name == 'om': name = next(f for f in ('om.wav', 'om.mp3') if os.path.exists(os.path.join(folder, f)))
    x = load(os.path.join(folder, name), rate); more = int(FALL.get((name, start), 0) * rate) if group == 'Sighs' else 0
    x = [float(v) for v in x[int(start * rate):int((start + length) * rate) + more]]
    low, k = 0.0, 1 - math.exp(-2 * math.pi * 35 / rate)   # takes out rumble below 35 Hz
    for i, v in enumerate(x): low += k * (v - low); x[i] = v - low
    struck = group in STRUCK and not (rough and group == 'Drops'); head, tail = (24 if struck else 480 if name.startswith('om.') else rate // 5 if group == 'Voice' else 240), min(len(x) // 3, RATE if group == 'Bell' else 3 * rate if name.startswith('om.') else rate // 2 if group == 'Voice' else 1200 if struck else 240)
    for i in range(head): x[i] *= i / head
    if more:
        size = len(x) - more; rest = x[size - tail:]; x = x[:size]   # the level is measured without the fall
    for i in range(tail): x[-1 - i] *= (i / tail) ** (2 if name.startswith('om.') else 1)
    peak = max(map(abs, x)); rms = math.sqrt(sum(v * v for v in x) / len(x)); gain = .9 / peak if struck else min(.98 / peak, .16 / rms)
    if more: x = x[:-tail] + [v * math.cos(math.pi / 2 * i / len(rest)) ** 2 for i, v in enumerate(rest)]
    return array.array('h', [round(v * gain * 32767) for v in x]), pitch, kind, group, rough, rate


def main():
    jobs = [(sys.argv[1], g, r, c) for g, r, clips in BANK for c in clips]
    with ProcessPoolExecutor(6) as pool: clips = list(pool.map(cut, jobs))
    here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'Source'); audio = array.array('h'); rows = []
    for data, pitch, kind, group, rough, rate in clips:
        rows.append('    { %s, %s, %d, %d, %d, %.2ff, %d },' % (group, 'true' if rough else 'false', kind, len(audio), len(data), pitch, rate)); audio.extend(data)
    import wave
    with wave.open(os.path.join(here, 'recordings.wav'), 'wb') as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(RATE); f.writeframes(audio.tobytes())
    with open(os.path.join(here, 'Recordings.h'), 'w') as f:
        f.write('// Where each recording is inside recordings.wav. Written by Tools/recordings.py, which also names their authors: do not edit.\n#pragma once\nnamespace lunar {\n'
                'enum MachineMode { Signal, Bell, Voice, Motor, Drops, Strings, Creak, Sighs, Gates, Soles, kModes };\n'
                'struct Recording { int mode; bool rough; int kind, start, length; float note; int rate; };\n'
                'constexpr int kTapeRate = %d, kTapeLength = %d;\nconstexpr Recording kRecordings[] {\n%s\n};\n} // namespace lunar\n' % (RATE, len(audio), '\n'.join(rows)))
    print(len(clips), 'recordings,', round(sum(len(c[0]) / c[-1] for c in clips)), 'seconds')


if __name__ == '__main__': main()
