{
const $ = id => document.getElementById(id), KEY = 'lunar-1', NAMES = 'ABCDEF';
let store = {}; try { store = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
const edits = store.edits || {}, S = { preset: Math.min(store.preset | 0, PRESETS.length - 1), drone: 0, running: false };
let patch, undo = [], shown = null, saveTimer;

//--- Patch
const plain = v => v.map(x => +x.toFixed(5)), original = () => plain(expandPreset(PRESETS[S.preset])), base = i => DRONE_BASE + i * DRONE_STRIDE;
const valid = v => Array.isArray(v) && v.length === PARAMS && v.every(Number.isFinite);
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify({ preset: S.preset, edits })); } catch {} }, 300); }
function changed() { edits[S.preset] = plain(patch); save(); }
function remember() { undo.push([...patch]); if (undo.length > 100) undo.shift(); $('undo').disabled = false; }
function setValue(i, v) { patch[i] = v; send({ t: 'param', i, v }); changed(); }
function sendPatch(place) { send({ t: 'preset', values: patch, glide: S.running, place }); }
function loadPreset(i) {
  S.preset = (i + PRESETS.length) % PRESETS.length; const old = edits[S.preset]; if (Array.isArray(old) && old.length === KEY_BASE) edits[S.preset] = [...old, ...keyDefaults(PRESETS[S.preset])];
  patch = valid(edits[S.preset]) ? [...edits[S.preset]] : original();
  undo = []; $('undo').disabled = true; $('preset').value = S.preset; $('about').textContent = PRESETS[S.preset].about; sendPatch(true); save(); draw();
}

//--- Sound
let ctx, node, engine, started;
const send = m => { if (node) node.port.postMessage(m); else if (engine) engine.send(m); };
function start() {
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
async function toggle() {
  S.running = !S.running; const on = S.running; if (!on) releaseAll(); $('go').textContent = on ? 'Stop' : 'Start'; $('go').ariaPressed = on; drawMap();
  try { await start(); send({ t: 'run', on: S.running }); } catch (e) { console.error(e); $('status').textContent = 'Sound could not start in this browser.'; }
}

//--- Knobs
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function fmt(d, v) {
  const f = d[5], sign = v > 0 ? '+' : '';
  if (f === 's') return v < 1 ? Math.round(v * 1000) + ' ms' : v < 120 ? v.toFixed(v < 10 ? 1 : 0) + ' s' : (v / 60).toFixed(1) + ' min';
  if (f === 'hz') { const h = 25 * 640 ** v; return h < 1000 ? Math.round(h) + ' Hz' : (h / 1000).toFixed(1) + ' kHz'; }
  if (f === 'rate') return v < 1 ? (1 / v).toFixed(1) + ' s' : v.toFixed(v < 10 ? 1 : 0) + ' Hz';
  if (f === 'oct') return sign + Math.round(v); if (f === 'st') return sign + v.toFixed(2); if (f === 'x') return v.toFixed(2) + '×'; if (f === 'deg') return Math.round(v * 360) % 360 + '°';
  if (f === 'note') { const n = Math.round(v), c = Math.round((v - n) * 100); return NOTES[n % 12] + (Math.floor(n / 12) - 1) + (c ? (c > 0 ? '+' : '') + c : ''); }
  if (f === 'pan') return Math.abs(v) < .01 ? 'centre' : Math.round(Math.abs(v) * 100) + (v < 0 ? ' L' : ' R');
  return (d[2] < 0 ? sign : '') + Math.round(v * 100);
}
const log = d => d[2] > 0 && d[5] !== 'note', to01 = (d, v) => log(d) ? Math.log(v / d[2]) / Math.log(d[3] / d[2]) : (v - d[2]) / (d[3] - d[2]);
const from01 = (d, x) => { x = clamp(x, 0, 1); return log(d) ? d[2] * (d[3] / d[2]) ** x : d[2] + (d[3] - d[2]) * x; };
const arc = (a, b, r = 25) => { const q = t => { const g = (t * 270 - 225) * Math.PI / 180; return [(29 + r * Math.cos(g)).toFixed(2), (29 + r * Math.sin(g)).toFixed(2)]; }; if (b < a) [a, b] = [b, a]; return b - a < .002 ? '' : `M${q(a)}A${r} ${r} 0 ${(b - a) * 270 > 180 ? 1 : 0} 1 ${q(b)}`; };
function knob(d, i, name = d[1]) {
  const k = document.createElement('div'); k.className = 'k'; k.tabIndex = 0; k.setAttribute('role', 'slider'); k.ariaLabel = name; k.ariaValueMin = 0; k.ariaValueMax = 100;
  k.innerHTML = `<svg viewBox="0 0 58 58" aria-hidden="true"><circle class="b" cx="29" cy="29" r="19"/><path class="t" d="${arc(0, 1)}"/><path class="v"/><path class="p"/></svg><b></b><i></i>`; k.querySelector('b').textContent = name;
  const zero = d[2] < 0 ? to01(d, 0) : 0;
  const paint = () => { const v = patch[i], x = to01(d, v), g = (x * 270 - 225) * Math.PI / 180; k.querySelector('.v').setAttribute('d', arc(zero, x)); k.querySelector('.p').setAttribute('d', `M${29 + 8 * Math.cos(g)} ${29 + 8 * Math.sin(g)}L${29 + 18 * Math.cos(g)} ${29 + 18 * Math.sin(g)}`); k.querySelector('i').textContent = k.ariaValueText = fmt(d, v); k.ariaValueNow = Math.round(x * 100); };
  const put = v => { setValue(i, v); paint(); drawMap(); afterKnob(i); };
  let y, x0, moved; k.onpointerdown = e => { if (e.button) return; k.setPointerCapture(e.pointerId); y = e.clientY; x0 = to01(d, patch[i]); moved = false; };
  k.onpointermove = e => { if (y === undefined || e.clientY === y) return; if (!moved) { moved = true; remember(); } x0 = clamp(x0 + (y - e.clientY) / (e.shiftKey ? 4000 : 220), 0, 1); y = e.clientY; put(from01(d, x0)); };
  k.onpointerup = k.onpointercancel = () => { y = undefined; }; k.ondblclick = () => { remember(); put(original()[i]); };
  k.onkeydown = e => { const s = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key]; if (!s) return; e.preventDefault(); remember(); const f = e.shiftKey ? .1 : 1; put(d[5] === 'st' || d[5] === 'note' ? clamp(patch[i] + s * (e.shiftKey ? .01 : 1), d[2], d[3]) : from01(d, to01(d, patch[i]) + s * .01 * f)); };
  paint(); return k;
}
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const knobs = items => { const g = el('div', 'knobs'); g.append(...items); return g; };

