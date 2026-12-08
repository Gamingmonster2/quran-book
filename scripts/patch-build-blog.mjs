import fs from 'node:fs';

const file = 'C:/httpsquranbook.org/scripts/build.mjs';
let b = fs.readFileSync(file, 'utf8');
const before = b;

const old = `for (const p of pages) generateContentPage(p, 'page');`;
const neu = `for (const p of pages) {
  // /blog/ exists as an empty WP page in the source but is also the blog archive URL.
  // Keep the archive index authoritative to avoid overwrite/collision while preserving the URL.
  if (p.path === '/blog/' && !(p.content || '').trim()) continue;
  generateContentPage(p, 'page');
}`;
if (!b.includes(old)) {
  console.log('NOT FOUND');
  process.exit(2);
}
b = b.replace(old, neu);
fs.writeFileSync(file, b);
console.log('changed', b !== before);
