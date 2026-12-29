{
const $ = id => document.getElementById(id), KEY = 'lunar-1', NAMES = 'ABCDEF';
// Inside the plugin the engine, the patch and the undoable gestures belong to the host; see Source/WebEditor.h
const host = window.__JUCE__?.backend, emit = m => host.emitEvent('lunar', m), live = new Map();
let store = {}; if (!host) try { store = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
const edits = store.edits || {}, S = { preset: Math.min(store.preset | 0, PRESETS.length - 1), drone: 0, page: 0, running: false };
// The design system prints knobs, map and lit controls as dots; without WebGL2 its drawn version stays
const print = Groovedaal.Halftone($('shell'));
const ICON = { play: 'M4 2.5v11l9-5.5z', stop: 'M3 3h10v10H3z' }, still = matchMedia('(prefers-reduced-motion: reduce)');
let patch, undo = [], shown = null, saveTimer;

//--- Patch
const plain = v => v.map(x => +x.toFixed(5)), original = () => plain(expandPreset(PRESETS[S.preset])), base = i => DRONE_BASE + i * DRONE_STRIDE;
const valid = v => Array.isArray(v) && v.length === PARAMS && v.every(Number.isFinite);
function save() { if (host) return; clearTimeout(saveTimer); saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify({ preset: S.preset, edits })); } catch {} }, 300); }
function changed() { if (host) return; edits[S.preset] = plain(patch); save(); }
function remember() { undo.push([S.preset, [...patch]]); if (undo.length > 100) undo.shift(); $('undo').disabled = false; }
const gesture = (i, on) => { if (host) emit({ t: on ? 'begin' : 'end', i }); };
function setValue(i, v) { patch[i] = v; send({ t: 'param', i, v }); changed(); }
function sendPatch(place) { send({ t: 'preset', values: patch, glide: S.running, place, preset: S.preset }); }
function showPreset() { const p = PRESETS[S.preset]; $('preset').value = S.preset; $('about').textContent = p.about; $('title').replaceChildren(dotText(p.name)); }
function loadPreset(i) {
  if (host) { remember(); S.preset = (i + PRESETS.length) % PRESETS.length; patch = original(); showPreset(); sendPatch(true); return draw(); }
  S.preset = (i + PRESETS.length) % PRESETS.length; const old = edits[S.preset]; if (Array.isArray(old) && old.length === KEY_BASE) edits[S.preset] = [...old, ...keyDefaults(PRESETS[S.preset])];
  patch = valid(edits[S.preset]) ? [...edits[S.preset]] : original();
  undo = []; $('undo').disabled = true; showPreset(); sendPatch(true); save(); draw();
}

//--- Sound
let ctx, node, engine, started;
const send = m => { if (host) emit(m); else if (node) node.port.postMessage(m); else if (engine) engine.send(m); };
function start() {
  if (host) return Promise.resolve();
  if (started) { if (ctx.state !== 'running') ctx.resume(); return started; }
  try { navigator.audioSession.type = 'playback'; } catch {}
  ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' }); ctx.resume();
  return started = (async () => {
    const bytes = Uint8Array.from(atob(ENGINE), c => c.charCodeAt(0));
    try {
      const url = URL.createObjectURL(new Blob([`(${core})()`], { type: 'text/javascript' })); await ctx.audioWorklet.addModule(url);
      const n = new AudioWorkletNode(ctx, 'lunar', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { bytes } });
      await new Promise((ok, no) => { n.port.onmessage = ok; n.onprocessorerror = no; setTimeout(no, 6000); });
      n.port.onmessage = ev => display(ev.data); n.onprocessorerror = () => { $('status').textContent = 'The sound engine stopped. Reload the page.'; }; node = n; n.connect(ctx.destination);
    } catch (e) {
      console.warn('No AudioWorklet, playing from the page', e); engine = core().open(bytes, ctx.sampleRate); const s = ctx.createScriptProcessor(4096, 0, 2);
      s.onaudioprocess = ev => { const L = ev.outputBuffer.getChannelData(0), R = ev.outputBuffer.getChannelData(1); for (let i = 0; i < 4096; i += 128) { const [l, r] = engine.block(128); L.set(l, i); R.set(r, i); } display(engine.display()); };
      s.connect(ctx.destination); window.keepAlive = s;
    }
    send({ t: 'preset', values: patch }); send({ t: 'bend', v: bend });
  })();
}
function showRunning() { const on = S.running; $('shell').dispatchEvent(new CustomEvent('gd-play', { detail: { playing: on } })); $('go').querySelector('span').textContent = on ? 'STOP' : 'PLAY'; $('go').querySelector('path').setAttribute('d', ICON[on ? 'stop' : 'play']); $('go').ariaPressed = on; drawMap(); }
async function toggle() {
  S.running = !S.running; if (!S.running) releaseAll(); showRunning();
  try { await start(); send({ t: 'run', on: S.running }); } catch (e) { console.error(e); $('status').textContent = 'Sound could not start in this browser.'; }
}

