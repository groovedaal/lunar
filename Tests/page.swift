// Checks the panel in WebKit, as the plugin shows it, with a stand-in for the processor. macOS only.
// Usage: swift Tests/page.swift [folder for pictures]
import WebKit

let web = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("Web")
let pictures = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : nil
let host = """
window.sent = [];
window.__JUCE__ = { backend: {
  emitEvent: (name, m) => { sent.push(m); if (m.t === 'hello') setTimeout(() => toPage({ hello: true, values: expandPreset(PRESETS[0]), preset: 0, running: false, latched: 0, bend: 0, midi: 0 })); },
  addEventListener: (name, f) => { window.toPage = f; } } };
"""
let app = NSApplication.shared; app.setActivationPolicy(.accessory)
let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1210, height: 834), styleMask: [.titled], backing: .buffered, defer: false)
let setup = WKWebViewConfiguration(); setup.userContentController.addUserScript(WKUserScript(source: host, injectionTime: .atDocumentStart, forMainFrameOnly: true))
let view = WKWebView(frame: window.contentView!.bounds, configuration: setup); window.contentView!.addSubview(view)
// Behind other windows WebKit stops drawing, and colours stay half way
let occlusion = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
if view.responds(to: occlusion) { typealias Call = @convention(c) (AnyObject, Selector, Bool) -> Void; unsafeBitCast(view.method(for: occlusion), to: Call.self)(view, occlusion, false) }
window.orderBack(nil); view.loadFileURL(web.appendingPathComponent("index.html"), allowingReadAccessTo: web)

var failures: Int32 = 0
func wait(_ seconds: Double) { RunLoop.main.run(until: Date(timeIntervalSinceNow: seconds)) }
func js(_ code: String) -> String { var out: String?; view.evaluateJavaScript("(() => { \(code) })()") { value, error in out = error.map { "error: \($0)" } ?? "\(value ?? "")" }; while out == nil { wait(0.01) }; return out! }
func check(_ name: String, _ got: String, _ want: String) { if got != want { failures += 1 }; print(got == want ? "ok   " : "FAIL ", name, got == want ? "" : "got: \(got)") }
func picture(_ name: String) {
    guard let folder = pictures else { return }
    var done = false; wait(0.4); view.takeSnapshot(with: nil) { image, _ in if let data = image?.tiffRepresentation { try? NSBitmapImageRep(data: data)?.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: folder + "/" + name + ".png")) }; done = true }
    while !done { wait(0.02) }
}

for _ in 0..<100 where js("return document.querySelectorAll('.gd-knob').length > 5") != "1" { wait(0.05) }
_ = js("window.q = s => document.querySelector(s); window.all = s => [...document.querySelectorAll(s)]; window.tab = i => all('#tabs button')[i].click(); window.ev = (n, t, o = {}) => n.dispatchEvent(new PointerEvent(t, { pointerId: 1, bubbles: true, button: 0, ...o })); for (const i of ['pads', 'plates', 'map']) document.getElementById(i).setPointerCapture = () => {};")

let controls = "'button:not(#close), .gd-knob, .gd-select, #bend, #meter, #map .h'"
check("every control has its text", js("""
  const bad = new Set(), look = page => { for (const e of all(\(controls))) if ((e.dataset.help || '').length < 10) bad.add(page + ': ' + (e.id || e.ariaLabel || e.textContent)); for (const s of all('.gd-section')) if (!s.querySelector('.why')) bad.add(page + ': section without i'); };
  for (let i = 0; i < 6; i++) { ev(q('#body' + i + ' .hit'), 'pointerdown'); ev(q('#map'), 'pointerup'); look('drone ' + i); } for (let i = 1; i < 5; i++) { tab(i); look('page ' + i); } return [...bad].join(', ');
"""), "")
check("the small i of every section explains it, inside the window", js("""
  const bad = []; const look = page => { for (const w of all('.gd-section .why')) { w.click(); const r = q('#tip').getBoundingClientRect(); if (q('#tip').hidden || q('#tip').textContent.length < 20 || r.top < 0 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight) bad.push(page + ' ' + w.ariaLabel); } };
  for (const i of [0, 4]) { ev(q('#body' + i + ' .hit'), 'pointerdown'); ev(q('#map'), 'pointerup'); look('drone ' + i); } for (let i = 1; i < 5; i++) { tab(i); look('page ' + i); } return bad.join(', ');
"""), "")
check("a touch elsewhere closes the text", js("ev(q('#title'), 'pointerdown'); return q('#tip').hidden"), "1")
check("texts use only letters the typeface has", js("const seen = JSON.stringify([HELP, MODE_HELP, SECTION_HELP, BUTTON_HELP, PAGE_HELP]).match(/[^\\x20-\\x7e]/g); return seen ? seen.join('') : ''"), "")