function drawDrone() {
  const i = S.drone, b = base(i), swarm = i < SWARMS, set = swarm ? SWARM : MACHINE, K = (k, n) => knob(set[k], b + set[k][0], n), out = [], head = el('div', 'head'), on = el('button', '', patch[b] > .5 ? 'On' : 'Off');
  on.id = 'power'; on.ariaPressed = patch[b] > .5; on.ariaLabel = `Drone ${NAMES[i]}`; on.onclick = () => { remember(); setValue(b, patch[b] > .5 ? 0 : 1); drawDrone(); drawMap(); lights(); $('power').focus(); };
  head.append(el('h2', '', `${NAMES[i]}, ${swarm ? 'swarm' : 'machine'}`), on); out.push(head);
  if (swarm) {
    const o = el('div', 'oscs');
    for (let n = 0; n < 5; n++) { const c = el('div'), m = el('button', '', patch[b + 17 + n] > .5 ? 'On' : 'Mute'); m.id = 'osc' + n; m.ariaPressed = patch[b + 17 + n] > .5; m.ariaLabel = `Oscillator ${n + 1}`; m.onclick = () => { remember(); setValue(b + 17 + n, patch[b + 17 + n] > .5 ? 0 : 1); m.ariaPressed = patch[b + 17 + n] > .5; m.textContent = patch[b + 17 + n] > .5 ? 'On' : 'Mute'; }; c.append(knob(SWARM.tune, b + 12 + n, `Osc ${n + 1}`), m); o.append(c); }
    out.push(o, el('h3', '', 'Sound'), knobs([K('level'), K('note'), K('tone'), K('tension'), K('spread'), K('pan')]));
  } else out.push(knobs([K('rate'), K('fm'), K('fmSlew'), K('steps'), K('am'), K('noise')]), el('h3', '', 'Sound'), knobs([K('level'), K('note'), K('tone'), K('pan')]));
  const two = el('div', 'two'), l = el('div'), r = el('div'); l.append(el('h3', '', 'What the light does'), knobs([K('lightLevel'), K('lightPitch'), K('lightTone')])); r.append(el('h3', '', 'Time'), knobs([K('attack'), K('release'), K('speed')])); two.append(l, r); out.push(two);
  $('drone').replaceChildren(...out);
}
function drawControls() {
  const K = (k, n) => knob(GLOBAL[k], GLOBAL[k][0], n), group = (title, items, cls, mode) => { const s = el('section', cls); s.append(el('h2', '', title)); if (mode) { const d = GLOBAL[mode], m = el('div', 'mode'), c = el('select'); c.id = mode; c.ariaLabel = d[1]; d[5].forEach((t, i) => c.add(new Option(t, i))); c.value = patch[d[0]]; c.onchange = () => { remember(); setValue(d[0], +c.value); }; m.append(c); s.append(m); } s.append(knobs(items)); return s; };
  const N = (k, n) => knob(KEYS[k], key(k), n);
  $('controls').replaceChildren(group('Keyboard sound', ['level', 'shape', 'sub', 'tone', 'attack', 'release', 'touch', 'vibDepth', 'vibRate', 'bendRange', 'glide'].map(k => N(k)), 's12'), group('Whole system', [K('gain'), K('root'), K('period'), K('depth'), K('light'), K('drift')], 's6'), group('Space', [K('space'), K('decay'), K('shimmer'), K('spaceTone')], 's6'),
    group('Left filter', [K('cutL'), K('resL')], '', 'modeL'), group('Right filter', [K('cutR'), K('resR')], '', 'modeR'), group('Filter movement', [K('sweep'), K('sweepTime')]), group('Distortion', [K('drive'), K('driveMix')]));
}

