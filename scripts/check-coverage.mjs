import fs from 'node:fs';
import path from 'node:path';

const dist = path.join(process.cwd(), 'dist');
const old = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'quranbook', 'inventory', 'old-urls.json'), 'utf8'));

const newPaths = new Set();
const files = [];
function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else { files.push(p); if (e.name === 'index.html') newPaths.add('/' + path.relative(dist, path.dirname(p)).split(path.sep).join('/') + '/'); }
  }
}
walk(dist);

const missing = [];
const present = [];
for (const e of old) {
  const p = (e.path || '').startsWith('/') ? e.path : '/' + e.path;
  const norm = p !== '/' && p.endsWith('/') ? p : p + '/';
  const decNorm = norm.replace(/%[0-9a-fA-F]{2}/g, (m) => decodeURIComponent(m));
  const found = [...newPaths].some((np) => np === norm || np === decNorm);
  if (found) present.push(e); else missing.push(e);
}

const byKindMissing = {};
for (const e of missing) { (byKindMissing[e.kind] = byKindMissing[e.kind] || []).push(e.path); }
console.log(JSON.stringify({ totalOld: old.length, present: present.length, missing: missing.length, byKindMissing }, null, 2));
fs.writeFileSync('/tmp/qa-missing.json', JSON.stringify(missing, null, 2));
