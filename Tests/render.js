// Renders presets through the real WebAssembly engine.
// Usage: node render.js <output folder> <seconds> [preset numbers...]
const fs = require('fs'), web = require('path').join(__dirname, '../Web'), P = require(web + '/presets.js'), core = require(web + '/core.js')(), SR = 48000, bytes = fs.readFileSync(web + '/engine.wasm');
const fresh = (values, sr = SR) => { const e = core.open(bytes, sr); e.send({ t: 'preset', values }); return e; };
module.exports = { fresh, SR, P };
if (require.main === module) { const [out, sec, ...which] = process.argv.slice(2);
  for (const i of which.length ? which.map(Number) : P.PRESETS.keys()) { const e = fresh(P.expandPreset(P.PRESETS[i])), N = Math.floor(sec * SR / 128), o = new Float32Array(N * 256), t = process.hrtime.bigint(); e.send({ t: 'run', on: true });
    for (let b = 0; b < N; b++) { if (b === Math.floor(N * .85)) e.send({ t: 'run', on: false }); const [l, r] = e.block(128); for (let k = 0; k < 128; k++) { o[(b * 128 + k) * 2] = l[k]; o[(b * 128 + k) * 2 + 1] = r[k]; } }
    fs.writeFileSync(`${out}/${i}.f32`, Buffer.from(o.buffer)); console.log(i, P.PRESETS[i].name, 'cpu', (Number(process.hrtime.bigint() - t) / 1e7 / sec).toFixed(1) + '%'); } }