//--- Orbit map: turns run clockwise from the top
const map = $('map'), radius = i => 100 + i * 36, spot = (turn, r) => [320 + r * Math.sin(turn * 2 * Math.PI), 320 - r * Math.cos(turn * 2 * Math.PI)];
const angleOf = i => held?.i === i ? held.turn : S.running && shown ? shown[2 + i] : patch[base(i) + 8];
let held = null;
map.innerHTML = `<circle cx="320" cy="320" r="304" fill="#0b161c"/><path id="day" d="M16 320A304 304 0 0 1 624 320z" fill="#0e4458"/>`
  + Array.from({ length: DRONES }, (_, i) => `<circle cx="320" cy="320" r="${radius(i)}" fill="none" stroke="#fff" stroke-opacity=".22" id="ring${i}"/>`).join('')
  + `<g class="h" id="sun" tabindex="0" role="slider" aria-label="Light direction" aria-valuemin="0" aria-valuemax="359"><circle r="30" fill="transparent"/><path class="f" d="M-34 7L34 7L0 -13z" fill="#35d0f7"/></g>`
  + Array.from({ length: DRONES }, (_, i) => `<g class="h" id="body${i}" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="359"><circle r="24" fill="transparent"/>${i < SWARMS ? '<circle class="f"/>' : '<rect class="f"/>'}<text dy="5">${NAMES[i]}</text></g>`).join('')
  + `<g class="h" id="core" tabindex="0" role="button" style="cursor:pointer"><circle class="f" cx="320" cy="320" r="58" fill="#fff"/><text x="320" y="326" fill="#050a0d" style="font-size:18px"></text></g>`;
