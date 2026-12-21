// Recover media (videos/audio/links) for thin WordPress posts from the still-live
// old site, before the domain moves. Saves data/quranbook/inventory/old-post-media.json.
//
// Usage: node scripts/fetch-old-post-media.mjs [--force]

import fs from 'node:fs';
import path from 'node:path';

const FORCE = process.argv.includes('--force');
const ORIGIN = 'https://quranbook.org';
const OUT = path.join(process.cwd(), 'data', 'quranbook', 'inventory', 'old-post-media.json');
const CONCURRENCY = 4;
const DELAY_MS = 120;

const posts = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data/quranbook/raw/wp/posts.json'), 'utf8'));
const strip = (h) => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();

const thin = posts
  .filter((p) => p.status === 'publish' && p.type === 'post' && strip(p.content?.rendered).length < 120)
  .map((p) => ({ id: String(p.id), slug: p.slug, title: strip(p.title?.rendered), date: p.date }));

const cache = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
const todo = FORCE ? thin : thin.filter((p) => !cache[p.id]);
console.log('thin posts:', thin.length, '| to fetch:', todo.length);

function parse(html, post) {
  const uniq = (a) => [...new Set(a)];
  const iframes = uniq([...html.matchAll(/<iframe[^>]*src="([^"]+)"/gi)].map((m) => m[1].trim()));
  const media = uniq([
    ...[...html.matchAll(/<(?:audio|source|video)[^>]*src="([^"]+)"/gi)].map((m) => m[1].trim()),
    ...[...html.matchAll(/href="([^"]+\.mp3[^"]*)"/gi)].map((m) => m[1].trim()),
  ]);
  const ytLinks = uniq([...html.matchAll(/href="([^"]*(?:youtube\.com\/watch|youtu\.be\/)[^"]*)"/gi)].map((m) => m[1].trim()));
  const shortLinks = uniq([...html.matchAll(/href="(https?:\/\/(?:d\.pr|bit\.ly|goo\.gl|tinyurl\.com)[^"]*)"/gi)].map((m) => m[1].trim()));
  const entry = (html.match(/<div class="entry-content[^"]*">([\s\S]*?)<\/div>\s*(?:<\/article>|<footer)/i) || [])[1] || '';
  const text = strip(entry).slice(0, 2000);
  const ogImage = (html.match(/<meta property="og:image" content="([^"]+)"/i) || [])[1] || '';
  return { ...post, iframes, media, ytLinks, shortLinks, text, ogImage, fetchedAt: new Date().toISOString() };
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

let cursor = 0, done = 0, failed = 0;
async function worker() {
  while (cursor < todo.length) {
    const post = todo[cursor++];
    const url = ORIGIN + '/' + post.slug + '/';
    try {
      const html = await fetchWithRetry(url);
      cache[post.id] = parse(html, post);
    } catch (err) {
      failed++;
      console.log('FAIL', post.id, err.message);
    }
    done++;
    if (done % 20 === 0) {
      fs.writeFileSync(OUT, JSON.stringify(cache, null, 1), 'utf8');
      console.log(`progress ${done}/${todo.length} failed=${failed}`);
    }
    await new Promise((r) => setTimeout(r, DELAY_MS));
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
fs.writeFileSync(OUT, JSON.stringify(cache, null, 1), 'utf8');
const withMedia = Object.values(cache).filter((x) => x.iframes?.length || x.media?.length || x.ytLinks?.length).length;
console.log('finished. fetched:', done, '| failed:', failed, '| cached:', Object.keys(cache).length, '| with media:', withMedia);
