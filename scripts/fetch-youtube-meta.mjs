// Fetch titles/authors for embedded YouTube videos via the public oEmbed
// endpoint and cache them in data/quranbook/inventory/youtube-meta.json.
//
// Usage: node scripts/fetch-youtube-meta.mjs [--force]

import fs from 'node:fs';
import path from 'node:path';

const FORCE = process.argv.includes('--force');
const OUT = path.join(process.cwd(), 'data', 'quranbook', 'inventory', 'youtube-meta.json');
const CONCURRENCY = 4;
const DELAY_MS = 120;

const idFrom = (u) => {
  const m = String(u || '').match(/(?:youtube\.com\/(?:embed\/|watch\?v=|live\/|shorts\/)|youtu\.be\/)([\w-]{11})/i);
  return m ? m[1] : '';
};

const ids = new Set();
const recoveredPath = path.join(process.cwd(), 'data', 'quranbook', 'inventory', 'old-post-media.json');
if (fs.existsSync(recoveredPath)) {
  const recovered = JSON.parse(fs.readFileSync(recoveredPath, 'utf8'));
  for (const post of Object.values(recovered)) {
    for (const u of post.iframes || []) { const id = idFrom(u); if (id) ids.add(id); }
    for (const u of post.ytLinks || []) { const id = idFrom(u); if (id) ids.add(id); }
  }
}
const meta = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
const todo = [...ids].filter((id) => FORCE || !meta[id]);
console.log('youtube ids:', ids.size, '| to fetch:', todo.length);

let cursor = 0, done = 0, failed = 0;
async function worker() {
  while (cursor < todo.length) {
    const id = todo[cursor++];
    try {
      const url = `https://www.youtube.com/oembed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}&format=json`;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 20000);
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const j = await res.json();
      meta[id] = { title: j.title || '', author: j.author_name || '' };
    } catch (err) {
      failed++;
    }
    done++;
    if (done % 20 === 0) {
      fs.writeFileSync(OUT, JSON.stringify(meta, null, 1), 'utf8');
      console.log(`progress ${done}/${todo.length} failed=${failed}`);
    }
    await new Promise((r) => setTimeout(r, DELAY_MS));
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
fs.writeFileSync(OUT, JSON.stringify(meta, null, 1), 'utf8');
console.log('finished. fetched:', done, '| failed:', failed, '| cached:', Object.keys(meta).length);
