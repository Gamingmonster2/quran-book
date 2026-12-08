import fs from 'node:fs';
const txt = fs.readFileSync('/tmp/qa-out2.txt', 'utf8').replace(/[^\x20-\x7E]/g, '').trim();
const j = JSON.parse(txt.trim());
console.log('SUMMARY:', JSON.stringify({ totalOld: j.totalOld, present: j.present, missing: j.missing, byKindMissing: Object.fromEntries(Object.entries(j.byKindMissing || {}).map(([k, v]) => [k, v.length])) }));
const miss = JSON.parse(fs.readFileSync('/tmp/qa-missing.json', 'utf8'));
const byKind = {};
for (const e of miss) { byKind[e.kind] = (byKind[e.kind] || []).concat([e.path]); }
console.log('MISSING COUNTS NOW:', JSON.stringify(Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, v.length]))));
for (const k of Object.keys(byKind)) {
  console.log('== ' + k);
  for (const p of byKind[k].slice(0, 10)) console.log('   ', JSON.stringify(p));
}
