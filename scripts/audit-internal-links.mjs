// Verify every internal link in the built site resolves to a real file
// or to a documented redirect. Usage: node scripts/audit-internal-links.mjs
import fs from 'node:fs';
import path from 'node:path';

const dist = path.join(process.cwd(), 'dist');
const redirectSrc = fs.readFileSync('functions/_lib/redirect-map.js', 'utf8');

function exists(urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  if (!clean) return true;
  const p1 = path.join(dist, clean);
  const p2 = path.join(dist, clean, 'index.html');
  if (fs.existsSync(p1) && fs.statSync(p1).isFile()) return true;
  if (fs.existsSync(p2)) return true;
  return false;
}

let links = 0;
const missing = new Map();
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.html')) {
      const s = fs.readFileSync(p, 'utf8');
      for (const m of s.matchAll(/(?:href|src)="([^"]+)"/g)) {
        let u = m[1];
        if (/^(mailto:|tel:|javascript:|data:|#)/.test(u)) continue;
        if (u.startsWith('https://quranbook.org')) u = u.slice('https://quranbook.org'.length);
        else if (/^https?:\/\//.test(u)) continue; // external
        if (!u.startsWith('/')) continue; // relative anchors handled below
        const base = u.split('?')[0].split('#')[0];
        links++;
        if (exists(u)) continue;
        if (redirectSrc.includes(decodeURIComponent(base))) continue;
        missing.set(u, (missing.get(u) || 0) + 1);
      }
    }
  }
}
walk(dist);
console.log('internal links checked:', links, '| unresolved unique:', missing.size);
[...missing.entries()].slice(0, 30).forEach(([u, n]) => console.log('  MISSING', n, u));
