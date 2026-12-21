// Fetch TVQuran embeddable pages once and cache their metadata/tracks.
// The build then renders a native <audio> player instead of the external iframe.
//
// Usage:
//   node scripts/fetch-tvquran.mjs          # fetch missing pages
//   node scripts/fetch-tvquran.mjs --force  # refetch everything

import fs from 'node:fs';
import path from 'node:path';

const FORCE = process.argv.includes('--force');
const ORIGIN = 'https://www.tvquran.com';
const CACHE_PATH = path.join(process.cwd(), 'data', 'quranbook', 'inventory', 'tvquran.json');
const CONCURRENCY = 4;
const DELAY_MS = 120;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

function addUrl(set, raw) {
  let u = String(raw || '').trim();
  if (!u) return;
  if (u.startsWith('//')) u = 'https:' + u;
  try { set.add(new URL(u).pathname.replace(/\/$/, '')); } catch { /* ignore */ }
}

function collectPaths() {
  const set = new Set();
  for (const file of walk(path.join(process.cwd(), 'dist'))) {
    const s = fs.readFileSync(file, 'utf8');
    for (const m of s.matchAll(/<iframe[^>]*src="([^"]*tvquran\.com[^"]*)"/g)) addUrl(set, m[1]);
  }
  // Also include TVQuran players recovered from the old WordPress site.
  const recoveredPath = path.join(process.cwd(), 'data', 'quranbook', 'inventory', 'old-post-media.json');
  if (fs.existsSync(recoveredPath)) {
    const recovered = JSON.parse(fs.readFileSync(recoveredPath, 'utf8'));
    for (const post of Object.values(recovered)) {
      for (const src of post.iframes || []) if (/tvquran\.com/.test(src)) addUrl(set, src);
    }
  }
  return [...set].sort();
}

function clean(v) {
  return String(v || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

function parsePage(html, pageUrl) {
  const h2 = clean((html.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i) || [])[1] || '');
  let reciter = h2;
  let riwayah = '';
  const dash = h2.split(' - ');
  if (dash.length >= 2) {
    reciter = dash[0].trim();
    riwayah = dash.slice(1).join(' - ').trim();
  }
  const tracks = [];
  const seen = new Set();
  for (const art of html.matchAll(/<article[^>]*id="playercell-\d+"[\s\S]*?<\/article>/gi)) {
    const block = art[0];
    const title = clean((block.match(/<h4[^>]*>([\s\S]*?)<\/h4>/i) || [])[1] || '');
    const file = (block.match(/data-file="([^"]+)"/i) || [])[1] || '';
    let src = file.trim();
    if (src.startsWith('//')) src = 'https:' + src;
    if (!src || seen.has(src)) continue;
    seen.add(src);
    tracks.push({ title, src, page: pageUrl });
  }
  return {
    url: pageUrl,
    title: h2 || clean((html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || ''),
    reciter,
    riwayah,
    category: '',
    kind: tracks.length > 1 ? 'collection' : 'single',
    tracks,
    sourceUrl: pageUrl.replace(/\/embeddable$/, '').replace(/_embeddable$/, ''),
    fetchedAt: new Date().toISOString(),
  };
}

async function fetchWithRetry(url, tries = 3) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 30000);
      const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; quranbook-org/1.0)' }, signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
    }
  }
  throw lastErr;
}

const cache = fs.existsSync(CACHE_PATH) ? JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8')) : {};
const all = collectPaths();
const todo = FORCE ? all : all.filter((p) => !cache[p]);
console.log('pages total:', all.length, '| to fetch:', todo.length);

let done = 0;
let failed = 0;
let cursor = 0;

async function worker() {
  while (cursor < todo.length) {
    const p = todo[cursor++];
    const url = ORIGIN + p;
    try {
      const html = await fetchWithRetry(url);
      cache[p] = parsePage(html, url);
    } catch (err) {
      failed++;
      console.log('FAIL', p, err.message);
    }
    done++;
    if (done % 10 === 0) {
      fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 1), 'utf8');
      console.log(`progress ${done}/${todo.length} (failed ${failed})`);
    }
    await new Promise((r) => setTimeout(r, DELAY_MS));
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, worker));
fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 1), 'utf8');
const withTracks = Object.values(cache).filter((x) => x.tracks && x.tracks.length).length;
console.log('finished. fetched:', done, '| failed:', failed, '| cached with tracks:', withTracks, '| total cached:', Object.keys(cache).length);
