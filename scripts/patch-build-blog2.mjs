import fs from 'node:fs';

const file = 'C:/httpsquranbook.org/scripts/build.mjs';
let b = fs.readFileSync(file, 'utf8');
const old = "if (p.path === '/blog/' && !(p.content || '').trim()) continue;";
const neu = "const pContent = typeof p.content === 'string' ? p.content : (p.content?.rendered || ''); if (p.path === '/blog/' && !String(pContent).trim()) continue;";
if (!b.includes(old)) {
  console.log('NOT FOUND');
  process.exit(2);
}
fs.writeFileSync(file, b.replace(old, neu));
console.log('ok');
