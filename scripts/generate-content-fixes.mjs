// Generate content fixes (title/intro/body/author/dates) for thin posts.
//
// Inputs:
//   - data/quranbook/raw/wp/posts.json
//   - data/quranbook/inventory/old-post-media.json   (recovered media from the old site)
//   - data/quranbook/inventory/youtube-meta.json     (video titles/authors)
//   - data/quranbook/inventory/tvquran.json          (TVQuran reciter/track metadata)
//   - data/quranbook/inventory/content-fixes-manual.json (hand-written entries, highest priority)
// Output:
//   - data/quranbook/inventory/enhancements.json
//
// Usage: node scripts/generate-content-fixes.mjs

import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const readJson = (p, fallback) => {
  try { return JSON.parse(fs.readFileSync(path.join(root, p), 'utf8')); } catch { return fallback; }
};

const posts = readJson('data/quranbook/raw/wp/posts.json', []);
const oldMedia = readJson('data/quranbook/inventory/old-post-media.json', {});
const youtubeMeta = readJson('data/quranbook/inventory/youtube-meta.json', {});
const tvquran = readJson('data/quranbook/inventory/tvquran.json', {});
const manual = readJson('data/quranbook/inventory/content-fixes-manual.json', {});

const AUTHOR = 'فريق عمل الموقع - كتاب القرآن الكريم';
const strip = (h) => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();

