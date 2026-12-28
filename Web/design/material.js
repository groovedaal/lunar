/* @ds-bundle: {"format":4,"namespace":"Groovedaal","components":[{"name":"Tonework"},{"name":"Warpsynth"},{"name":"Lunar"},{"name":"Directions"},{"name":"Header"},{"name":"InfoPanel"},{"name":"Section"},{"name":"Knob"},{"name":"Fader"},{"name":"Button"},{"name":"Segmented"},{"name":"Select"},{"name":"Meter"},{"name":"Steps"},{"name":"Pads"},{"name":"Plates"},{"name":"Keys"},{"name":"Bend"},{"name":"DotText"},{"name":"DotWave"},{"name":"Envelope"},{"name":"Orbit"},{"name":"Mark"},{"name":"Textures"}]} */
(() => {
'use strict';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const add = (parent, ...kids) => { kids.flat().forEach(k => k && parent.append(k)); return parent; };
const box = (cls, ...kids) => add(el(`<div class="${cls}"></div>`), ...kids);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const still = matchMedia('(prefers-reduced-motion: reduce)');
const emit = (node, detail) => node.dispatchEvent(new CustomEvent('gd-change', { detail, bubbles: true }));

/* Marks: one basic form per instrument */
const FORMS = {
  tonework: '<rect class="f" x="12" y="12" width="24" height="24"/>',
  warpsynth: '<path class="f" d="M24 10 39 37H9z"/>',
  lunar: '<circle class="f" cx="24" cy="24" r="13.500"/>'
};
const Mark = ({ instrument = 'tonework', size = 48 } = {}) =>
  el(`<svg class="gd-mark" data-instrument="${esc(instrument)}" width="${+size}" height="${+size}" viewBox="0 0 48 48" role="img" aria-label="${esc(instrument.toUpperCase())}"><path class="g" d="M0 0h48v48H0z"/>${FORMS[instrument] || FORMS.tonework}</svg>`);

/* 5x7 dot matrix, one number per column, lowest bit on top */
const GLYPHS = {};
'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -.#'.split('').forEach((c, i) => GLYPHS[c] = [[126,9,9,9,126],[127,73,73,73,54],[62,65,65,65,34],[127,65,65,65,62],[127,73,73,73,65],[127,9,9,9,1],[62,65,73,73,58],[127,8,8,8,127],[0,65,127,65,0],[32,64,65,63,1],[127,8,20,34,65],[127,64,64,64,64],[127,2,12,2,127],[127,4,8,16,127],[62,65,65,65,62],[127,9,9,9,6],[62,65,81,33,94],[127,9,25,41,70],[38,73,73,73,50],[1,1,127,1,1],[63,64,64,64,63],[31,32,64,32,31],[63,64,56,64,63],[99,20,8,20,99],[7,8,112,8,7],[97,81,73,69,67],[62,81,73,69,62],[0,66,127,64,0],[66,97,81,73,70],[33,65,69,75,49],[24,20,18,127,16],[39,69,69,69,57],[60,74,73,73,48],[1,113,9,5,3],[54,73,73,73,54],[6,73,73,41,30],[0,0,0,0,0],[8,8,8,8,8],[0,96,96,0,0],[20,127,20,127,20]][i]);
const DotText = ({ text = '', dot = 4 } = {}) => {
  const chars = [...text.toUpperCase()], w = Math.max(1, chars.length * 6 - 1);
  let on = '', off = '';
  for (let x = 0; x < w; x++) for (let y = 0; y < 7; y++) {
    const col = (GLYPHS[chars[Math.floor(x / 6)]] || GLYPHS['-'])[x % 6] || 0, c = `M${x + .1} ${y + .5}a.4.4 0 1 0 .8 0a.4.4 0 1 0-.8 0`;
    if (col >> y & 1) on += c; else off += c;
  }
  return el(`<svg class="gd-dots" width="${w * dot}" height="${7 * dot}" viewBox="0 0 ${w} 7" role="img" aria-label="${esc(text)}"><path class="off" d="${off}"/><path class="on" d="${on}"/></svg>`);
};
const DotWave = ({ levels = [], rows = 15 } = {}) => {
  const n = levels.length, mid = (rows - 1) / 2; let on = '', off = '';
  levels.forEach((l, x) => { for (let y = 0; y < rows; y++) { const c = `M${x + .16} ${y + .5}a.34.34 0 1 0 .68 0a.34.34 0 1 0-.68 0`; if (Math.abs(y - mid) <= l * mid) on += c; else off += c; } });
  return Object.assign(el(`<svg class="gd-dots gd-wave" viewBox="0 0 ${n} ${rows}" aria-hidden="true"><path class="off" d="${off}"/><path class="on" d="${on}"/></svg>`), { gdLevels: levels });
};

/* Halftone: the printed surface of the directions that set --halftone ("on", for Halftone).
   One canvas per .gd. JavaScript keeps a small grid of tones, one sample every 4px: how much ink each knob, wave, envelope or lit control asks for.
   A fragment shader prints that grid as round dots on a 45 degree screen, which melt together as they grow. The canvas lies over everything and
   inverts what it covers, so words stay readable. It is drawn when something changes; only a playing instrument keeps it running. */
const CELL = 4, INKED = '.gd-button:not(.quiet),.gd-step,.gd-plate,.gd-pad,.gd-bend,.gd-knob';
const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D tones; uniform vec2 size, span; uniform float dpr; uniform vec3 ink, second; uniform vec4 hand; out vec4 color;
const mat2 TURN = mat2(.70710678, -.70710678, .70710678, .70710678); const float PITCH = 4.6;
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / dpr, q = TURN * p / PITCH, b = floor(q); float sum = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = b + vec2(i, j) + .5; float t = texture(tones, c * TURN * PITCH / span).r;
    if (t > .012) sum += exp(-14. * (length(q - c) - .76 * pow(t, .56)));
  }
  float a = sum > 0. ? smoothstep(.5, -.5, -log(sum) / 14. * PITCH * dpr) : 0.;
  // the control under the hand prints in the second ink
  bool held = p.x > hand.x && p.y > hand.y && p.x < hand.z && p.y < hand.w;
  color = vec4((held ? second : ink) * a, a);
}`;
const smooth = v => { const x = clamp(v, 0, 1); return x * x * (3 - 2 * x); };
const Halftone = root => {
  if (root.gdHalftone) return root.gdHalftone;
  const canvas = el('<canvas class="gd-halftone" aria-hidden="true"></canvas>');
  let gl, uni, on = false, W = 0, H = 0, tone, bytes, dpr = 1, k = 1, o, parts = [], shows = [], due = 0, frame = 0, playing = false, hot = null, held = null, ink = [1, 1, 1], second = [1, 1, 1];
  const start = () => {
    gl = canvas.getContext('webgl2', { alpha: true, antialias: false }); if (!gl) return false; const p = gl.createProgram();
    [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].forEach(([type, code]) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s); }); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('Groovedaal halftone:', gl.getProgramInfoLog(p)); gl = null; return false; }
    gl.useProgram(p); uni = Object.fromEntries(['size', 'span', 'dpr', 'ink', 'second', 'hand'].map(n => [n, gl.getUniformLocation(p, n)])); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([n, v]) => gl.texParameteri(gl.TEXTURE_2D, n, v)); return true;
  };
  const place = n => { const r = n.getBoundingClientRect(); return { n, x: (r.left - o.left) / k, y: (r.top - o.top) / k, w: r.width / k, h: r.height / k }; };
  const measure = () => {
    const w = root.offsetWidth, h = root.offsetHeight; if (!w || !h) return false; o = root.getBoundingClientRect(); k = o.width / w || 1; dpr = clamp(devicePixelRatio * k, 1, 2.5);
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    W = Math.ceil(w / CELL) + 1; H = Math.ceil(h / CELL) + 1; if (tone?.length !== W * H) { tone = new Float32Array(W * H); bytes = new Uint8Array(W * H * 4); }
    const list = css => [...root.querySelectorAll(css)].filter(n => !n.closest('dialog')); parts = list(INKED).map(n => ({ ...place(n.querySelector('.dial') || n), n })); shows = list('.gd-env,.gd-orbit,.gd-wave,.gd-seg.tabs,.gd-print').map(place); return true;
  };
  const fill = (x0, y0, x1, y1, f) => {
    const i0 = Math.max(0, Math.floor(x0 / CELL)), i1 = Math.min(W - 1, Math.ceil(x1 / CELL)), j1 = Math.min(H - 1, Math.ceil(y1 / CELL));
    for (let j = Math.max(0, Math.floor(y0 / CELL)); j <= j1; j++) for (let i = i0; i <= i1; i++) { const v = f((i + .5) * CELL, (j + .5) * CELL), n = j * W + i; if (v > tone[n]) tone[n] = v; }
  };
  /* A lit control bleeds a little ink over its edge */
  const bleed = ({ n, x, y, w, h }) => { if (n.getAttribute('aria-pressed') !== 'true' && !n.matches('.now') && n !== held) return; fill(x - 7, y - 7, x + w + 7, y + h + 7, (cx, cy) => { const d = Math.hypot(Math.max(x - cx, cx - x - w, 0), Math.max(y - cy, cy - y - h, 0)); return d > 0 && d < 7 ? .34 * (1 - d / 7) ** 1.6 : 0; }); };
  /* A knob is a ball, lit on the side where it points; in the hand it is solid */
  const ball = ({ n, x, y, w }) => {
    const a = (n.gdTurn ?? (parseFloat(n.querySelector('.rot')?.style.transform.slice(7)) || 0)) * Math.PI / 180, ux = Math.sin(a), uy = -Math.cos(a), R = w * .325, X = x + w / 2, Y = y + w / 2, dim = n.hasAttribute('aria-disabled') ? .35 : 1;
    fill(X - R, Y - R, X + R, Y + R, (cx, cy) => {
      const dx = cx - X, dy = cy - Y, r = Math.hypot(dx, dy), rim = smooth((R - r) / 2.5 + .35); if (r > R) return 0; if (n === held) return .97 * rim;
      const along = dx * ux + dy * uy, cut = along > 0 ? smooth(1.8 - Math.abs(dx * uy - dy * ux) / 5) * .97 : 0;
      return dim * rim * Math.max(cut, Math.min(.97, (.05 + .8 * ((1 + (r ? along / r : 0)) / 2) ** 1.7) * (.35 + .65 * smooth(r / R * 1.3))));
    });
  };
  const trail = ({ n, x, y, w, h }) => {
    const across = !n.matches('.v'), p = +(n.style.getPropertyValue('--p') || .5), pos = q => across ? x + 21 + q * (w - 42) : y + 16 + (1 - q) * (h - 62), a = pos(.5), b = pos(p); if (Math.abs(b - a) < 4) return;
    fill(x + 10, y + 10, x + w - 10, y + h - 10, (cx, cy) => { const at = across ? cx : cy, u = (at - a) / (b - a); return u > 0 && u < 1 && Math.abs(at - b) > (across ? 20 : 15) ? (.12 + .7 * u) * (across ? smooth((cx - x - 52) / 12) : smooth((y + h - 28 - cy) / 8)) : 0; });
  };
  const picture = ({ n, x, y, w, h }) => {
    // any element can bring its own picture: gdTone(x, y, width, height) returns the ink, 0 to 1, at a point inside it
    if (n.gdTone) fill(x, y, x + w, y + h, (cx, cy) => cx < x || cy < y || cx > x + w || cy > y + h ? 0 : clamp(n.gdTone(cx - x, cy - y, w, h), 0, .97));
    else if (n.matches('.gd-print')) return;
    else if (n.matches('.gd-wave')) {
      const l = n.gdLevels || [], m = l.length - 1, Y = y + h / 2;
      fill(x, y, x + w, y + h, (cx, cy) => { const u = clamp((cx - x) / w, 0, 1) * m, i = Math.floor(u), v = Math.min(1, l[i] + ((l[i + 1] ?? l[i]) - l[i]) * (u - i)), d = Math.abs(cy - Y) / (h / 2); return d < v ? .2 + .76 * (1 - d / v) ** .8 : Math.abs(cy - Y) < CELL * .75 ? .5 : 0; });
    } else if (n.matches('.gd-env')) {
      const c = n.gdCurve?.(); if (!c) return; const f = w / c.width, top = y + 8 * f, floor = top + c.height * f, pts = c.points.map(([a, l]) => [x + a * f, top + (1 - l) * c.height * f]);
      fill(x, y, x + w, floor, (cx, cy) => { const l = c.at((cx - x) / f); if (l === null) return 0; const v = top + (1 - l) * c.height * f, d = cy - v; if (d < 0) return 0; let clear = 1; for (const [a, b] of pts) clear = Math.min(clear, smooth((Math.max(Math.abs(cx - a), Math.abs(cy - b)) - 7) / 6)); return clear * .97 * (1 - d / Math.max(26, floor - v)) ** 1.25 + .02; });
    } else if (n.matches('.gd-orbit')) {
      const f = w / 480, X = x + 240 * f, Y = y + 240 * f, R = 220 * f, bodies = n.gdBodies?.() || [];
      fill(X - R, Y - R, X + R, Y + R, (cx, cy) => {
        const dy = (cy - Y) / R, r = Math.hypot((cx - X) / R, dy); if (r > 1) return 0; let t = dy >= 0 ? .1 + .62 * dy ** .8 + .22 * r ** 6 : dy > -.02 ? .1 : .34 * r ** 10;
        for (const b of bodies) t *= smooth((Math.hypot(cx - x - b.x * f, cy - y - b.y * f) - 19 * f) / 9); return Math.min(.95, t) * smooth((r * R - 34 * f) / 10);
      });
    } else {
      // the free space beside the page buttons: a crescendo, which swells while the instrument plays
      const end = root.offsetWidth - 16, x0 = x + w + 28, len = end - x0, time = performance.now() / 1000; if (len < 160 || !root.matches('.gd-shell')) return;
      fill(x0, y, end, y + h, (cx, cy) => { const u = (cx - x0) / len, d = Math.abs(cy - y - h / 2) / (h / 2), e = smooth((u - d) * h / 10 + .3); return u < 0 || u > 1 || !e ? 0 : e * clamp((.1 + .72 * u) * (1 - .55 * (d / u) ** 2) * (playing ? 1 + .3 * Math.sin(u * 16 - time * 5) : 1), 0, .95); });
    }
  };
  const draw = () => {
    due = 0; if (!on || !root.isConnected || (!playing || !(frame++ % 24) || !parts.length) && !measure()) return;
    tone.fill(0); shows.forEach(picture); parts.forEach(p => (p.n.matches('.gd-knob') ? ball : p.n.matches('.gd-bend') ? trail : bleed)(p)); for (let i = 0; i < tone.length; i++) bytes[i * 4] = tone[i] * 255;
    const n = held || hot, p = n && parts.find(q => q.n === n), own = p && (!n.closest('.gd-screen') || n === held || n.getAttribute('aria-pressed') === 'true');
    gl.viewport(0, 0, canvas.width, canvas.height); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    gl.uniform2f(uni.size, canvas.width, canvas.height); gl.uniform2f(uni.span, W * CELL, H * CELL); gl.uniform1f(uni.dpr, dpr); gl.uniform3fv(uni.ink, ink); gl.uniform3fv(uni.second, second); own ? gl.uniform4f(uni.hand, p.x - 2, p.y - 2, p.x + p.w + 2, p.y + p.h + 2) : gl.uniform4f(uni.hand, 0, 0, 0, 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3); if (playing && !still.matches) update();
  };
  const update = () => { if (on && !due) due = requestAnimationFrame(draw); };
  const refresh = () => {
    const c = getComputedStyle(root); on = c.getPropertyValue('--halftone').trim() === 'on' && !!(gl || start()); root.classList.toggle('printed', on); if (!on) return canvas.remove(); if (canvas.parentNode !== root) root.append(canvas);
    // the canvas shows the difference with what lies under it, so each ink carries the ground too
    const hex = n => (/^#(..)(..)(..)$/.exec(c.getPropertyValue(n).trim()) || [0, 'ff', 'ff', 'ff']).slice(1).map(v => parseInt(v, 16) / 255), ground = hex('--chassis'), mix = n => hex(n).map((v, i) => Math.min(1, v + ground[i])); ink = mix('--signal'); second = mix('--hover'); frame = 0; update();
  };
  root.addEventListener('pointerover', e => { const n = e.pointerType === 'touch' ? null : e.target.closest(INKED); if (n !== hot) { hot = n; update(); } }); root.addEventListener('pointerleave', () => { hot = null; update(); });
  root.addEventListener('pointerdown', e => { const n = e.target.closest(INKED); if (n && !n.disabled && !n.hasAttribute('aria-disabled')) { held = n; update(); } }); ['pointerup', 'pointercancel'].forEach(t => addEventListener(t, () => { if (held) { held = null; frame = 0; update(); } }));
  ['gd-change', 'gd-move', 'click', 'keyup'].forEach(t => root.addEventListener(t, () => { frame = 0; update(); })); root.addEventListener('gd-play', e => { playing = e.detail.playing; frame = 0; update(); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); on = false; root.classList.remove('printed'); }); canvas.addEventListener('webglcontextrestored', () => { gl = null; refresh(); });
  const seen = new MutationObserver(refresh), watch = { attributes: true, attributeFilter: ['data-theme', 'data-instrument', 'data-tone'] }; new Set([document.documentElement, root, root.parentElement?.closest('[data-theme]')]).forEach(n => n && seen.observe(n, watch));
  new ResizeObserver(() => { frame = 0; update(); }).observe(root); document.fonts?.ready.then(update); refresh(); return root.gdHalftone = { refresh, update };
};
const halftones = () => document.querySelectorAll('.gd').forEach(r => { if (!r.querySelector('.gd')) Halftone(r); });
document.readyState === 'complete' ? requestAnimationFrame(halftones) : addEventListener('load', halftones);
/* Dragging, arrow keys and double-click, shared by every continuous control */
const slide = (node, { get, set, min, max, start, travel = 180, axis = 'y' }) => {
  const span = max - min; let last = null;
  node.addEventListener('pointerdown', e => { last = axis === 'y' ? e.clientY : e.clientX; node.setPointerCapture(e.pointerId); node.focus({ preventScroll: true }); node.classList.add('held'); });
  node.addEventListener('pointermove', e => {
    if (last === null) return;
    const now = axis === 'y' ? e.clientY : e.clientX, d = axis === 'y' ? last - now : now - last;
    last = now; set(clamp(get() + d / (travel * (e.shiftKey ? 8 : 1)) * span, min, max));
  });
  ['pointerup', 'pointercancel'].forEach(t => node.addEventListener(t, () => { last = null; node.classList.remove('held'); }));
  node.addEventListener('dblclick', () => set(start));
  node.addEventListener('keydown', e => {
    const k = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (k) { e.preventDefault(); set(clamp(get() + k * span / (e.shiftKey ? 800 : 100), min, max)); }
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); set(e.key === 'Home' ? min : max); }
  });
};
const show = (v, { unit = '', digits = 0, signed, names }) => names ? names[Math.round(v)] : `${signed && +v.toFixed(digits) > 0 ? '+' : ''}${(+v.toFixed(digits) || 0).toFixed(digits)}${unit ? ' ' + unit : ''}`;

const DOTS = 21;
const Knob = (o = {}) => {
  const { label = 'LEVEL', min = 0, max = 100, value = 50, size = 'm', disabled } = o;
  let ring = '', rays = '';
  // Both scales are drawn; each direction shows dots or rays
  for (let i = 0; i < DOTS; i++) {
    const a = (-135 + 270 * i / (DOTS - 1)) * Math.PI / 180, at = r => `${(50 + r * Math.sin(a)).toFixed(2)} ${(50 - r * Math.cos(a)).toFixed(2)}`, [x, y] = at(45).split(' ');
    ring += `<circle cx="${x}" cy="${y}" r="2.6"/>`; rays += `<path class="ray${i % 5 ? '' : ' far'}" d="M${at(41)}L${at(i % 5 ? 46 : 51)}"/>`;
  }
  const k = el(`<div class="gd-knob ${size}" role="slider" tabindex="${disabled ? -1 : 0}" aria-label="${esc(label)}" aria-valuemin="${min}" aria-valuemax="${max}"${disabled ? ' aria-disabled="true"' : ''}><div class="dial"><svg viewBox="0 0 100 100" aria-hidden="true">${ring}${rays}<path class="arc" d="M18.200 81.800A45 45 0 1 1 81.800 81.800"/><path class="val" pathLength="100" d="M18.200 81.800A45 45 0 1 1 81.800 81.800"/></svg><i class="cap"></i><i class="rot"><u></u></i></div><b>${esc(label)}</b><span></span></div>`);
  const rot = k.querySelector('.rot'), out = k.querySelector('span'), dots = [...k.querySelectorAll('circle')], ticks = [...k.querySelectorAll('.ray')], val = k.querySelector('.val');
  let v = value;
  const set = (next, quiet) => {
    v = next; const n = (v - min) / (max - min), at = n * (DOTS - 1), c = min < 0 && max > 0 ? -min / (max - min) * (DOTS - 1) : 0;
    const turn = -135 + 270 * n; rot.style.transform = `rotate(${turn.toFixed(2)}deg)`;
    k.style.setProperty('--f', Math.round((turn + 360) % 15 / 3) % 5); // which of the five knob pictures: 24 flutes, 3 degrees apart
    [dots, ticks].forEach(l => l.forEach((d, i) => d.classList.toggle('on', i >= Math.min(at, c) - .5 && i <= Math.max(at, c) + .5)));
    val.style.strokeDasharray = `${(Math.abs(at - c) * 5).toFixed(2)} 200`; val.style.strokeDashoffset = (-Math.min(at, c) * 5).toFixed(2); k.gdTurn = turn; 
    out.textContent = show(v, o); k.setAttribute('aria-valuenow', +v.toFixed(3)); k.setAttribute('aria-valuetext', out.textContent);
    if (!quiet) emit(k, { value: v });
  };
  set(v, true); if (!disabled) slide(k, { get: () => v, set, min, max, start: value });
  k.setValue = x => set(clamp(x, min, max), true);
  return k;
};
const Fader = (o = {}) => {
  const { label = 'LEVEL', min = 0, max = 100, value = 70 } = o;
  const f = el(`<div class="gd-fader" role="slider" tabindex="0" aria-orientation="vertical" aria-label="${esc(label)}" aria-valuemin="${min}" aria-valuemax="${max}"><div class="slot"><s></s><i></i></div><b>${esc(label)}</b><span></span></div>`);
  let v = value; const set = (n, quiet) => { v = n; f.style.setProperty('--p', (v - min) / (max - min)); f.querySelector('span').textContent = show(v, o); f.setAttribute('aria-valuenow', +v.toFixed(3)); f.setAttribute('aria-valuetext', show(v, o)); if (!quiet) emit(f, { value: v }); };
  set(v, true); slide(f, { get: () => v, set, min, max, start: value, travel: 132 }); return f;
};

const ICONS = { play: '<path d="M4 2.500v11l9-5.500z"/>', stop: '<path d="M3 3h10v10H3z"/>', prev: '<path d="M10.500 3v10L4 8z"/>', next: '<path d="M5.500 3v10L12 8z"/>', square: '<path d="M3 3h10v10H3z"/>', triangle: '<path d="M8 2.500 14.500 13.500h-13z"/>', circle: '<circle cx="8" cy="8" r="5.500"/>', bars: '<path d="M2 9h3v5H2zM6.500 5.500h3V14h-3zM11 2h3v12h-3z"/>', grid: '<path d="M2 2h5v5H2zM9 2h5v5H9zM2 9h5v5H2zM9 9h5v5H9z"/>', dots: [3, 8, 13].map(x => [3, 8, 13].map(y => `<circle cx="${x}" cy="${y}" r="1.600"/>`).join('')).join(''), info: '<circle cx="8" cy="3.200" r="1.700"/><path d="M6.500 6.500h3V14h-3z"/>' };
const icon = n => ICONS[n] ? `<svg class="ic" viewBox="0 0 16 16" aria-hidden="true">${ICONS[n]}</svg>` : '';
const Button = ({ label = '', icon: ic, on, toggle, kind = 'key', name, disabled } = {}) => {
  const b = el(`<button type="button" class="gd-button ${kind}${label ? '' : ' only'}"${name ? ` aria-label="${esc(name)}"` : ''}${toggle || on !== undefined ? ` aria-pressed="${!!on}"` : ''}${disabled ? ' disabled' : ''}>${icon(ic)}${label ? `<span>${esc(label)}</span>` : ''}</button>`);
  if (toggle) b.addEventListener('click', () => { const p = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', p); emit(b, { value: p }); });
  return b;
};
const Segmented = ({ label = '', options = [], value = 0, tabs } = {}) => {
  const s = el(`<div class="gd-seg${tabs ? ' tabs' : ''}" role="group" aria-label="${esc(label)}"></div>`);
  options.forEach((o, i) => { const b = Button({ ...(typeof o === 'string' ? { label: o } : o), on: i === value }); b.addEventListener('click', () => { [...s.children].forEach(c => c.setAttribute('aria-pressed', c === b)); emit(s, { value: i }); }); s.append(b); });
  return s;
};
const Select = ({ label = '', options = [], value = 0, showLabel } = {}) => {
  const s = el(`<label class="gd-select">${showLabel ? `<b>${esc(label)}</b>` : ''}<select aria-label="${esc(label)}">${options.map((o, i) => `<option${i === value ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`);
  s.addEventListener('change', e => { e.stopPropagation(); emit(s, { value: s.querySelector('select').selectedIndex }); }); return s;
};
const Meter = ({ level = .6, label = 'OUT' } = {}) => {
  const lit = Math.round(clamp(level, 0, 1) * 10);
  return el(`<div class="gd-meter" role="img" aria-label="${esc(label)} level ${Math.round(level * 100)} percent">${[0, 1].map(c => `<span>${Array.from({ length: 10 }, (_, i) => `<i class="${9 - i < lit - c ? 'on' : ''}"></i>`).join('')}</span>`).join('')}</div>`);
};