_ = js("ev(q('#body4 .hit'), 'pointerdown'); ev(q('#map'), 'pointerup'); ev(q('#map'), 'pointerleave', { bubbles: false }); ev(all('#controls .gd-knob')[1], 'pointerover')")
check("the text waits a moment", js("return q('#tip').hidden"), "1"); wait(0.7)
check("and then shows for the knob under the pointer", js("return !q('#tip').hidden && q('#tip').textContent === HELP.drone.fm"), "1"); picture("machine")
_ = js("q('#controls .why').click()"); picture("section"); _ = js("ev(q('#title'), 'pointerdown')")

_ = js("ev(q('#body0 .hit'), 'pointerdown'); ev(q('#map'), 'pointerup')")
check("each oscillator button shows its own state", js("return [0, 2, 4].map(n => { const b = q('#osc' + n), out = []; for (let k = 0; k < 2; k++) { b.click(); out.push(b.textContent + b.ariaPressed); } return out.join(); }).join(' ')"), "MUTEfalse,ONtrue MUTEfalse,ONtrue MUTEfalse,ONtrue")

let orange = "rgb(255, 122, 69)"
check("the drone under the pointer fills with the second colour", js("ev(q('#body1 .hit'), 'pointerover'); const c = getComputedStyle(q('#body1 .f')).fill; ev(q('#map'), 'pointerleave', { bubbles: false }); return c + ' ' + q('#body1').classList.contains('hand')"), orange + " false")

_ = js("toPage({ midi: 1 << 3 | 1 << 7 })"); wait(0.3)
check("plates held by MIDI light up", js("return all('#plates .gd-plate').map((b, i) => b.ariaPressed === 'true' ? i : '').join('')"), "37")
check("in the second colour", js("return getComputedStyle(all('#plates .gd-plate')[3]).backgroundColor"), orange); picture("midi")
check("they stay lit when the keyboard is drawn again", js("q('#octUp').click(); return all('#plates .gd-plate')[7].ariaPressed"), "true")
check("a plate switched off stays dark", js("toPage({ set: [KEY_BASE + 12 + 7, 0] }); return all('#plates .gd-plate')[7].ariaPressed"), "false")
check("they go dark with the key, and send nothing back", js("const n = sent.filter(m => m.t === 'key').length; toPage({ midi: 0 }); return all('#plates .gd-plate').some(b => b.ariaPressed === 'true') + ' ' + (sent.filter(m => m.t === 'key').length - n)"), "false 0")

_ = js("ev(q('#body4 .hit'), 'pointerdown'); ev(q('#map'), 'pointerup'); ev(q('#map'), 'pointerleave', { bubbles: false })")
check("a machine changes its sound, and its knobs explain the new one", js("const s = q('#machineMode'); s.value = 1; s.dispatchEvent(new Event('change')); const m = sent[sent.length - 1]; return [m.t, m.i, m.v, q('#machineMode').value, q('#controls .gd-knob').dataset.help === MODE_HELP[1].rate].join()"), "param,146,1,1,true"); picture("bell")
check("the list and the switch do not overlap", js("const a = q('#machineMode').getBoundingClientRect(), b = q('#power').getBoundingClientRect(); return a.right < b.left && Math.abs(a.top - b.top) < 1"), "1")
check("the host can change it too", js("toPage({ set: [146, 0] }); return [q('#machineMode').value, q('#controls .gd-knob').dataset.help === HELP.drone.rate].join()"), "0,true")
check("each sound explains its six knobs", js("return MODE_HELP.slice(1).map(m => ['rate', 'fm', 'fmSlew', 'steps', 'am', 'noise'].filter(k => m[k]).length).join()"), "6,6,6,6,6,6,6,6,6")