// A 5 by 7 dot matrix, one number per column, lowest bit on top
const GLYPHS = Object.fromEntries([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ -'].map((c, i) => [c, [[126,9,9,9,126],[127,73,73,73,54],[62,65,65,65,34],[127,65,65,65,62],[127,73,73,73,65],[127,9,9,9,1],[62,65,73,73,58],[127,8,8,8,127],[0,65,127,65,0],[32,64,65,63,1],[127,8,20,34,65],[127,64,64,64,64],[127,2,12,2,127],[127,4,8,16,127],[62,65,65,65,62],[127,9,9,9,6],[62,65,81,33,94],[127,9,25,41,70],[38,73,73,73,50],[1,1,127,1,1],[63,64,64,64,63],[31,32,64,32,31],[63,64,56,64,63],[99,20,8,20,99],[7,8,112,8,7],[97,81,73,69,67],[0,0,0,0,0],[8,8,8,8,8]][i]]));
function dotText(text) {
  const chars = [...text.toUpperCase()], w = chars.length * 6 - 1; let on = '', off = '';
  for (let x = 0; x < w; x++) for (let y = 0; y < 7; y++) { const c = `M${x + .1} ${y + .5}a.4.4 0 1 0 .8 0a.4.4 0 1 0-.8 0`; if (((GLYPHS[chars[Math.floor(x / 6)]] || GLYPHS['-'])[x % 6] || 0) >> y & 1) on += c; else off += c; }
  const t = document.createElement('template'); t.innerHTML = `<svg class="gd-dots" width="${w * 3}" height="21" viewBox="0 0 ${w} 7" role="img"><path class="off" d="${off}"/><path class="on" d="${on}"/></svg>`; t.content.firstChild.setAttribute('aria-label', text); return t.content.firstChild;
}

//--- Help: a sentence for each control, after a moment of pointing at it. The small i of a section answers at once, also to touch
const tip = document.createElement('div'); tip.id = 'tip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true; document.body.append(tip);
const TEXT = new Map([[GLOBAL, HELP.global], [SWARM, HELP.drone], [MACHINE, HELP.drone], [KEYS, HELP.keys]].flatMap(([set, texts]) => Object.entries(set).map(([k, d]) => [d, texts[k]])));
let tipFor = null, tipTimer;
const explain = (e, text) => { if (text) { e.dataset.help = text; e.setAttribute('aria-description', text); } return e; };
const hideTip = () => { clearTimeout(tipTimer); tip.hidden = true; tipFor = null; };
function showTip(e) {
  if (!e.isConnected) return; tip.textContent = e.dataset.help; tip.hidden = false; const r = e.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; tip.style.top = (r.top - h - 8 >= 8 ? r.top - h - 8 : Math.min(innerHeight - h - 8, r.bottom + 8)) + 'px';
}
addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const t = e.target.closest?.('[data-help]') ?? null; if (t === tipFor) return; hideTip(); tipFor = t; if (t && !e.buttons) tipTimer = setTimeout(showTip, t.matches('.why') ? 0 : 500, t); });
addEventListener('pointerdown', e => { if (!e.target.closest?.('.why')) { const t = tipFor; hideTip(); tipFor = t; } }, true);
document.documentElement.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') hideTip(); }); addEventListener('blur', hideTip); addEventListener('scroll', hideTip, true); addEventListener('keydown', hideTip);

