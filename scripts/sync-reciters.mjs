// Sync the reciter list from the single source of truth (pull-upstream-quran.mjs)
// into data/upstream-quran/reciters.json and data/upstream-quran/meta.json.
// Run after editing RECITERS:  node scripts/sync-reciters.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const pullPath = path.join(root, 'scripts', 'pull-upstream-quran.mjs');
const outDir = path.join(root, 'data', 'upstream-quran');

const src = fs.readFileSync(pullPath, 'utf8');
const m = src.match(/const RECITERS = (\[[\s\S]*?\n\]);/);
if (!m) { console.error('RECITERS not found in pull-upstream-quran.mjs'); process.exit(1); }

// eslint-disable-next-line no-eval
const reciters = eval('(' + m[1] + ')');
if (!Array.isArray(reciters) || !reciters.length) { console.error('empty reciters'); process.exit(1); }

const ids = new Set();
for (const r of reciters) {
  if (!r.id || !r.name || !r.cdnPrefix) { console.error('bad reciter entry', r); process.exit(1); }
  if (ids.has(r.id)) { console.error('duplicate id', r.id); process.exit(1); }
  ids.add(r.id);
  if (!r.verified) r.verified = true;
}

fs.writeFileSync(path.join(outDir, 'reciters.json'), JSON.stringify(reciters, null, 2) + '\n', 'utf8');

const metaPath = path.join(outDir, 'meta.json');
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
meta.reciters = reciters;
fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n', 'utf8');

console.log(`Synced ${reciters.length} reciters -> reciters.json + meta.json`);
