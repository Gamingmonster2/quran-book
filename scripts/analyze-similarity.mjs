import fs from 'fs';

const quranbookPosts = JSON.parse(fs.readFileSync('C:\\httpsquranbook.org\\data\\quranbook\\raw\\wp\\posts.json', 'utf8'));
const quranvoicePosts = JSON.parse(fs.readFileSync('C:\\quranvoice\\repo\\data\\posts.json', 'utf8'));

const normPath = (v) => { try { const u = new URL(v); return (u.pathname || '/').replace(/\/+$/, '') || '/'; } catch { return v; } };
const normText = (value = '') => {
  const raw = typeof value === 'string' ? value : JSON.stringify(value ?? '');
  const t = raw
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&#39;/g, "'").replace(/&#8211;/g, '-');
  return t.replace(/\s+/g, ' ').trim();
};
const contentText = (p) => {
  const c = p?.content;
  if (Array.isArray(c)) return c.map((b) => JSON.stringify(b)).join('\n');
  if (c && typeof c === 'object') return c.rendered ?? '';
  return typeof c === 'string' ? c : '';
};
const words = (s) => new Set(String(s).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff ]/gi, ' ').split(/\s+/).filter((w) => w.length > 2));

const qbm = new Map(quranbookPosts.map((p) => [normPath(p.link), p]));
const qvm = new Map(quranvoicePosts.map((p) => [normPath(p.link || p.path), p]));
const overlaps = [];
for (const [path, qb] of qbm) {
  const qv = qvm.get(path);
  if (!qv) continue;
  const qbT = normText(contentText(qb));
  const qvT = normText(contentText(qv));
  const wb = words(qbT);
  const wv = words(qvT);
  const inter = [...wb].filter((w) => wv.has(w));
  const jac = wb.size && wv.size ? inter.length / Math.min(wb.size, wv.size) : 0;
  overlaps.push({ path, qbId: qb.id, qvId: qv.id, title: normText(qb.title?.rendered || qb.title || ''), qbLen: qbT.length, qvLen: qvT.length, jac: Math.round(jac * 1000) / 1000, qbStatus: qb.status });
}
overlaps.sort((a, b) => b.jac - a.jac);
const countIn = (lo, hi) => overlaps.filter((o) => o.jac >= lo && o.jac < hi).length;
console.log('total overlaps:', overlaps.length);
console.log('jac [0,0.05):', countIn(0, 0.05));
console.log('jac [0.05,0.15):', countIn(0.05, 0.15));
console.log('jac [0.15,0.3):', countIn(0.15, 0.3));
console.log('jac [0.3,0.6):', countIn(0.3, 0.6));
console.log('jac [0.6,0.95):', countIn(0.6, 0.95));
console.log('jac [0.95,2):', countIn(0.95, 2));
console.log('HIGH (jac>=0.3):', overlaps.filter((o) => o.jac >= 0.3).length);
console.log('VERY HIGH (jac>=0.6):', overlaps.filter((o) => o.jac >= 0.6).length);
console.log('EXACT (jac>=0.95):', overlaps.filter((o) => o.jac >= 0.95).length);
console.log('TOP 12 by similarity:');
for (const o of overlaps.slice(0, 12)) console.log(JSON.stringify(o));
fs.writeFileSync('C:\\httpsquranbook.org\\data\\quranbook\\inventory\\content-similarity.json', JSON.stringify(overlaps, null, 2));