//--- Knobs
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function fmt(d, v) {
  const f = d[5], sign = v > 0 ? '+' : '';
  if (f === 's') return v < 1 ? Math.round(v * 1000) + ' ms' : v < 120 ? v.toFixed(v < 10 ? 1 : 0) + ' s' : (v / 60).toFixed(1) + ' min';
  if (f === 'hz') { const h = 25 * 640 ** v; return h < 1000 ? Math.round(h) + ' Hz' : (h / 1000).toFixed(1) + ' kHz'; }
  if (f === 'rate') return v < 1 ? (1 / v).toFixed(1) + ' s' : v.toFixed(v < 10 ? 1 : 0) + ' Hz';
  if (f === 'oct') return sign + Math.round(v); if (f === 'st') return sign + v.toFixed(2); if (f === 'x') return v.toFixed(2) + ' x'; if (f === 'deg') return Math.round(v * 360) % 360 + ' deg';
  if (f === 'note') { const n = Math.round(v), c = Math.round((v - n) * 100); return NOTES[n % 12] + (Math.floor(n / 12) - 1) + (c ? (c > 0 ? '+' : '') + c : ''); }
  if (f === 'pan') return Math.abs(v) < .01 ? 'Centre' : Math.round(Math.abs(v) * 100) + (v < 0 ? ' L' : ' R');
  return (d[2] < 0 ? sign : '') + Math.round(v * 100) + ' %';
}
const log = d => d[2] > 0 && d[5] !== 'note', to01 = (d, v) => log(d) ? Math.log(v / d[2]) / Math.log(d[3] / d[2]) : (v - d[2]) / (d[3] - d[2]);
const from01 = (d, x) => { x = clamp(x, 0, 1); return log(d) ? d[2] * (d[3] / d[2]) ** x : d[2] + (d[3] - d[2]) * x; };
const DOTS = 21, RING = Array.from({ length: DOTS }, (_, i) => { const a = (-135 + 270 * i / (DOTS - 1)) * Math.PI / 180; const at = r => `${(50 + r * Math.sin(a)).toFixed(2)} ${(50 - r * Math.cos(a)).toFixed(2)}`, [x, y] = at(45).split(' '); return `<circle cx="${x}" cy="${y}" r="2.6"/><path class="ray${i % 5 ? '' : ' far'}" d="M${at(41)}L${at(i % 5 ? 46 : 51)}"/>`; }).join('') + '<path class="arc" d="M18.2 81.8A45 45 0 1 1 81.8 81.8"/><path class="val" pathLength="100" d="M18.2 81.8A45 45 0 1 1 81.8 81.8"/>';
function knob(d, i, name = d[1], size = 'm') {
  const k = el('div', 'gd-knob ' + size); k.tabIndex = 0; k.setAttribute('role', 'slider'); k.ariaLabel = name; k.ariaValueMin = 0; k.ariaValueMax = 100;
  k.innerHTML = `<div class="dial"><svg viewBox="0 0 100 100" aria-hidden="true">${RING}</svg><i class="cap"></i><i class="rot"><u></u></i></div><b></b><span></span>`; k.querySelector('b').textContent = name;
  const zero = (d[2] < 0 ? to01(d, 0) : 0) * (DOTS - 1), dots = [...k.querySelectorAll('circle')], rays = [...k.querySelectorAll('.ray')], val = k.querySelector('.val'), rot = k.querySelector('.rot'), out = k.querySelector('span');
  const paint = () => { const x = to01(d, patch[i]), at = x * (DOTS - 1); rot.style.transform = `rotate(${-135 + 270 * x}deg)`; for (const set of [dots, rays]) set.forEach((c, n) => c.classList.toggle('on', n >= Math.min(at, zero) - .5 && n <= Math.max(at, zero) + .5)); val.style.strokeDasharray = `${(Math.abs(at - zero) * 5).toFixed(2)} 200`; val.style.strokeDashoffset = (-Math.min(at, zero) * 5).toFixed(2); print.update(); out.textContent = k.ariaValueText = fmt(d, patch[i]); k.ariaValueNow = Math.round(x * 100); };
  const put = v => { setValue(i, v); paint(); drawMap(); afterKnob(i); };
  live.set(i, () => { if (y === undefined) paint(); }); let y, x0, moved; k.onpointerdown = e => { if (e.button) return; k.setPointerCapture(e.pointerId); k.classList.add('held'); y = e.clientY; x0 = to01(d, patch[i]); moved = false; };
  k.onpointermove = e => { if (y === undefined || e.clientY === y) return; if (!moved) { moved = true; remember(); gesture(i, true); } x0 = clamp(x0 + (y - e.clientY) / (e.shiftKey ? 4000 : 220), 0, 1); y = e.clientY; put(from01(d, x0)); };
  k.onpointerup = k.onpointercancel = () => { if (y !== undefined && moved) gesture(i, false); y = undefined; k.classList.remove('held'); }; k.ondblclick = () => { remember(); put(original()[i]); };
  k.onkeydown = e => { const s = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key]; if (!s) return; e.preventDefault(); remember(); const f = e.shiftKey ? .1 : 1; put(d[5] === 'st' || d[5] === 'note' ? clamp(patch[i] + s * (e.shiftKey ? .01 : 1), d[2], d[3]) : from01(d, to01(d, patch[i]) + s * .01 * f)); };
  paint(); return explain(k, TEXT.get(d));
}
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const cap = (label, on) => { const b = el('button', 'gd-button'); b.type = 'button'; b.append(el('span', '', label)); if (on !== undefined) b.ariaPressed = on; return b; };
function toggleCap(d, i, labels, name, id, after) { const on = patch[i] > .5, b = cap(labels[on ? 1 : 0], on), show = () => { const v = patch[i] > .5; b.ariaPressed = v; b.firstChild.textContent = labels[v ? 1 : 0]; }; b.id = id; b.ariaLabel = name; b.onclick = () => { remember(); const v = patch[i] > .5 ? 0 : 1; setValue(i, v); show(); after?.(v); }; live.set(i, show); return explain(b, TEXT.get(d)); }
function choice(d, i, id) { const w = el('label', 'gd-select'), s = el('select'); s.id = id; s.ariaLabel = d[1]; d[5].forEach((t, n) => s.add(new Option(t, n))); s.value = Math.round(patch[i]); s.onchange = () => { remember(); setValue(i, +s.value); }; live.set(i, () => { s.value = Math.round(patch[i]); }); w.append(s); return explain(w, TEXT.get(d)); }
function section(title, help, columns, items, { wide, head, extra = [], five } = {}) {
  const s = el('section', 'gd-section' + (wide ? ' wide' : '')), h = el('h3', '', title), g = el('div', 'grid' + (five ? ' five' : '')); g.style.setProperty('--n', columns); g.append(...items);
  const why = el('button', 'gd-button quiet why'); why.type = 'button'; why.ariaLabel = `About ${title}`; why.innerHTML = $('info').innerHTML; explain(why, SECTION_HELP[help]); why.onclick = () => { tipFor = why; showTip(why); }; h.append(why);
  if (head) { const w = el('div', 'head'); w.append(h, head); s.append(w); } else s.append(h); s.append(...extra); if (items.length) s.append(g); return s;
}