let drag = "const at = (i, ring, turn) => { const r = q('#map').getBoundingClientRect(), s = Math.min(r.width, r.height) / 480, d = 72 + ring * 27.2; return { clientX: r.left + r.width / 2 + s * d * Math.sin(turn * 2 * Math.PI), clientY: r.top + r.height / 2 - s * d * Math.cos(turn * 2 * Math.PI) }; }, state = () => [0, 5].map(i => [patchAt(20 + i), patchAt(DRONE_BASE + i * 24 + 7)].join(':')).join(' '); const patchAt = i => { const m = sent.filter(m => m.t === 'param' && m.i === i); return m.length ? +m[m.length - 1].v.toFixed(2) : 'same'; };"
_ = js("toPage({ hello: true, values: expandPreset(PRESETS[0]), preset: 0, running: false, latched: 0, bend: 0, midi: 0 }); sent.length = 0")
check("a drone dragged along its orbit stays in it", js(drag + "ev(q('#body0 .hit'), 'pointerdown', at(0, 0, 0)); ev(q('#map'), 'pointermove', at(0, .5, .1)); ev(q('#map'), 'pointerup'); return state()"), "same:same same:same")
check("dragged across to the edge, A and F change places and speeds, and nobody else moves", js(drag + "ev(q('#body0 .hit'), 'pointerdown', at(0, 0, .1)); for (let k = 1; k <= 10; k++) ev(q('#map'), 'pointermove', at(0, k / 2, .1)); ev(q('#map'), 'pointerup'); return state() + ' ' + [0, 1, 2, 3, 4, 5].map(i => Math.round((q('#ring' + i).getAttribute('r') - 72) / 27.2)).join('') + ' ' + q('#orbit').value"), "5:0.6 0:1 512340 5"); picture("orbits")
check("UNDO takes the exchange back in one step", js("q('#undo').click(); return [0, 5].map(i => Math.round((q('#ring' + i).getAttribute('r') - 72) / 27.2)).join('') + ' ' + q('#orbit').value"), "05 0")
check("the list does the same", js("const s = q('#orbit'); s.value = 2; s.dispatchEvent(new Event('change')); return [0, 1, 2].map(i => Math.round((q('#ring' + i).getAttribute('r') - 72) / 27.2)).join('')"), "210")
check("the controls of a drone fit in the window", js("const o = q('#orbit').getBoundingClientRect(), s = q('#orbit').closest('.gd-section'); return [all('#plates .gd-plate')[0].getBoundingClientRect().bottom <= innerHeight, o.top >= s.getBoundingClientRect().top, o.bottom <= Math.min(...[...s.querySelectorAll('.gd-knob')].map(k => k.getBoundingClientRect().top)) + 1].join()"), "true,true,true")

check("RELEASE ALL also reaches the notes held by MIDI", js("q('#release').click(); return sent[sent.length - 1].t"), "release")
check("and so does STOP", js("q('#go').click(); const n = sent.length; q('#go').click(); return sent.slice(n).some(m => m.t === 'release')"), "1"); wait(0.1)

// The letters play notes in the host and the space bar starts it: the panel must never keep them
let menu = "document.activeElement.matches('select')"
for id in ["preset", "scale", "machineMode", "orbit"] {
    _ = js(id == "scale" ? "tab(4)" : "ev(q('#body4 .hit'), 'pointerdown'); ev(q('#map'), 'pointerup')")
    check("choosing in the menu \(id) gives the keyboard back", js("const s = q('#\(id)'); s.focus(); const had = \(menu); s.dispatchEvent(new Event('change', { bubbles: true })); return had + ' ' + \(menu)"), "true false")
}
check("so does a letter, if the menu was closed without choosing", js("const s = q('#preset'); s.focus(); const free = s.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', bubbles: true, cancelable: true })); return free + ' ' + \(menu)"), "true false")
check("letters, numbers and the space bar do nothing here and go on to the host", js("sent.length = 0; let kept = 0; for (const t of [document.body, q('#core'), q('#body1'), q('#sun'), q('#bend'), q('#plates .gd-plate'), q('.gd-knob'), q('#go'), q('#preset')]) { t.focus?.(); for (const [key, code] of [['q', 'KeyQ'], ['a', 'KeyA'], ['z', 'KeyZ'], ['1', 'Digit1'], [' ', 'Space']]) for (const k of ['keydown', 'keyup']) if (!t.dispatchEvent(new KeyboardEvent(k, { key, code, bubbles: true, cancelable: true }))) kept++; } return kept + ' ' + sent.length"), "0 0")
check("Enter still plays a focused plate", js("const b = q('#plates .gd-plate'); b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); const n = sent.filter(m => m.t === 'key').length; b.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true })); return n"), "1")

check("the i panel has the shared structure", js("q('#info').click(); const d = q('#about-lunar'); return [d.open, d.querySelector('h2').textContent, d.querySelectorAll('p').length, d.querySelector('a').href, d.offsetHeight < 480].join()"), "true,LUNAR,2,https://github.com/groovedaal,true"); picture("info")
check("its link goes to the plugin and its X closes it", js("q('#profile').click(); q('#close').click(); return sent[sent.length - 1].t + ' ' + q('#about-lunar').open"), "profile false")
print(failures == 0 ? "all passed" : "\(failures) failed"); exit(failures)
