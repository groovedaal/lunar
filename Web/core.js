// Hosts the WebAssembly engine. The same source text runs in the AudioWorklet and in the Node tests.
function core() {
  const open = (bytes, sampleRate) => {
    const none = new Proxy({}, { get: () => () => 0 });
    const e = new WebAssembly.Instance(new WebAssembly.Module(bytes), new Proxy({}, { get: () => none })).exports;
    e._initialize(); e.start(sampleRate);
    const F = (p, n) => new Float32Array(e.memory.buffer, p, n);
    const handle = {
      param: m => { F(e.params(), m.i + 1)[m.i] = m.v; },
      preset: m => { F(e.params(), m.values.length).set(m.values); if (m.glide) { if (m.place) e.place(); } else e.snap(); },
      turn: m => e.turn(m.i, m.v),
      pad: m => e.pad(m.i, m.on ? 1 : 0),
      key: m => e.key(m.i, m.on ? 1 : 0, m.v ?? .7),
      bend: m => e.bend(m.v),
      run: m => e.run(m.on ? 1 : 0)
    };
    return { send: m => handle[m.t](m), block: n => { e.process(n); return [F(e.left(), n), F(e.right(), n)]; }, display: () => F(e.display(), 20).slice() };
  };
  if (typeof AudioWorkletProcessor !== 'undefined') registerProcessor('lunar', class extends AudioWorkletProcessor {
    constructor(o) { super(); this.engine = open(o.processorOptions.bytes, sampleRate); this.count = 0; this.port.onmessage = ev => this.engine.send(ev.data); this.port.postMessage('ready'); }
    process(_, [out]) {
      const [l, r] = this.engine.block(out[0].length); out[0].set(l); if (out[1]) out[1].set(r);
      if (++this.count % 12 === 0) this.port.postMessage(this.engine.display());
      return true;
    }
  });
  return { open };
}
if (typeof module !== 'undefined') module.exports = core;