//--- Pages of controls
function dronePage() {
  const i = S.drone, b = base(i), swarm = i < SWARMS, set = swarm ? SWARM : MACHINE, K = (k, n) => knob(set[k], b + set[k][0], n);
  const power = toggleCap(set.on, b, ['OFF', 'ON'], `Drone ${NAMES[i]}`, 'power', () => { drawMap(); lights(); }), sound = [K('level'), K('note'), K('tone'), ...(swarm ? [K('tension'), K('spread')] : []), K('pan')];
  const own = swarm ? Array.from({ length: 5 }, (_, n) => { const c = el('div', 'cell'); c.append(knob(SWARM.tune, b + 12 + n, `Osc ${n + 1}`), toggleCap(SWARM.play, b + 17 + n, ['MUTE', 'ON'], `Oscillator ${n + 1}`, 'osc' + n)); return c; }) : ['rate', 'fm', 'fmSlew', 'steps', 'am', 'noise'].map(k => K(k));
  return [section(`${NAMES[i]}, ${swarm ? 'SWARM' : 'MACHINE'}`, swarm ? 'swarm' : 'machine', swarm ? 5 : 6, own, { wide: true, head: power, five: swarm }), section('SOUND', 'sound', sound.length, sound, { wide: true }), section('LIGHT', 'lightSide', 3, [K('lightLevel'), K('lightPitch'), K('lightTone')]), section('TIME', 'time', 3, [K('attack'), K('release'), K('speed')])];
}
function key(k) { return KEY_BASE + KEYS[k][0]; }
const GK = (k, n) => knob(GLOBAL[k], GLOBAL[k][0], n), NK = (k, n) => knob(KEYS[k], key(k), n), sw = (k, label) => toggleCap(KEYS[k], key(k), [label, label], KEYS[k][1], k, () => { drawKeyboard(); settle(); });
function systemPage() {
  const copy = cap('COPY PATCH'); copy.id = 'copy'; explain(copy, BUTTON_HELP.copy); copy.onclick = copyPatch;
  return [section('SYSTEM', 'system', 6, ['gain', 'root', 'period', 'depth', 'light', 'drift'].map(k => GK(k)), { wide: true, head: copy }), section('SPACE', 'space', 4, ['space', 'decay', 'shimmer', 'spaceTone'].map(k => GK(k)), { wide: true })];
}
const filterPage = () => [section('LEFT FILTER', 'left', 2, [GK('cutL'), GK('resL')], { extra: [choice(GLOBAL.modeL, 8, 'modeL')] }), section('RIGHT FILTER', 'right', 2, [GK('cutR'), GK('resR')], { extra: [choice(GLOBAL.modeR, 11, 'modeR')] }), section('MOVEMENT', 'movement', 2, [GK('sweep'), GK('sweepTime')]), section('DISTORTION', 'distortion', 2, [GK('drive'), GK('driveMix')])];
function keyboardPage() {
  const switches = el('div', 'row'); switches.append(sw('bendNotes', 'NOTES'), sw('bendDrones', 'DRONES'), sw('bendStays', 'STAYS'));
  return [section('NOTES', 'notes', 5, ['level', 'shape', 'sub', 'tone', 'touch'].map(k => NK(k)), { wide: true, five: true }), section('ENVELOPE', 'envelope', 2, [NK('attack'), NK('release')]), section('VIBRATO', 'vibrato', 2, [NK('vibDepth', 'Depth'), NK('vibRate', 'Rate')]), section('PLATES', 'plates', 1, [NK('glide')], { extra: [choice(KEYS.mode, key('mode'), 'mode')] }), section('BEND', 'bend', 1, [NK('bendRange', 'Range')], { extra: [switches] })];
}
const scaleName = () => Object.keys(SCALES).find(n => SCALES[n].every((x, i) => Math.abs(x - patch[KEY_BASE + i]) < .001)) || '';
function tuningPage() {
  const now = patch.slice(KEY_BASE, KEY_BASE + PLATES), w = el('label', 'gd-select'), s = el('select'); s.id = 'scale'; s.ariaLabel = 'Plate tuning';
  s.add(new Option('Own tuning', '')); for (const n of Object.keys(SCALES)) s.add(new Option(n, n)); s.value = scaleName(); w.append(s); explain(w, BUTTON_HELP.scale);
  s.onchange = () => { const x = SCALES[s.value]; if (!x) return drawControls(); remember(); x.forEach((v, i) => setValue(KEY_BASE + i, v)); drawControls(); drawKeyboard(); $('scale').focus(); };
  const cells = now.map((_, i) => { const c = el('div', 'cell'); c.append(knob(KEYS.pitch, KEY_BASE + i, String(i + 1), 's'), toggleCap(KEYS.enable, KEY_BASE + 12 + i, ['OFF', 'ON'], `Plate ${i + 1}`, 'plate' + i, v => { if (!v) latched.delete(i); sync(); drawKeyboard(); })); return c; });
  return [section('TUNING', 'tuning', 6, cells, { wide: true, extra: [w] })];
}
const PAGES = [['DRONE', dronePage], ['SYSTEM', systemPage], ['FILTERS', filterPage], ['KEYBOARD', keyboardPage], ['TUNING', tuningPage]];
function drawControls() { live.clear(); hideTip(); $('controls').replaceChildren(...PAGES[S.page][1]()); [...$('tabs').children].forEach((b, i) => { b.ariaPressed = i === S.page; }); print.refresh(); }
function showDrone(i) { S.drone = i; S.page = 0; drawControls(); drawMap(); }

