// Copies the shared design system into Web/design. Nothing in Web/design is edited by hand.
// Usage: node Tools/sync-design.js <design-system folder>
const fs = require('fs'), path = require('path'), from = process.argv[2], to = path.join(__dirname, '../Web/design');
if (!from) { console.error('Usage: node Tools/sync-design.js <design-system folder>'); process.exit(1); }
const read = f => fs.readFileSync(path.join(from, f), 'utf8'), faces = [], used = new Set();
fs.mkdirSync(to + '/fonts', { recursive: true });
// Fonts go inside their own stylesheet, because some hosts refuse separate font files
const css = read('tokens.css'), families = [...css.matchAll(/--text-[\w-]+:[^;]*var\((--font-[\w-]+)\)/g)].map(m => css.match(new RegExp(m[1] + ':\\s*"([^"]+)"'))?.[1]);
const tokens = css.replace(/@font-face\s*{[^}]*}\s*/g, face => {
  if (!families.includes(face.match(/font-family:\s*"([^"]+)"/)[1])) return '';      // only the families that a text style uses
  faces.push(face.trim().replace(/url\(["']?([^"')]+)["']?\)/, (_, file) => {
    used.add(file); fs.copyFileSync(path.join(from, file), `${to}/fonts/${path.basename(file)}`);
    return `url(data:font/${file.endsWith('.otf') ? 'otf' : 'ttf'};base64,${fs.readFileSync(path.join(from, file)).toString('base64')})`; })); return ''; });
fs.writeFileSync(to + '/tokens.css', tokens); fs.writeFileSync(to + '/fonts.css', faces.join('\n') + '\n');
fs.copyFileSync(path.join(from, 'project/components/bundle.css'), to + '/material.css'); fs.copyFileSync(path.join(from, 'project/components/bundle.js'), to + '/material.js');
fs.copyFileSync(path.join(from, 'Tokens.h'), to + '/Tokens.h'); fs.copyFileSync(path.join(from, 'project/README.md'), to + '/RULES.md');
console.log('fonts:', [...used].map(f => path.basename(f)).join(', '));