const Header = ({ instrument = 'tonework', presets = ['Init'], preset = 0, modes, mode = 0, level = .6, version } = {}) => {
  const name = instrument.toUpperCase(), h = el(`<header class="gd-header"><h1>${esc(name)}</h1></header>`);
  h.prepend(Mark({ instrument, size: 64 }));
  const info = Button({ icon: 'info', name: `About ${name}`, kind: 'quiet' });
  const pick = Select({ label: 'Preset', options: presets, value: preset }), sel = pick.querySelector('select');
  const go = d => { sel.selectedIndex = (sel.selectedIndex + d + presets.length) % presets.length; emit(pick, { value: sel.selectedIndex }); };
  const prev = Button({ icon: 'prev', name: 'Previous preset' }), next = Button({ icon: 'next', name: 'Next preset' });
  prev.addEventListener('click', () => go(-1)); next.addEventListener('click', () => go(1));
  h.append(box('preset', prev, pick, next));
  if (modes) h.append(Segmented({ label: 'Source', options: modes, value: mode }));
  const play = Button({ label: 'PLAY', icon: 'play', kind: 'primary', on: false });
  play.addEventListener('click', () => { const p = play.getAttribute('aria-pressed') !== 'true'; play.setAttribute('aria-pressed', p); play.querySelector('span').textContent = p ? 'STOP' : 'PLAY'; play.querySelector('svg').innerHTML = ICONS[p ? 'stop' : 'play']; play.dispatchEvent(new CustomEvent('gd-play', { detail: { playing: p }, bubbles: true })); });
  h.append(box('end', play, Meter({ level }), info));
  info.addEventListener('click', () => { const d = InfoPanel({ instrument, version }); (h.closest('.gd') || document.body).append(d); d.addEventListener('close', () => d.remove()); d.showModal(); });
  return h;
};
const InfoPanel = ({ instrument = 'tonework', version = '', note = '', open } = {}) => {
  const d = el(`<dialog class="gd-info" aria-label="About ${esc(instrument.toUpperCase())}"${open ? ' open' : ''}><div class="art"></div><div class="txt"><h2>${esc(instrument.toUpperCase())}</h2><p>Made by Groovedaal.</p>${version || note ? `<p>${[version && 'Version ' + esc(version), esc(note)].filter(Boolean).join('. ')}</p>` : ''}</div></dialog>`);
  d.querySelector('.art').append(Mark({ instrument, size: 96 })); const c = Button({ label: 'CLOSE' }); c.addEventListener('click', () => d.close()); d.querySelector('.txt').append(c); return d;
};
const Section = ({ title = '', columns = 4, children = [] } = {}) => { const s = el(`<section class="gd-section"><h3>${esc(title)}</h3><div class="grid" style="--n:${+columns}"></div></section>`); add(s.lastElementChild, children); return s; };