//--- Orbit map: turns run clockwise from the top
const map = $('map'), radius = i => 72 + i * 27.2, spot = (turn, r) => [240 + r * Math.sin(turn * 2 * Math.PI), 240 - r * Math.cos(turn * 2 * Math.PI)], each = f => Array.from({ length: DRONES }, (_, i) => f(i)).join('');
const angleOf = i => held?.i === i ? held.turn : S.running && shown ? shown[2 + i] : patch[base(i) + 8];
let held = null;
// The night side in ink, darker away from the light, with a clear ring around each drone. Replaces the design system's picture, whose light never turns
map.gdTone = (x, y, w, h) => {
  const f = Math.min(w, h) / 480, px = (x - w / 2) / f, py = (y - h / 2) / f, r = Math.hypot(px, py) / 220; if (r > 1) return 0;
  const a = patch[4] * 2 * Math.PI, night = (py * Math.cos(a) - px * Math.sin(a)) / 220, ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
  let t = night >= 0 ? .1 + .62 * night ** .8 + .22 * r ** 6 : night > -.02 ? .1 : .34 * r ** 10; for (const b of bodies) t *= ease((Math.hypot(px - b.x, py - b.y) - b.r - 3) * f / 9); return t * ease((r * 220 - 36) * f / 10);
};
const bodies = [];
map.innerHTML = `<circle class="dark" cx="240" cy="240" r="220"/><path class="light" id="day" d="M20 240a220 220 0 0 1 440 0z"/>` + each(i => `<circle class="path" id="ring${i}" cx="240" cy="240" r="${radius(i)}"/>`)
  + `<g class="h" id="sun" tabindex="0" role="slider" aria-label="Light direction" aria-valuemin="0" aria-valuemax="359"><circle class="hit" r="22"/><path class="lamp" d="M-28 8h56L0-8z"/></g>`
  + each(i => `<g class="h body" id="body${i}" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="359">${i < SWARMS ? '<circle class="f"/>' : '<rect class="f"/>'}<text text-anchor="middle" y="9.5">${NAMES[i]}</text><circle class="hit" r="22"/></g>`)
  + `<g class="h" id="core" tabindex="0" role="button" transform="translate(240 240)"><circle class="core" r="36"/><path class="ic" transform="translate(-16 -16) scale(2)"/><circle class="hit" r="40"/></g>`;