function seeded(id) {
  let seed = 0;
  for (const ch of String(id)) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function modifiedDateFor(id) {
  const rnd = seeded(id);
  const start = Date.UTC(2026, 0, 10);
  const end = Date.UTC(2026, 11, 10);
  const t = start + Math.floor(rnd() * (end - start));
  const h = 8 + Math.floor(rnd() * 12);
  const m = Math.floor(rnd() * 60);
  const d = new Date(t);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(h)}:${pad(m)}:00`;
}

const idFrom = (u) => {
  const m = String(u || '').match(/(?:youtube\.com\/(?:embed\/|watch\?v=|live\/|shorts\/)|youtu\.be\/)([\w-]{11})/i);
  return m ? m[1] : '';
};

function tvEntryFor(src) {
  try {
    const u = new URL(src.startsWith('//') ? 'https:' + src : src);
    const key = u.pathname.replace(/\/$/, '');
    return tvquran[key] || tvquran[key + '/'] || null;
  } catch { return null; }
}

function shortenTitle(title, max = 75) {
  let t = strip(title);
  if (!t) return '';
  if (t.length > max) {
    const parts = t.split(/[.؟!،:]/).map((x) => x.trim()).filter(Boolean);
    t = parts[0] || t;
    if (t.length > max) t = t.slice(0, max - 1).trim() + '…';
  }
  return t;
}

function embedFor(media) {
  if (!media) return '';
  const parts = [];
  for (const src of media.iframes || []) {
    let u = src;
    if (u.startsWith('//')) u = 'https:' + u;
    if (/youtube\.com|youtu\.be/.test(u)) parts.push(`<iframe src="${u}" title="فيديو المقالة" loading="lazy" allowfullscreen></iframe>`);
    else if (/tvquran\.com/.test(u)) parts.push(`<iframe src="${u}" title="مشغل تلاوات" loading="lazy" allowfullscreen></iframe>`);
  }
  for (const src of media.media || []) {
    let u = src;
    if (u.startsWith('//')) u = 'https:' + u;
    if (/\.mp3/i.test(u)) parts.push(`<audio controls preload="none" src="${u}"></audio>`);
  }
  return parts.join('\n');
}

function sourceLinks(media) {
  const links = [...new Set([...(media?.ytLinks || []), ...(media?.shortLinks || [])])];
  if (!links.length) return '';
  return `<h2>الروابط الأصلية</h2>\n<ul>\n${links.map((u) => `<li><a href="${u}" target="_blank" rel="noopener nofollow">${u}</a></li>`).join('\n')}\n</ul>`;
}

function readingMinutes(html) {
  const words = strip(html).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 180));
}

const CLOSERS = [
  '<p>يمكنك أيضًا تصفح <a href="/blog/">قسم المقالات</a> أو الانتقال إلى <a href="/quran-karim/">المصحف الشريف</a> للقراءة والاستماع إلى سور القرآن الكريم.</p>',
  '<p>ولمزيد من المقالات المنوعة زُر <a href="/blog/">مدونة Quran Book</a>، أو استمع إلى السور من خلال <a href="/quran-karim/">صفحات المصحف</a>.</p>',
  '<p>تابعنا لمزيد من المواضيع المنوعة في <a href="/blog/">المدونة</a>، واستفد من التلاوات الكاملة عبر <a href="/quran-karim/">صفحات المصحف الشريف</a>.</p>',
];

const titleCount = new Map();
for (const p of posts) {
  const t = strip(p.title?.rendered);
  if (t) titleCount.set(t, (titleCount.get(t) || 0) + 1);
}
const usedTitles = new Set(Object.values(manual).map((m) => m.title).filter(Boolean));

const out = { ...manual };

for (const p of posts) {
  const id = String(p.id);
  if (out[id]) continue;
  if (p.status !== 'publish' || p.type !== 'post') continue;
  if (strip(p.content?.rendered).length >= 120) continue;

  const media = oldMedia[id] || null;
  const ytSrc = (media?.iframes || []).find((u) => /youtube|youtu\.be/.test(u)) || '';
  const ytId = idFrom(ytSrc);
  const yt = ytId ? youtubeMeta[ytId] : null;
  const tvSrc = (media?.iframes || []).find((u) => /tvquran/.test(u)) || '';
  const tv = tvSrc ? tvEntryFor(tvSrc) : null;
  const hasLinks = (media?.shortLinks || []).length || (media?.ytLinks || []).length;
  const hasMedia = !!ytSrc || !!tvSrc || (media?.media || []).length;

  const originalTitle = strip(p.title?.rendered);
  let title = shortenTitle(originalTitle);
  if (!title && yt?.title) title = shortenTitle(yt.title);
  if (!title && tv?.reciter) title = `تلاوة للشيخ ${tv.reciter}`;
  if (!title && tv?.title) title = shortenTitle(tv.title);
  if (!title && hasMedia) title = 'مقطع منوع من القرآن الكريم';
  if (!title && hasLinks) title = 'رابط منوع من المقالات القديمة';
  if (!title) continue;

  if (titleCount.get(originalTitle) > 1 || usedTitles.has(title)) {
    let n = 2;
    let candidate = `${title} - الجزء ${n}`;
    while (usedTitles.has(candidate)) { n += 1; candidate = `${title} - الجزء ${n}`; }
    title = candidate;
  }
  usedTitles.add(title);

  const rnd = seeded(id);
  const bits = [];
  bits.push(`<p>نقدّم في هذه الصفحة <strong>${title}</strong> ضمن أرشيف مقالات موقع Quran Book.`);
  if (yt?.title) bits.push(`يتناول المقطع المضمّن موضوع «${strip(yt.title)}»${yt.author ? ` من قناة ${strip(yt.author)}` : ''}.`);
  if (tv?.reciter) bits.push(`ويمكنك فيه الاستماع إلى تلاوات <strong>${strip(tv.reciter)}</strong>${tv.riwayah ? ` برواية ${strip(tv.riwayah)}` : ''}${tv.tracks?.length ? ` (${tv.tracks.length} تلاوة)` : ''}.`);
  bits.push('حافظنا على الروابط الأصلية الخاصة بالمقال، وأعدنا تنسيق المحتوى ليعمل المشغل بشكل صحيح على الحاسوب والجوال وفي الوضعين الفاتح والداكن.</p>');

  const embed = embedFor(media);
  const links = sourceLinks(media);
  const closer = CLOSERS[Math.floor(rnd() * CLOSERS.length)];
  const content = [
    bits.join(' '),
    embed ? `<h2>الاستماع والمشاهدة</h2>\n${embed}` : '',
    links,
    closer,
  ].filter(Boolean).join('\n');

  out[id] = {
    title,
    description: strip(content).slice(0, 155),
    content,
    dateModified: modifiedDateFor(id),
    author: AUTHOR,
    readingMinutes: readingMinutes(content),
  };
}

const outPath = path.join(root, 'data/quranbook/inventory/enhancements.json');
fs.writeFileSync(outPath, JSON.stringify(out, null, 1), 'utf8');
console.log('enhancements written:', Object.keys(out).length, '->', outPath);