const Steps = ({ count = 16, on = [0, 4, 8, 12], locked = [], current = -1 } = {}) => {
  const s = el('<div class="gd-steps" role="group" aria-label="Steps"></div>');
  for (let i = 0; i < count; i++) { const b = el(`<button type="button" class="gd-step${locked.includes(i) ? ' locked' : ''}" aria-pressed="${on.includes(i)}" aria-label="Step ${i + 1}${locked.includes(i) ? ', locked' : ''}"><span>${i + 1}</span><i></i></button>`); b.addEventListener('click', () => { const p = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', p); emit(s, { step: i, value: p }); }); s.append(b); }
  s.setCurrent = n => [...s.children].forEach((c, i) => { c.classList.toggle('now', i === n); }); s.setCurrent(current); return s;
};
const Pads = ({ pads = [], value = 0 } = {}) => {
  const g = el('<div class="gd-pads" role="group" aria-label="Pads"></div>');
  pads.forEach((p, i) => { const b = el(`<button type="button" class="gd-pad" aria-pressed="${i === value}"><span>${esc(p.note)}</span><b>${esc(p.label)}</b></button>`); b.insertBefore(DotWave({ levels: p.levels }), b.lastElementChild); b.addEventListener('click', () => { [...g.children].forEach(c => c.setAttribute('aria-pressed', c === b)); emit(g, { value: i }); }); g.append(b); }); return g;
};
const Plates = ({ plates = [], lit = [], columns } = {}) => {
  const g = el(`<div class="gd-plates" role="group" aria-label="Plates" style="--n:${columns || plates.length}"></div>`);
  plates.forEach((p, i) => { const q = typeof p === 'string' ? { label: p } : p, b = el(`<button type="button" class="gd-plate" aria-pressed="${lit.includes(i)}"><b>${esc(q.label)}</b>${q.value ? `<span>${esc(q.value)}</span>` : ''}</button>`); b.addEventListener('click', () => { const v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', v); emit(g, { plate: i, value: v }); }); g.append(b); }); return g;
};
const Keys = ({ from = 3, octaves = 3, lit = [] } = {}) => {
  const n = octaves * 7 + 1, k = el(`<div class="gd-keys" role="group" aria-label="Keyboard" style="--n:${n}"></div>`), names = ['C', 'D', 'E', 'F', 'G', 'A', 'B'], semi = [0, 2, 4, 5, 7, 9, 11];
  const key = (cls, note, label, style, name) => { const b = el(`<button type="button" class="${cls}${lit.includes(note) ? ' on' : ''}" tabindex="-1" aria-label="${name}"${style ? ` style="${style}"` : ''}>${label}</button>`); const off = () => b.classList.remove('on'); b.addEventListener('pointerdown', () => { b.classList.add('on'); emit(k, { note }); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => b.addEventListener(t, off)); return b; };
  for (let i = 0; i < n; i++) { const o = from + Math.floor(i / 7), s = i % 7; k.append(key('w', o * 12 + semi[s], s ? '' : `<span>C${o}</span>`, '', names[s] + o)); }
  for (let i = 0; i < n - 1; i++) { const s = i % 7; if (s === 2 || s === 6) continue; const o = from + Math.floor(i / 7); k.append(key('b', o * 12 + semi[s] + 1, '', `left:calc(${(i + 1) / n * 100}% - var(--bw)/2)`, names[s] + ' sharp ' + o)); }
  return k;
};
const Bend = ({ label = 'BEND', value = 0, vertical, spring = true } = {}) => {
  const b = el(`<div class="gd-bend${vertical ? ' v' : ''}" role="slider" tabindex="0" aria-label="${esc(label)}" aria-valuemin="-100" aria-valuemax="100"><i></i><b>${esc(label)}</b></div>`);
  let v = value; const set = n => { v = n; b.style.setProperty('--p', (v + 100) / 200); b.setAttribute('aria-valuenow', Math.round(v)); emit(b, { value: v }); };
  set(v); slide(b, { get: () => v, set, min: -100, max: 100, start: 0, axis: vertical ? 'y' : 'x', travel: vertical ? 90 : 300 });
  if (spring) b.addEventListener('pointerup', () => set(0)); return b;
};

const Envelope = ({ layers = [], value = 0, seconds = 14, width = 1146, height = 168 } = {}) => {
  const s = el(`<svg class="gd-env" viewBox="0 -8 ${width} ${height + 38}" role="img" aria-label="Envelope over ${seconds} seconds"></svg>`), X = t => 8 + t / seconds * (width - 16), Y = l => height - l * height;
  let sel = value;
  const path = p => p.map(([t, l], i) => { if (!i) return `M${X(t)} ${Y(l)}`; const [a, b] = p[i - 1], m = X((t + a) / 2); return `C${m} ${Y(b)} ${m} ${Y(l)} ${X(t)} ${Y(l)}`; }).join('');
  const area = p => `${path(p)}V${height}H${X(p[0][0])}z`;
  const draw = () => {
    let h = ''; for (let t = 0; t <= seconds; t += 2) h += `<path class="grid" d="M${X(t)} 0V${height}"/><text x="${X(t)}" y="${height + 25}" text-anchor="${t ? t === seconds ? 'end' : 'middle' : 'start'}">${t}${t ? '' : ' s'}</text>`;
    layers.forEach((p, i) => { if (i !== sel) h += `<path class="ghost" d="${path(p)}"/>`; });
    const p = layers[sel]; h += `<path class="area" d="${area(p)}"/><path class="line" d="${path(p)}"/>` + p.map(([t, l], i) => `<rect class="pt" data-i="${i}" x="${X(t) - 7}" y="${Y(l) - 7}" width="14" height="14"/>`).join('');
    s.innerHTML = h;
  };
  let grab = -1;
  s.addEventListener('pointerdown', e => { const r = e.target.closest('.pt'); if (r) { grab = +r.dataset.i; s.setPointerCapture(e.pointerId); } });
  s.addEventListener('pointermove', e => { if (grab < 0) return; const p = layers[sel], q = new DOMPoint(e.clientX, e.clientY).matrixTransform(s.getScreenCTM().inverse()), lo = grab ? p[grab - 1][0] + .1 : 0, hi = p[grab + 1] ? p[grab + 1][0] - .1 : seconds; p[grab] = [grab ? clamp((q.x - 8) / (width - 16) * seconds, lo, hi) : 0, clamp(1 - q.y / height, 0, 1)]; draw(); emit(s, { layer: sel, points: p }); });
  ['pointerup', 'pointercancel'].forEach(t => s.addEventListener(t, () => { grab = -1; }));
  s.select = i => { sel = i; draw(); emit(s, { layer: i }); };
  // the chosen curve as numbers, for the live surface: level at an x of the drawing
  s.gdCurve = () => { const pts = [[X(layers[sel][0][0]), layers[sel][0][1]]]; layers[sel].forEach(([t, l], i) => { if (!i) return; const [a, b] = layers[sel][i - 1]; for (let q = 1; q <= 16; q++) { const e = q / 16; pts.push([X(a) + (X(t) - X(a)) * (1.5 * e * (1 - e) + e ** 3), b + (l - b) * smooth(e)]); } }); let j = 0; return { width, height, points: layers[sel].map(([t, l]) => [X(t), l]), at: x => { if (x < pts[0][0] || x > pts[pts.length - 1][0]) return null; if (x < pts[j][0]) j = 0; while (j < pts.length - 2 && pts[j + 1][0] < x) j++; const [a, b] = [pts[j], pts[j + 1]]; return b[0] === a[0] ? b[1] : a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } }; };
  draw(); return s;
};
const Orbit = ({ drones = [], selected = 0 } = {}) => {
  const s = el(`<svg class="gd-orbit" viewBox="0 0 480 480" role="img" aria-label="Orbit map: drones circle the centre and pass from light to dark"><path class="light" d="M20 240a220 220 0 0 1 440 0z"/><path class="dark" d="M20 240a220 220 0 0 0 440 0z"/><path class="lamp" d="M212 16h56L240 0z"/>${drones.map((d, i) => `<circle class="path${i === selected ? ' sel' : ''}" cx="240" cy="240" r="${d.r}"/>`).join('')}<circle class="core" cx="240" cy="240" r="34"/>${drones.map((d, i) => `<g class="body${i === selected ? ' sel' : ''}">${d.machine ? '<rect x="-15" y="-15" width="30" height="30"/>' : '<circle r="16"/>'}<text y="9.5" text-anchor="middle">${esc(d.label)}</text></g>`).join('')}</svg>`);
  const b = [...s.querySelectorAll('.body')], a = drones.map(d => d.angle * Math.PI / 180);
  const place = () => drones.forEach((d, i) => { b[i].setAttribute('transform', `translate(${(240 + d.r * Math.sin(a[i])).toFixed(2)} ${(240 - d.r * Math.cos(a[i])).toFixed(2)})`); b[i].classList.toggle('lit', Math.cos(a[i]) >= 0); });
  let run = 0, last = 0; const tick = t => { if (!run) return; const dt = Math.min(.1, (t - last) / 1000); last = t; drones.forEach((d, i) => { a[i] += dt * (d.speed || .1); }); place(); s.dispatchEvent(new CustomEvent('gd-move', { bubbles: true })); run = requestAnimationFrame(tick); };
  s.gdBodies = () => drones.map((d, i) => ({ x: 240 + d.r * Math.sin(a[i]), y: 240 - d.r * Math.cos(a[i]) }));
  s.play = on => { cancelAnimationFrame(run); run = 0; if (on && !still.matches) { last = performance.now(); run = requestAnimationFrame(tick); } };
  still.addEventListener('change', () => { if (still.matches) s.play(false); });
  place(); return s;
};

/* Textures, as swatches */
const Textures = () => { const g = box('gd-textures'); [['grain', 'GRAIN', 'Painted metal'], ['paint', 'ENAMEL', 'Worn black paint'], ['powder', 'POWDER', 'Powder coat'], ['dots', 'DOTS', 'Display and glass'], ['perf', 'PERFORATION', 'Speaker and vents'], ['rib', 'RIB', 'Grips and empty bays']].forEach(([c, n, d]) => g.append(el(`<figure><div class="tx tx-${c}"></div><figcaption><b>${n}</b><span>${d}</span></figcaption></figure>`))); return g; };

/* The three instruments, for judging a direction. Sample data only. */
const decay = (n, k, f = 0) => Array.from({ length: n }, (_, i) => clamp(Math.exp(-i * k) * (1 - f * Math.abs(Math.sin(i * 1.900))), .02, 1));
const shell = (instrument, theme) => { const r = el(`<div class="gd gd-shell" data-instrument="${instrument}"${theme ? ` data-theme="${esc(theme)}"` : ''}></div>`), wait = () => r.isConnected ? Halftone(r) : requestAnimationFrame(wait); requestAnimationFrame(wait); return r; };
const pct = (label, value, o) => Knob({ label, value, unit: '%', ...o }), pan = (label = 'PAN') => Knob({ label, min: -50, max: 50, value: 0, signed: true });
const DRUMS = () => [['C1', 'KICK', .3], ['C#1', 'SNARE', .24, .4], ['D1', 'CLAP', .5], ['D#1', 'CROSS STICK', .4, .3], ['E1', 'CLOSED HAT', .2, .2], ['F1', 'OPEN HAT', .09, .2], ['F#1', 'TOM', .16], ['G1', 'SHAKER', .1, .7]].map(([note, label, k, f]) => ({ note, label, levels: decay(19, k, f) }));
const Tonework = ({ theme } = {}) => {
  const r = shell('tonework', theme), steps = Steps({ on: [0, 3, 7, 10, 14], locked: [11, 14] }), pads = Pads({ pads: DRUMS() });
  const screen = box('gd-screen', box('bar', DotText({ text: 'STUDIO KIT' }), el('<span class="msg">Pad 1, sixteen steps</span>'), Button({ label: 'SOUNDS' })), pads);
  const controls = box('gd-controls c3',
    Section({ title: 'PAD 1', columns: 4, children: [Knob({ label: 'LEVEL', min: -40, max: 6, value: 1, unit: 'dB', digits: 1 }), pan(), Knob({ label: 'TUNE', min: -24, max: 24, value: -5, unit: 'st', signed: true }), pct('START', 0), pct('DECAY', 100), pct('DRIVE', 12), pct('DELAY', 8), pct('REVERB', 22)] }),
    Section({ title: 'FILTER', columns: 4, children: [Knob({ label: 'CUTOFF', min: 0, max: 20, value: 12.4, unit: 'kHz', digits: 1 }), pct('RESONANCE', 10), pct('ENV', 34, { min: -100, signed: true }), pct('KEYS', 50), Knob({ label: 'ATTACK', max: 2000, value: 4, unit: 'ms' }), Knob({ label: 'DECAY', max: 2000, value: 400, unit: 'ms' }), pct('SUSTAIN', 0), Knob({ label: 'RELEASE', max: 2000, value: 400, unit: 'ms' })] }),
    Section({ title: 'OUTPUT', columns: 4, children: [Knob({ label: 'LEVEL', min: -40, max: 6, value: 0, unit: 'dB', digits: 1 }), pan(), pct('WARMTH', 60), pct('DRIFT', 30), pct('VELOCITY', 70), pct('DRIVE', 0), pct('WIDTH', 100), Knob({ label: 'FINE', min: -50, max: 50, value: 0, unit: 'ct', signed: true })] }));
  add(r, Header({ instrument: 'tonework', presets: ['Studio Kit', 'Felt Upright', 'Harp Sequence'], modes: [{ label: 'SAMPLE', icon: 'circle' }, { label: 'MULTI', icon: 'bars' }, { label: 'KIT', icon: 'grid' }, { label: 'GRAIN', icon: 'dots' }], mode: 2 }), screen,
    Segmented({ label: 'Page', tabs: true, options: ['SOUND', 'MODULATION', 'EFFECTS', 'SENDS', 'GENERATE'] }), controls, box('gd-play', steps));
  let timer, n = 0; r.addEventListener('gd-play', e => { clearInterval(timer); n = 0; steps.setCurrent(e.detail.playing ? 0 : -1); if (e.detail.playing && !still.matches) timer = setInterval(() => steps.setCurrent(n = (n + 1) % 16), 125); });
  still.addEventListener('change', () => { if (still.matches) clearInterval(timer); }); return r;
};
const Warpsynth = ({ theme } = {}) => {
  const r = shell('warpsynth', theme), env = Envelope({ layers: [[[0, 1], [2.500, .7], [5, .6], [12, 0]], [[0, 1], [1.700, .45], [6.500, 0]], [[0, 0], [4.500, 1], [9.500, 0]]] });
  const pick = Segmented({ label: 'Layer', options: [{ label: 'PIANO', icon: 'circle' }, { label: 'GLASS', icon: 'square' }, { label: 'STRINGS', icon: 'triangle' }] }); pick.addEventListener('gd-change', e => { if (e.target === pick) env.select(e.detail.value); });
  add(r, Header({ instrument: 'warpsynth', presets: ['White Stone', 'Slow Pipes', 'Rust Ward', 'Monolith'], level: .4 }),
    box('gd-screen', box('bar', DotText({ text: 'WHITE STONE' }), pick, Segmented({ label: 'Curve', options: ['LEVEL', 'COLOR', 'CUTOFF'] })), env),
    Segmented({ label: 'Page', tabs: true, options: ['LAYERS', 'CLOUD', 'SPACE', 'MOTION'] }),
    box('gd-controls c4', Section({ title: 'LAYER A', columns: 4, children: [pct('LEVEL', 95), Knob({ label: 'PITCH', min: -24, max: 24, value: 0, unit: 'st', signed: true }), Knob({ label: 'FINE', min: -50, max: 50, value: 0, unit: 'ct', signed: true }), pan(), pct('START', 0), pct('SPREAD', 20), pct('AIR', 8), pct('BLUR', 35)] }),
      Section({ title: 'FILTER', columns: 2, children: [Knob({ label: 'CUTOFF', max: 20, value: 6.2, unit: 'kHz', digits: 1 }), pct('RESONANCE', 15), pct('DRIVE', 10), pct('KEYS', 40)] }),
      Section({ title: 'SLOW MOVEMENT', columns: 2, children: [Knob({ label: 'RATE', max: 60, value: 24, unit: 's' }), pct('DEPTH', 45), pct('TO PITCH', 4), pct('TO COLOR', 60)] }),
      Section({ title: 'SPACE', columns: 2, children: [pct('ECHO', 18), pct('REVERB', 62), Knob({ label: 'LENGTH', max: 60, value: 28, unit: 's' }), pct('WARP', 30)] })),
    box('gd-play keys', Bend({ vertical: true }), Bend({ label: 'MOD', vertical: true, value: -60, spring: false }), Keys({ from: 3, octaves: 3 })));
  return r;
};
const Lunar = ({ theme } = {}) => {
  const r = shell('lunar', theme), map = Orbit({ drones: [{ label: 'A', r: 72, angle: 20, speed: .35 }, { label: 'B', r: 101, angle: 118, speed: -.22 }, { label: 'C', r: 130, angle: 205, speed: .16 }, { label: 'D', r: 159, angle: 300, speed: .11 }, { label: 'E', r: 185, angle: 58, speed: -.08, machine: true }, { label: 'F', r: 208, angle: 164, speed: .05, machine: true }] });
  r.addEventListener('gd-play', e => map.play(e.detail.playing));
  const osc = [0, .04, 12, 12.05, 19.02].map((v, i) => Knob({ label: `OSC ${i + 1}`, min: -24, max: 24, value: v, digits: 2, signed: true }));
  add(r, Header({ instrument: 'lunar', presets: ['Mare Tranquillitatis', 'Sea of Rains', 'Far Side'], level: .7 }),
    box('gd-split', box('gd-screen', DotText({ text: 'MARE', dot: 4 }), map), box('gd-controls c2',
      Section({ title: 'A, SWARM', columns: 5, children: osc }), Section({ title: 'SOUND', columns: 5, children: [pct('LEVEL', 80), pct('TONE', 50), pct('TENSION', 0), pct('WIDTH', 60), pan()] }),
      Section({ title: 'LIGHT', columns: 3, children: [pct('TO LEVEL', 35, { min: -100, signed: true }), pct('TO PITCH', 0, { min: -100, signed: true }), pct('TO TONE', 30, { min: -100, signed: true })] }), Section({ title: 'TIME', columns: 3, children: [Knob({ label: 'FADE IN', max: 20, value: 4, unit: 's', digits: 1 }), Knob({ label: 'FADE OUT', max: 20, value: 10, unit: 's', digits: 1 }), Knob({ label: 'SPEED', max: 4, value: 1, unit: 'x', digits: 2 })] }))),
    box('gd-play plates', Plates({ plates: ['A', 'B', 'C', 'D', 'E', 'F'], lit: [0, 1, 2, 3, 5], columns: 3 }), Plates({ plates: ['0.00', '+2.04', '+3.86', '+5.51', '+7.02', '+8.41', '+9.69', '+10.88', '+12.00', '+14.04', '+15.86', '+19.02'].map((value, i) => ({ label: i + 1, value })), lit: [4] }), Bend()));
  return r;
};
const NOTES = {
  halftone: ['HALFTONE', 'Printed ink, one screen of dots.'],
  panel: ['PANEL', 'Painted metal, moulded caps, engraved lines.'],
  soyuz: ['SOYUZ', 'One colour, ruled boxes, plotted lines.'],
  outline: ['OUTLINE', 'White line on black.'],
  replica: ['REPLICA', 'Black enamel, fluted knobs, ivory keys.'],
  powder: ['POWDER', 'Powder coat, turned metal, touch contacts.']
};
const Directions = () => add(box('gd-directions'), Object.keys(NOTES).map(t => {
  const r = el(`<div class="gd gd-slice" data-theme="${t}" data-instrument="tonework"><div class="head"><h2>${NOTES[t][0]}</h2></div><p>${NOTES[t][1]}</p></div>`); r.firstElementChild.prepend(...['tonework', 'warpsynth', 'lunar'].map(instrument => Mark({ instrument, size: 48 })));
  return add(r, box('gd-screen', DotText({ text: NOTES[t][0], dot: 5 }), DotWave({ levels: decay(40, .055, .55) })), box('row', Segmented({ label: 'Mode', options: ['WAVE', 'FM', 'TAPE'], value: 1 }), Button({ label: 'HOLD', toggle: true, on: true })),
    box('gd-controls c1', Section({ title: 'FILTER', columns: 3, children: [Knob({ label: 'CUTOFF', max: 20, value: 12.4, unit: 'kHz', digits: 1, size: 'l' }), pct('RESONANCE', 30, { size: 'l' }), pct('ENV', -25, { min: -100, signed: true, size: 'l' })] })), box('gd-play', Steps({ count: 6, on: [0, 3], locked: [3], current: 4 })));
}));
/* Preview helper: switches the direction of the whole preview */
const DirectionBar = () => { const ids = Object.keys(NOTES), root = document.documentElement, b = box('gd-dirbar', el('<b>DIRECTION</b>'), Segmented({ label: 'Direction', options: ids.map(i => NOTES[i][0]), value: Math.max(0, ids.indexOf(root.dataset.theme)) })); b.addEventListener('gd-change', e => { e.stopPropagation(); root.dataset.theme = ids[e.detail.value]; }); new MutationObserver(() => [...b.lastElementChild.children].forEach((c, i) => c.setAttribute('aria-pressed', ids[i] === root.dataset.theme))).observe(root, { attributes: true, attributeFilter: ['data-theme'] }); return b; };

window.Groovedaal = { Tonework, Warpsynth, Lunar, Directions, Header, InfoPanel, Section, Knob, Fader, Button, Segmented, Select, Meter, Steps, Pads, Plates, Keys, Bend, DotText, DotWave, Envelope, Orbit, Mark, Textures, DirectionBar, Halftone };
})();