function drawMap() {
  const light = patch[4]; $('day').setAttribute('transform', `rotate(${light * 360} 320 320)`); $('sun').setAttribute('transform', `rotate(${light * 360} 320 320) translate(320 9)`); $('sun').ariaValueNow = Math.round(light * 360) % 360;
  $('core').querySelector('text').textContent = S.running ? 'STOP' : 'START'; $('core').ariaLabel = S.running ? 'Stop' : 'Start';
  for (let i = 0; i < DRONES; i++) {
    const g = $('body' + i), f = g.querySelector('.f'), t = g.querySelector('text'), b = base(i), on = patch[b] > .5, a = angleOf(i), c = .5 + .5 * Math.cos((a - light) * 2 * Math.PI), lit = c * c * (3 - 2 * c), r = 13 + 8 * patch[b + 1], [x, y] = spot(a, radius(i)), v = Math.round(28 + 227 * lit);
    g.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`); if (i < SWARMS) f.setAttribute('r', r); else for (const [k, q] of [['x', -r * .9], ['y', -r * .9], ['width', r * 1.8], ['height', r * 1.8]]) f.setAttribute(k, q);
    f.setAttribute('fill', on ? `rgb(${v - 10 * (1 - lit)},${v},${Math.min(255, v + 12)})` : '#0b161c'); f.setAttribute('stroke', i === S.drone ? '#35d0f7' : '#fff'); f.setAttribute('stroke-width', i === S.drone ? 4 : 1.5); f.setAttribute('stroke-dasharray', on ? '' : '3 4');
    t.setAttribute('fill', on && lit > .45 ? '#050a0d' : '#fff'); g.ariaLabel = `Drone ${NAMES[i]}${on ? '' : ', off'}`; g.ariaValueNow = Math.round(a * 360) % 360; $('ring' + i).setAttribute('stroke-opacity', i === S.drone ? .75 : .22);
  }
}
function select(i) { if (S.drone === i) return; S.drone = i; drawDrone(); drawMap(); }
const turnAt = e => { const r = map.getBoundingClientRect(), s = Math.min(r.width, r.height) / 640, x = (e.clientX - r.left - r.width / 2) / s, y = (e.clientY - r.top - r.height / 2) / s; return (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1; };
function move(i, turn) { turn = (turn + 1) % 1; if (i < 0) { setValue(4, turn); } else { setValue(base(i) + 8, turn); send({ t: 'turn', i, v: turn }); } }
map.onpointerdown = e => { const g = e.target.closest('.h'); if (!g || g.id === 'core' || e.button) return; e.preventDefault(); g.focus({ focusVisible: false }); map.setPointerCapture(e.pointerId); const i = g.id === 'sun' ? -1 : +g.id.slice(4); if (i >= 0) select(i); held = { i, turn: i < 0 ? patch[4] : angleOf(i), from: turnAt(e), moved: false }; held.start = held.turn; };
map.onpointermove = e => { if (!held) return; const d = turnAt(e) - held.from; if (!held.moved) { if (Math.abs(d) < .004) return; held.moved = true; remember(); } held.turn = (held.start + d + 2) % 1; move(held.i, held.turn); drawMap(); };
map.onpointerup = map.onpointercancel = () => { if (held?.i === -1 && held.moved) drawControls(); held = null; drawMap(); };
$('core').onclick = toggle; $('core').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } };
map.onkeydown = e => { const g = e.target.closest('.h'); if (!g || g.id === 'core') return; const i = g.id === 'sun' ? -1 : +g.id.slice(4), s = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (i >= 0 && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return select(i); } if (!s) return; e.preventDefault(); remember(); move(i, (i < 0 ? patch[4] : angleOf(i)) + s / 72); if (i < 0) drawControls(); drawMap(); };
function display(d) { if (d === 'ready') return; shown = d; if (!display.pending && S.running) { display.pending = true; requestAnimationFrame(() => { display.pending = false; drawMap(); }); } }

//--- Keyboard. Plates and pads are held by fingers, by computer keys, or by the Hold switches
const pads = $('pads'), plates = $('plates'), touching = new Map(), latched = new Set(), sounding = new Set(), padsDown = new Set(); let bend = 0, tuning = false;
function key(k) { return KEY_BASE + KEYS[k][0]; }
function flag(k) { return patch[key(k)] > .5; }
function drawKeyboard() {
  for (const b of document.querySelectorAll('[data-sw]')) b.ariaPressed = flag(b.dataset.sw);
  $('mode').value = Math.round(patch[key('mode')]); const now = patch.slice(KEY_BASE, KEY_BASE + PLATES), found = Object.keys(SCALES).find(n => SCALES[n].every((x, i) => Math.abs(x - now[i]) < .001)); $('scale').value = found || ''; $('tunePlates').ariaPressed = tuning;
  const oct = Math.round(patch[key('octave')]); $('oct').textContent = `${oct > 0 ? '+' : ''}${oct} oct`; $('octDown').disabled = oct <= -2; $('octUp').disabled = oct >= 2;
  pads.replaceChildren(...Array.from({ length: DRONES }, (_, i) => { const b = el('button', '', NAMES[i]); b.dataset.pad = i; return b; }));
  plates.replaceChildren(...now.map((v, i) => {
    const on = patch[KEY_BASE + 12 + i] > .5;
    if (tuning) { const c = el('div', 'ed'), m = el('button', '', on ? 'On' : 'Off'); m.id = 'plate' + i; m.ariaPressed = on; m.ariaLabel = `Plate ${i + 1}`; m.onclick = () => { remember(); setValue(KEY_BASE + 12 + i, on ? 0 : 1); if (on) { latched.delete(i); sync(); } drawKeyboard(); $('plate' + i).focus(); }; c.append(knob(KEYS.pitch, KEY_BASE + i, String(i + 1)), m); return c; }
    const b = el('button', 'pl' + (on ? '' : ' off'), String(i + 1)); b.dataset.plate = i; b.ariaLabel = `Plate ${i + 1}, ${fmt(KEYS.pitch, v)}${on ? '' : ', off'}`; b.append(el('small', '', fmt(KEYS.pitch, v))); return b; }));
  lights(); drawBend();
}
function lights() {
  for (const b of pads.children) { const i = +b.dataset.pad, on = padsDown.has(i) || (flag('holdDrones') && patch[base(i)] > .5); b.classList.toggle('lit', on); b.ariaPressed = on; b.ariaLabel = `Drone ${NAMES[i]}`; }
  if (!tuning) for (const b of plates.children) { const on = sounding.has(+b.dataset.plate); b.classList.toggle('lit', on); b.ariaPressed = on; }
}
// Compares what should sound with what does, and sends only the difference
function sync(press = .7) {
  const want = new Set(latched), pad = new Set(); for (const t of touching.values()) { if (t.kind === 'plate' && !t.latch) want.add(t.i); if (t.kind === 'pad' && !t.latch) pad.add(t.i); }
  for (const i of [...want]) if (patch[KEY_BASE + 12 + i] < .5) want.delete(i);
  for (const i of sounding) if (!want.has(i)) { sounding.delete(i); send({ t: 'key', i, on: false }); }
  for (const i of want) if (!sounding.has(i)) { sounding.add(i); send({ t: 'key', i, on: true, v: press }); }
  for (const i of padsDown) if (!pad.has(i)) { padsDown.delete(i); send({ t: 'pad', i, on: false }); }
  for (const i of pad) if (!padsDown.has(i)) { padsDown.add(i); send({ t: 'pad', i, on: true }); }
  lights();
}
async function press(id, kind, i, v = .7) {
  if (kind === 'pad' && flag('holdDrones')) {
    touching.set(id, { kind, i, latch: true }); remember();
    const on = patch[base(i)] > .5; setValue(base(i), on && S.running ? 0 : 1); if (!S.running) toggle(); S.drone = i; drawDrone(); drawMap(); return lights();
  }
  const latch = kind === 'plate' && flag('holdNotes'); touching.set(id, { kind, i, latch });
  if (latch && patch[KEY_BASE + 12 + i] > .5) { if (latched.has(i)) latched.delete(i); else latched.add(i); }
  if (kind === 'pad') { S.drone = i; drawDrone(); drawMap(); }
  await start().catch(e => { console.error(e); $('status').textContent = 'Sound could not start in this browser.'; }); sync(v);
}
function lift(id) { if (touching.delete(id)) sync(); }
function releaseAll() { touching.clear(); latched.clear(); sync(); if (bend && !flag('bendStays')) setBend(0); }
const under = e => { const b = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-plate],[data-pad]'); if (!b) return null; const r = b.getBoundingClientRect(); return { kind: b.dataset.pad ? 'pad' : 'plate', i: +(b.dataset.pad ?? b.dataset.plate), v: clamp(.1 + (e.clientY - r.top) / r.height * .95, .1, 1) }; };
for (const box of [pads, plates]) {
  box.onpointerdown = e => { const u = under(e); if (!u || e.button) return; e.preventDefault(); box.setPointerCapture(e.pointerId); press(e.pointerId, u.kind, u.i, u.v); };
  box.onpointermove = e => { const t = touching.get(e.pointerId); if (!t) return; const u = under(e); if (!u || u.kind !== t.kind) return; if (u.i !== t.i && !t.latch) { t.i = u.i; sync(u.v); } else if (u.i === t.i && t.kind === 'plate' && sounding.has(t.i)) send({ t: 'key', i: t.i, on: true, v: u.v }); };
  box.onpointerup = box.onpointercancel = e => lift(e.pointerId);
  box.onkeydown = e => { const b = e.target.closest('[data-plate],[data-pad]'); if (!b || e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault(); press('focus', b.dataset.pad ? 'pad' : 'plate', +(b.dataset.pad ?? b.dataset.plate)); };
  box.onkeyup = e => { if (e.key === 'Enter' || e.key === ' ') lift('focus'); };
}
const CODES = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight'];
addEventListener('keydown', e => { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || $('about-lunar').open || e.target.tagName === 'SELECT') return; const n = CODES.indexOf(e.code), d = /^Digit[1-6]$/.test(e.code) ? +e.code[5] - 1 : -1; if (n < 0 && d < 0) return; e.preventDefault(); press(e.code, d < 0 ? 'plate' : 'pad', d < 0 ? n : d); });
addEventListener('keyup', e => lift(e.code)); addEventListener('blur', () => { touching.clear(); sync(); });

const strip = $('bend');
function setBend(v) { bend = Math.abs(v) < .02 ? 0 : clamp(v, -1, 1); send({ t: 'bend', v: bend }); drawBend(); }
function drawBend() { const st = bend * patch[key('bendRange')], t = (st > 0 ? '+' : '') + st.toFixed(2) + ' st'; strip.querySelector('i').style.left = `calc(${50 + bend * 50}% - ${bend * 18}px)`; strip.querySelector('b').textContent = strip.ariaValueText = t; strip.ariaValueNow = Math.round(bend * 100); }
const bendAt = e => { const r = strip.getBoundingClientRect(); setBend((e.clientX - r.left - r.width / 2) / (r.width / 2 - 18)); };
strip.onpointerdown = e => { if (e.button) return; e.preventDefault(); strip.setPointerCapture(e.pointerId); bendAt(e); }; strip.onpointermove = e => { if (strip.hasPointerCapture(e.pointerId)) bendAt(e); };
strip.onpointerup = strip.onpointercancel = () => { if (!flag('bendStays')) setBend(0); }; strip.ondblclick = () => setBend(0);
strip.onkeydown = e => { const s = { ArrowRight: .1, ArrowUp: .1, ArrowLeft: -.1, ArrowDown: -.1 }[e.key]; if (s) { e.preventDefault(); setBend(bend + s); } else if (e.key === 'Home') setBend(0); }; strip.onkeyup = strip.onblur = () => { if (!flag('bendStays') && bend) setBend(0); };

function settle() { if (!flag('holdNotes')) latched.clear(); if (!flag('bendStays') && bend) setBend(0); sync(); }
function afterKnob(i) { if (i === key('bendRange')) drawBend(); else if (i >= KEY_BASE && i < KEY_BASE + PLATES) $('scale').value = ''; }
for (const b of document.querySelectorAll('[data-sw]')) b.onclick = () => { const k = b.dataset.sw; remember(); setValue(key(k), flag(k) ? 0 : 1); b.ariaPressed = flag(k); settle(); };
KEYS.mode[5].forEach((t, i) => $('mode').add(new Option(t, i))); $('scale').add(new Option('Own tuning', '')); for (const n of Object.keys(SCALES)) $('scale').add(new Option(n, n));
$('mode').onchange = () => { remember(); setValue(key('mode'), +$('mode').value); };
$('scale').onchange = () => { const s = SCALES[$('scale').value]; if (!s) return drawKeyboard(); remember(); s.forEach((v, i) => setValue(KEY_BASE + i, v)); drawKeyboard(); };
for (const [id, d] of [['octDown', -1], ['octUp', 1]]) $(id).onclick = () => { remember(); setValue(key('octave'), clamp(Math.round(patch[key('octave')]) + d, -2, 2)); drawKeyboard(); };
$('tunePlates').onclick = () => { tuning = !tuning; drawKeyboard(); }; $('release').onclick = releaseAll;

//--- Page
$('info').onclick = () => $('about-lunar').showModal(); $('close').onclick = () => $('about-lunar').close(); $('about-lunar').onclick = e => { if (e.target === e.currentTarget) e.currentTarget.close(); };
function draw() { drawDrone(); drawControls(); drawMap(); drawKeyboard(); settle(); }
PRESETS.forEach((p, i) => $('preset').add(new Option(p.name, i)));
$('preset').onchange = e => loadPreset(+e.target.value); $('prev').onclick = () => loadPreset(S.preset - 1); $('next').onclick = () => loadPreset(S.preset + 1); $('go').onclick = toggle;
$('undo').onclick = () => { const v = undo.pop(); if (!v) return; patch = v; $('undo').disabled = !undo.length; sendPatch(false); changed(); draw(); };
$('reset').onclick = () => { remember(); patch = original(); delete edits[S.preset]; save(); sendPatch(true); draw(); };
$('copy').onclick = async () => { const text = JSON.stringify({ instrument: 'Lunar', preset: PRESETS[S.preset].name, values: plain(patch) }); try { await navigator.clipboard.writeText(text); $('status').textContent = 'Patch copied'; } catch { $('status').textContent = 'Copy was blocked'; } setTimeout(() => { $('status').textContent = ''; }, 2500); };
loadPreset(S.preset);
}