function drawMap() {
  print.update(); mark();
  const light = patch[4]; $('day').setAttribute('transform', `rotate(${light * 360} 240 240)`); $('sun').setAttribute('transform', `rotate(${light * 360} 240 240) translate(240 8)`); $('sun').ariaValueNow = Math.round(light * 360) % 360;
  $('core').querySelector('.ic').setAttribute('d', ICON[S.running ? 'stop' : 'play']); $('core').setAttribute('aria-label', S.running ? 'Stop' : 'Play');
  for (let i = 0; i < DRONES; i++) {
    const g = $('body' + i), f = g.querySelector('.f'), b = base(i), on = patch[b] > .5 || padsDown.has(i), a = angleOf(i), c = .5 + .5 * Math.cos((a - light) * 2 * Math.PI), lit = c * c * (3 - 2 * c), r = 12 + 7 * patch[b + 1], [x, y] = spot(a, radius(i)); bodies[i] = { x: x - 240, y: y - 240, r };
    g.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`); if (i < SWARMS) f.setAttribute('r', r); else for (const [k, q] of [['x', -r * .92], ['y', -r * .92], ['width', r * 1.84], ['height', r * 1.84]]) f.setAttribute(k, q);
    g.style.setProperty('--sun', lit.toFixed(3)); g.classList.toggle('bright', on && lit > .5); g.classList.toggle('lit', on && lit > .5); g.classList.toggle('off', !on); g.classList.toggle('sel', i === S.drone); $('ring' + i).classList.toggle('sel', i === S.drone);
    g.setAttribute('aria-label', `Drone ${NAMES[i]}${on ? '' : ', off'}`); g.ariaValueNow = Math.round(a * 360) % 360;
  }
}
// The drone under the hand, on the map or on its pad, fills with the second colour
let over = -1;
function mark() { for (let i = 0; i < DRONES; i++) $('body' + i).classList.toggle('hand', held ? held.i === i : over === i || [...touching.values()].some(t => t.kind === 'pad' && t.i === i)); }
map.onpointerover = e => { over = +(e.target.closest('.body')?.id.slice(4) ?? -1); mark(); };
function select(i) { if (S.drone !== i || S.page) showDrone(i); }
const turnAt = e => { const r = map.getBoundingClientRect(), s = Math.min(r.width, r.height) / 480, x = (e.clientX - r.left - r.width / 2) / s, y = (e.clientY - r.top - r.height / 2) / s; return (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1; };
function move(i, turn) { turn = (turn + 1) % 1; if (i < 0) { setValue(4, turn); } else { setValue(base(i) + 8, turn); send({ t: 'turn', i, v: turn }); } }
map.onpointerdown = e => { const g = e.target.closest('.h'); if (!g || g.id === 'core' || e.button) return; e.preventDefault(); g.focus({ focusVisible: false }); map.setPointerCapture(e.pointerId); const i = g.id === 'sun' ? -1 : +g.id.slice(4); if (i >= 0) select(i); held = { i, turn: i < 0 ? patch[4] : angleOf(i), from: turnAt(e), moved: false }; held.start = held.turn; };
map.onpointermove = e => { if (!held) return; const d = turnAt(e) - held.from; if (!held.moved) { if (Math.abs(d) < .004) return; held.moved = true; remember(); gesture(held.i < 0 ? 4 : base(held.i) + 8, true); } held.turn = (held.start + d + 2) % 1; move(held.i, held.turn); drawMap(); };
map.onpointerup = map.onpointercancel = () => { if (held?.moved) gesture(held.i < 0 ? 4 : base(held.i) + 8, false); if (held?.i === -1 && held.moved && S.page === 1) drawControls(); held = null; drawMap(); };
$('core').onclick = toggle; $('core').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } };
map.onkeydown = e => { const g = e.target.closest('.h'); if (!g || g.id === 'core') return; const i = g.id === 'sun' ? -1 : +g.id.slice(4), s = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (i >= 0 && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return select(i); } if (!s) return; e.preventDefault(); remember(); move(i, (i < 0 ? patch[4] : angleOf(i)) + s / 72); if (i < 0 && S.page === 1) drawControls(); drawMap(); };
const bars = [0, 1].map(() => { const c = el('span'); c.append(...Array.from({ length: 10 }, () => el('i'))); $('meter').append(c); return [...c.children]; }), level = [0, 0];
function drawMeter() { bars.forEach((c, k) => { const n = level[k] < .001 ? 0 : clamp(Math.round(10 + 20 * Math.log10(level[k]) / 4.5), 0, 10); c.forEach((b, i) => b.classList.toggle('on', 9 - i < n)); }); }
function display(d) {
  if (d === 'ready') return; shown = d; for (const k of [0, 1]) level[k] = Math.max(d[k], level[k] * .88);
  if (!display.pending) { display.pending = true; requestAnimationFrame(() => { display.pending = false; drawMeter(); if (S.running && !still.matches) drawMap(); }); }
}

//--- Keyboard. Plates and pads are held by fingers, by computer keys, or by the Hold switches
const pads = $('pads'), plates = $('plates'), touching = new Map(), latched = new Set(), sounding = new Set(), padsDown = new Set(); let bend = 0, played = 0;   // played: plates held by MIDI, one bit each
function flag(k) { return patch[key(k)] > .5; }
function drawKeyboard() {
  for (const b of document.querySelectorAll('[data-sw]')) b.ariaPressed = flag(b.dataset.sw);
  const oct = Math.round(patch[key('octave')]); $('octDown').disabled = oct <= -2; $('octUp').disabled = oct >= 2;
  const plate = (label, value) => { const b = el('button', 'gd-plate'); b.type = 'button'; b.append(el('b', '', label)); if (value) b.append(el('span', '', value)); return b; };
  pads.replaceChildren(...Array.from({ length: DRONES }, (_, i) => { const b = explain(plate(NAMES[i]), BUTTON_HELP.pad); b.dataset.pad = i; return b; }));
  plates.replaceChildren(...patch.slice(KEY_BASE, KEY_BASE + PLATES).map((v, i) => { const on = patch[KEY_BASE + 12 + i] > .5, b = explain(plate(String(i + 1), fmt(KEYS.pitch, v + 12 * oct)), BUTTON_HELP.plate); b.classList.toggle('off', !on); b.dataset.plate = i; b.ariaLabel = `Plate ${i + 1}, ${fmt(KEYS.pitch, v + 12 * oct)}${on ? '' : ', off'}`; return b; }));
  lights(); drawBend();
}
function lights() {
  for (const b of pads.children) { const i = +b.dataset.pad, on = padsDown.has(i) || (flag('holdDrones') && patch[base(i)] > .5); b.ariaPressed = on; b.ariaLabel = `Drone ${NAMES[i]}`; }
  for (const b of plates.children) { const i = +b.dataset.plate; b.ariaPressed = sounding.has(i) || (played >> i & 1 && patch[KEY_BASE + 12 + i] > .5) ? 'true' : 'false'; }
  mark();
  print.refresh();
}
// Compares what should sound with what does, and sends only the difference
function sync(press = .7) {
  const want = new Set(latched), pad = new Set(); for (const t of touching.values()) { if (t.kind === 'plate' && !t.latch) want.add(t.i); if (t.kind === 'pad' && !t.latch) pad.add(t.i); }
  for (const i of [...want]) if (patch[KEY_BASE + 12 + i] < .5) want.delete(i);
  for (const i of sounding) if (!want.has(i)) { sounding.delete(i); send({ t: 'key', i, on: false }); }
  for (const i of want) if (!sounding.has(i)) { sounding.add(i); send({ t: 'key', i, on: true, v: press }); }
  for (const i of padsDown) if (!pad.has(i)) { padsDown.delete(i); send({ t: 'pad', i, on: false }); }
  for (const i of pad) if (!padsDown.has(i)) { padsDown.add(i); send({ t: 'pad', i, on: true }); }
  if (host) { const mask = [...latched].reduce((m, i) => m | 1 << i, 0); if (mask !== sync.mask) emit({ t: 'latched', mask: sync.mask = mask }); }
  lights();
}
async function press(id, kind, i, v = .7) {
  if (kind === 'pad' && flag('holdDrones')) {
    touching.set(id, { kind, i, latch: true }); remember();
    const on = patch[base(i)] > .5; setValue(base(i), on && S.running ? 0 : 1); if (!S.running) toggle(); showDrone(i); return lights();
  }
  const latch = kind === 'plate' && flag('holdNotes'); touching.set(id, { kind, i, latch });
  if (latch && patch[KEY_BASE + 12 + i] > .5) { if (latched.has(i)) latched.delete(i); else latched.add(i); }
  if (kind === 'pad') showDrone(i);
  await start().catch(e => { console.error(e); $('status').textContent = 'Sound could not start in this browser.'; }); sync(v);
}
function lift(id) { if (touching.delete(id)) sync(); }
function releaseAll() { touching.clear(); latched.clear(); sync(); if (host) emit({ t: 'release' }); if (bend && !flag('bendStays')) setBend(0); }
const under = e => { const b = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-plate],[data-pad]'); if (!b) return null; const r = b.getBoundingClientRect(); return { kind: b.dataset.pad ? 'pad' : 'plate', i: +(b.dataset.pad ?? b.dataset.plate), v: clamp(.1 + (e.clientY - r.top) / r.height * .95, .1, 1) }; };
for (const box of [pads, plates]) {
  box.onpointerdown = e => { const u = under(e); if (!u || e.button) return; e.preventDefault(); box.setPointerCapture(e.pointerId); press(e.pointerId, u.kind, u.i, u.v); };
  box.onpointermove = e => { const t = touching.get(e.pointerId); if (!t) return; const u = under(e); if (!u || u.kind !== t.kind) return; if (u.i !== t.i && !t.latch) { t.i = u.i; sync(u.v); } else if (u.i === t.i && t.kind === 'plate' && sounding.has(t.i)) send({ t: 'key', i: t.i, on: true, v: u.v }); };
  box.onpointerup = box.onpointercancel = e => lift(e.pointerId);
  box.onkeydown = e => { const b = e.target.closest('[data-plate],[data-pad]'); if (!b || e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault(); press('focus', b.dataset.pad ? 'pad' : 'plate', +(b.dataset.pad ?? b.dataset.plate)); };
  box.onkeyup = e => { if (e.key === 'Enter' || e.key === ' ') lift('focus'); };
}
pads.onpointerover = e => { const b = e.target.closest('[data-pad]'); if (b) { over = +b.dataset.pad; mark(); } };
map.onpointerleave = pads.onpointerleave = () => { over = -1; mark(); };
const CODES = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight'];
addEventListener('keydown', e => { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || $('about-lunar').open || e.target.tagName === 'SELECT') return; const n = CODES.indexOf(e.code), d = /^Digit[1-6]$/.test(e.code) ? +e.code[5] - 1 : -1; if (n < 0 && d < 0) return; e.preventDefault(); press(e.code, d < 0 ? 'plate' : 'pad', d < 0 ? n : d); });
addEventListener('keyup', e => lift(e.code)); addEventListener('blur', () => { touching.clear(); sync(); });

const strip = $('bend');
function setBend(v) { bend = Math.abs(v) < .02 ? 0 : clamp(v, -1, 1); send({ t: 'bend', v: bend }); drawBend(); }
function drawBend() { const st = bend * patch[key('bendRange')], t = (st > 0 ? '+' : '') + st.toFixed(2) + ' st'; strip.style.setProperty('--p', (bend + 1) / 2); print.update(); strip.querySelector('span').textContent = strip.ariaValueText = t; strip.ariaValueNow = Math.round(bend * 100); }
const bendAt = e => { const r = strip.getBoundingClientRect(); setBend((e.clientX - r.left - r.width / 2) / (r.width / 2 - 18)); };
strip.onpointerdown = e => { if (e.button) return; e.preventDefault(); strip.setPointerCapture(e.pointerId); bendAt(e); }; strip.onpointermove = e => { if (strip.hasPointerCapture(e.pointerId)) bendAt(e); };
strip.onpointerup = strip.onpointercancel = () => { if (!flag('bendStays')) setBend(0); }; strip.ondblclick = () => setBend(0);
strip.onkeydown = e => { const s = { ArrowRight: .1, ArrowUp: .1, ArrowLeft: -.1, ArrowDown: -.1 }[e.key]; if (s) { e.preventDefault(); setBend(bend + s); } else if (e.key === 'Home') setBend(0); }; strip.onkeyup = strip.onblur = () => { if (!flag('bendStays') && bend) setBend(0); };

function settle() { if (!flag('holdNotes')) latched.clear(); if (!flag('bendStays') && bend) setBend(0); sync(); }
function afterKnob(i) { if (i === key('bendRange')) drawBend(); else if (i >= KEY_BASE && i < KEY_BASE + PLATES) { $('scale').value = ''; drawKeyboard(); } }
for (const b of document.querySelectorAll('[data-sw]')) b.onclick = () => { const k = b.dataset.sw; remember(); setValue(key(k), flag(k) ? 0 : 1); b.ariaPressed = flag(k); settle(); };
for (const [id, d] of [['octDown', -1], ['octUp', 1]]) $(id).onclick = () => { remember(); setValue(key('octave'), clamp(Math.round(patch[key('octave')]) + d, -2, 2)); drawKeyboard(); };
$('release').onclick = releaseAll;

//--- Page
async function copyPatch() { const text = JSON.stringify({ instrument: 'Lunar', preset: PRESETS[S.preset].name, values: plain(patch) }); try { await navigator.clipboard.writeText(text); $('status').textContent = 'Patch copied'; } catch { $('status').textContent = 'Copy was blocked'; } setTimeout(() => { $('status').textContent = ''; }, 2500); }
$('info').onclick = () => $('about-lunar').showModal(); $('close').onclick = () => $('about-lunar').close(); $('profile').onclick = e => { if (host) { e.preventDefault(); emit({ t: 'profile' }); } }; $('about-lunar').onclick = e => { if (e.target === e.currentTarget) e.currentTarget.close(); };
PAGES.forEach(([name], i) => { const b = cap(name, i === 0); b.onclick = () => { S.page = i; drawControls(); }; explain(b, PAGE_HELP[i]); $('tabs').append(b); });
$('go').querySelector('path').setAttribute('d', ICON.play);
for (const id of ['prev', 'next', 'go', 'core', 'meter', 'info', 'undo', 'reset', 'octDown', 'octUp', 'release', 'bend', 'sun']) explain($(id), BUTTON_HELP[id]);
explain($('preset').parentNode, BUTTON_HELP.preset); for (const b of document.querySelectorAll('[data-sw]')) explain(b, HELP.keys[b.dataset.sw]);
for (let i = 0; i < DRONES; i++) explain($('body' + i), BUTTON_HELP[i < SWARMS ? 'swarmBody' : 'machineBody']);
function draw() { drawControls(); drawMap(); drawKeyboard(); settle(); }
PRESETS.forEach((p, i) => $('preset').add(new Option(p.name, i)));
$('preset').onchange = e => loadPreset(+e.target.value); $('prev').onclick = () => loadPreset(S.preset - 1); $('next').onclick = () => loadPreset(S.preset + 1); $('go').onclick = toggle;
$('undo').onclick = () => { const v = undo.pop(); if (!v) return; [S.preset, patch] = v; showPreset(); $('undo').disabled = !undo.length; sendPatch(false); changed(); draw(); };
$('reset').onclick = () => { remember(); patch = original(); delete edits[S.preset]; save(); sendPatch(true); draw(); };

//--- Plugin
// The host sends { hello } once, then { set: [index, value, ...], preset, running, midi, display } whenever something moves
function fromHost(m) {
  if (m.hello) { Object.assign(S, { preset: clamp(m.preset, 0, PRESETS.length - 1), running: m.running }); patch = m.values; for (let i = 0; i < PLATES; i++) if (m.latched >> i & 1) { latched.add(i); sounding.add(i); } sync.mask = m.latched; bend = m.bend; played = m.midi || 0; showPreset(); showRunning(); drawControls(); drawMap(); drawKeyboard(); return; }
  if (!patch) return;
  if (m.preset !== undefined) { S.preset = clamp(m.preset, 0, PRESETS.length - 1); showPreset(); }
  if (m.running !== undefined) { S.running = m.running; if (!S.running) { touching.clear(); latched.clear(); sync(); } showRunning(); }
  if (m.set) {
    let keys = false, tuning = false; for (let k = 0; k < m.set.length; k += 2) { const i = m.set[k]; patch[i] = m.set[k + 1]; live.get(i)?.(); if (i >= KEY_BASE) keys = true; if (i >= KEY_BASE && i < KEY_BASE + PLATES) tuning = true; }
    if (tuning && S.page === 4) $('scale').value = scaleName(); if (keys) { drawKeyboard(); settle(); } else lights(); drawMap();
  }
  if (m.midi !== undefined) { played = m.midi; lights(); }
  if (m.display) display(m.display);
}
// The panel is drawn for 1210 by 834 and scaled to the plugin window; small windows get the stacked layout instead
function fit() { const s = Math.min(innerWidth / 1210, innerHeight / 834), on = s >= .55, x = $('shell').style; document.documentElement.classList.toggle('fitted', on); x.transform = on ? `scale(${s})` : ''; x.width = on ? innerWidth / s + 'px' : ''; }
if (host) { document.documentElement.classList.add('plugin'); addEventListener('resize', fit); fit(); host.addEventListener('lunar', fromHost); emit({ t: 'hello' }); } else loadPreset(S.preset);
}
