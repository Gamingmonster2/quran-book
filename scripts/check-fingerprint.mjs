import fs from 'fs';
import crypto from 'crypto';

const quranbookPosts = JSON.parse(fs.readFileSync('C:\\httpsquranbook.org\\data\\quranbook\\raw\\wp\\posts.json', 'utf8'));
const quranvoicePosts = JSON.parse(fs.readFileSync('C:\\quranvoice\\repo\\data\\posts.json', 'utf8'));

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
const fingerprint = (p) => crypto.createHash('sha1').update(normText(contentText(p))).digest('hex');

const normPath = (v) => { try { const u = new URL(v); return (u.pathname || '/').replace(/\/+$/, '') || '/'; } catch { return v; } };
const qbm = new Map(quranbookPosts.map((p) => [normPath(p.link), p]));
const qvm = new Map(quranvoicePosts.map((p) => [normPath(p.link || p.path), p]));
let exact = 0, near = 0, pairs = [];
for (const [path, qb] of qbm) {
  const qv = qvm.get(path);
  if (!qv) continue;
  const qbT = normText(contentText(qb));
  const qvT = normText(contentText(qv));
  if (qbT === qvT) exact++;
  const a = fingerprint(qb), b = fingerprint(qv);
  if (a === b) exact++;
  if (qbT.length > 0 && qvT.length > 0 && qbT.length === qvT.length) near++;
  if (pairs.length < 5) pairs.push({ path, qbId: qb.id, qvId: qv.id, qbLen: qbT.length, qvLen: qvT.length, equal: qbT === qvT });
}
console.log('pairs with normalized text exactly equal:', exact);
console.log('pairs with equal normalized length:', near);
console.log(JSON.stringify(pairs, null, 2));
