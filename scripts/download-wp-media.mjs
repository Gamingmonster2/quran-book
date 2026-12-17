// Download legacy WordPress media (images/PDFs) still referenced by the
// generated site so that nothing breaks after the domain moves off WordPress.
//
// Usage: node scripts/download-wp-media.mjs
// Files are saved under public/wp-content/uploads/... which the build copies to dist.

import fs from 'node:fs';
import path from 'node:path';

const ORIGIN = 'https://quranbook.org';
const OUT_ROOT = path.join(process.cwd(), 'public');

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

// Collect local legacy upload references from the built HTML.
const refs = new Set();
for (const file of walk(path.join(process.cwd(), 'dist'))) {
  const s = fs.readFileSync(file, 'utf8');
  const addRef = (raw) => {
    let u = raw;
    if (u.startsWith('https://quranbook.org')) u = u.slice('https://quranbook.org'.length);
    if (u.startsWith('http')) return; // external site
    if (!u.startsWith('/wp-content/')) return;
    refs.add(u.split('?')[0].split('#')[0]);
  };
  for (const m of s.matchAll(/(?:src|href)="([^"]*wp-content\/uploads[^"]*)"/g)) addRef(m[1]);
  // responsive image candidates
  for (const m of s.matchAll(/srcset="([^"]+)"/g)) {
    for (const part of m[1].split(',')) {
      const u = part.trim().split(/\s+/)[0];
      if (u) addRef(u);
    }
  }
}

// Also include every local media item from the WP export.
try {
  const media = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data/quranbook/raw/wp/media.json'), 'utf8'));
  for (const m of media) {
    let u = m.source_url || '';
    if (u.startsWith(ORIGIN)) u = u.slice(ORIGIN.length);
    if (u.startsWith('/wp-content/')) refs.add(u);
  }
} catch (err) { /* ignore */ }

const list = [...refs].sort();
console.log('references to fetch:', list.length);

let ok = 0, skipped = 0, failed = 0;
const failures = [];
for (const rel of list) {
  const outPath = path.join(OUT_ROOT, decodeURIComponent(rel));
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 0) { skipped++; continue; }
  const url = ORIGIN + rel.split('/').map(encodeURIComponent).join('/');
  try {
    const res = await fetch(url, { redirect: 'follow' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length) throw new Error('empty');
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, buf);
    ok++;
  } catch (err) {
    failed++;
    failures.push(rel + ' -> ' + err.message);
  }
}
fs.writeFileSync(path.join(process.cwd(), 'scripts', '_media_download_failures.txt'), failures.join('\n') + (failures.length ? '\n' : ''), 'utf8');
console.log('downloaded:', ok, '| already present:', skipped, '| failed:', failed);
if (failed) console.log('failures saved to scripts/_media_download_failures.txt');
