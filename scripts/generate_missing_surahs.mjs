import fs from 'node:fs';

const postsPath = 'C:/httpsquranbook.org/data/quranbook/raw/wp/posts.json';
const idxPath = 'C:/httpsquranbook.org/data/quran/index.json';
const outPath = 'C:/httpsquranbook.org/data/quranbook/generated-surah-posts.json';

const posts = JSON.parse(fs.readFileSync(postsPath, 'utf8'));
const index = JSON.parse(fs.readFileSync(idxPath, 'utf8'));
const names = index.names;

function normAr(str=''){return String(str).replace(/[إأآٱ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/ء/g,'').replace(/[\u064B-\u0652\u0670\u0640]/g,'').replace(/\s+/g,' ').trim();}
const lookup = new Map(names.map((n,i)=>[normAr(n), i+1]));
function detect(item){
  const rawTitle = String(item?.title?.rendered || '');
  const rawSlug = decodeURIComponent(item?.slug || '');
  const hay = [rawTitle, rawSlug, item?.link].filter(Boolean).join(' ');
  const n = normAr(hay);
  const slugN = normAr(rawSlug.replace(/[-_/]+/g,' '));
  const sorted = [...lookup.entries()].sort((a,b)=>b[0].length-a[0].length);
  for (const [name,num] of sorted){
    const nameN = normAr(name);
    const noAl = nameN.replace(/^ال/,'');
    const patterns = [
      'سوره ' + nameN,
      'سورة ' + nameN,
      'سوره ال ' + noAl,
      'سورة ال ' + noAl,
      'سوره ال'+noAl,
      'سورة ال'+noAl,
    ];
    if (patterns.some(p => n.includes(p))) return num;
    if (patterns.some(p => slugN.includes(p))) return num;
  }
  return null;
}

const by = new Map();
for (const p of posts){ const n = detect(p); if (n) by.set(n, true); }
const missing = [];
for (let i=1;i<=114;i++) if (!by.has(i)) missing.push(i);

function pad2(n){ return String(n).padStart(2,'0'); }
function toSlug(name){
  // Arabic slug, spaces to dashes
  return `سورة-${name.replace(/\s+/g,'-')}-مكتوبة-كاملة`;
}
function encSlug(s){
  // encode like WP: encodeURIComponent but keep hyphens readable? WP keeps percent-encoded utf8
  return encodeURIComponent(s).toLowerCase();
}

// Spread over ~90 days ending 2026-04-10 (past 3 months) with deterministic spacing
const end = new Date('2026-04-10T09:00:00Z');
const start = new Date('2026-01-12T09:00:00Z');
const totalMs = end - start;
const out = [];
missing.forEach((num, idx) => {
  const name = names[num-1];
  const t = new Date(start.getTime() + Math.round((idx * totalMs) / Math.max(1, missing.length-1)));
  // vary time a bit
  t.setUTCHours(7 + (idx % 12), (idx*7)%60, (idx*13)%60, 0);
  const iso = t.toISOString().replace('.000Z','');
  const slug = encSlug(toSlug(name));
  const path = `/${slug}/`;
  out.push({
    id: 90000 + num,
    date: iso,
    date_gmt: iso,
    modified: iso,
    modified_gmt: iso,
    slug: slug,
    status: 'publish',
    type: 'post',
    link: `https://quranbook.org${path}`,
    title: { rendered: `سورة ${name} مكتوبة كاملة بالتشكيل` },
    content: { rendered: '' },
    excerpt: { rendered: '' },
    categories: [1041],
    tags: [],
    generated: true,
    surahNumber: num
  });
});

fs.mkdirSync('C:/httpsquranbook.org/data/quranbook', { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(out, null, 2), 'utf8');
console.log('missing', missing.length);
console.log('written', out.length);
console.log('first', out[0].title.rendered, out[0].date, out[0].link);
console.log('last', out[out.length-1].title.rendered, out[out.length-1].date, out[out.length-1].link);
