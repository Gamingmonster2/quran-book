import fs from 'fs';
import path from 'path';

const BASE = 'https://quranbook.org/wp-json/wp/v2';
const OUT = path.resolve('data/quranbook/raw/wp');
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'quranbook-migration-inventory/1.0' } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  const total = res.headers.get('x-wp-total');
  const totalPages = res.headers.get('x-wp-totalpages');
  const data = await res.json();
  return { data, total: total ? Number(total) : null, totalPages: totalPages ? Number(totalPages) : null };
}

async function fetchAll(type, fields) {
  const perPage = 100;
  const firstUrl = `${BASE}/${type}?per_page=${perPage}&page=1${fields ? `&_fields=${encodeURIComponent(fields)}` : ''}`;
  const first = await fetchJson(firstUrl);
  let all = [...first.data];
  const pages = first.totalPages || 1;
  console.log(`${type}: total=${first.total} pages=${pages}`);
  for (let p = 2; p <= pages; p++) {
    const url = `${BASE}/${type}?per_page=${perPage}&page=${p}${fields ? `&_fields=${encodeURIComponent(fields)}` : ''}`;
    const { data } = await fetchJson(url);
    all.push(...data);
    if (p % 5 === 0 || p === pages) console.log(`  ${type} page ${p}/${pages} (${all.length})`);
    await sleep(150);
  }
  return { total: first.total, items: all };
}

const jobs = [
  ['posts', 'id,date,modified,slug,link,title,excerpt,content,categories,tags,featured_media,status,type'],
  ['pages', 'id,date,modified,slug,link,title,excerpt,content,parent,featured_media,status,type,menu_order'],
  ['categories', 'id,count,description,link,name,slug,parent,taxonomy'],
  ['tags', 'id,count,description,link,name,slug,taxonomy'],
  ['users', 'id,name,slug,link,description,url,avatar_urls'],
];

const summary = {};
for (const [type, fields] of jobs) {
  try {
    const r = await fetchAll(type, fields);
    fs.writeFileSync(path.join(OUT, `${type}.json`), JSON.stringify(r.items, null, 2));
    summary[type] = { total: r.total, fetched: r.items.length };
  } catch (e) {
    console.error(`ERROR ${type}:`, e.message);
    summary[type] = { error: e.message };
  }
}

// media totals only (can be large)
try {
  const m = await fetchJson(`${BASE}/media?per_page=1&_fields=id`);
  summary.media = { total: m.total };
  console.log(`media: total=${m.total}`);
} catch (e) {
  summary.media = { error: e.message };
}

fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2));
console.log('SUMMARY');
console.log(JSON.stringify(summary, null, 2));
