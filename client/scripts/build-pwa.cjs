// Run after Expo's static web export. Only build artifacts are precached.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const dist = path.resolve('dist');
const template = fs.readFileSync(path.join(__dirname, 'service-worker.js'), 'utf8');
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name !== 'sw.js' && !entry.name.endsWith('.map')) files.push(full);
  }
}
walk(dist);
files.sort();
if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error('Missing web export index.html');
const hash = crypto.createHash('sha256').update(template);
const urls = files.map((file) => {
  const relative = path.relative(dist, file).split(path.sep).map(encodeURIComponent).join('/');
  hash.update(relative).update(fs.readFileSync(file));
  return '/' + relative;
});
const worker = template
  .replace('"__BUILD_VERSION__"', JSON.stringify(hash.digest('hex').slice(0, 16)))
  .replace('__PRECACHE_URLS__', JSON.stringify(urls));
fs.writeFileSync(path.join(dist, 'sw.js'), worker);
console.log(`PWA worker generated with ${urls.length} static files.`);
