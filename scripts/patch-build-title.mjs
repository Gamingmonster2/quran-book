import fs from 'node:fs';

const file = 'C:/httpsquranbook.org/scripts/build.mjs';
let b = fs.readFileSync(file, 'utf8');

const old = `  .map((p) => ({ ...p, path: itemPath(p) }));
const pages = readJson('quranbook/raw/wp/pages.json')
  .filter((p) => p.status === 'publish' && p.type === 'page')
  .map((p) => ({ ...p, path: itemPath(p) }));`;

const neu = `  .map((p) => ({
    ...p,
    path: itemPath(p),
    title: typeof p.title === 'string' ? p.title : (p.title?.rendered || ''),
    content: typeof p.content === 'string' ? p.content : (p.content?.rendered || ''),
    excerpt: typeof p.excerpt === 'string' ? p.excerpt : (p.excerpt?.rendered || ''),
  }));
const pages = readJson('quranbook/raw/wp/pages.json')
  .filter((p) => p.status === 'publish' && p.type === 'page')
  .map((p) => ({
    ...p,
    path: itemPath(p),
    title: typeof p.title === 'string' ? p.title : (p.title?.rendered || ''),
    content: typeof p.content === 'string' ? p.content : (p.content?.rendered || ''),
    excerpt: typeof p.excerpt === 'string' ? p.excerpt : (p.excerpt?.rendered || ''),
  }));`;

if (!b.includes(old)) {
  console.log('NOT FOUND');
  process.exit(2);
}
fs.writeFileSync(file, b.replace(old, neu));
console.log('ok');
