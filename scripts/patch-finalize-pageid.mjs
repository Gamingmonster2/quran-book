import fs from 'node:fs';
import path from 'node:path';

const file = 'C:/httpsquranbook.org/scripts/finalize-redirects.mjs';
let b = fs.readFileSync(file, 'utf8');
if (b.includes('page_id')) { console.log('already'); process.exit(0); }

const marker = `fs.writeFileSync(path.join(root, 'data', 'quranbook', 'inventory', 'redirects.json'), JSON.stringify([...queryRedirects, ...redirects], null, 2) + '\\n');`;
const add = `
// Query-based legacy redirects: /?page_id=<id> -> page path
const pagesRaw = JSON.parse(fs.readFileSync(path.join(root, 'data', 'quranbook', 'raw', 'wp', 'pages.json'), 'utf8'));
for (const pg of pagesRaw) {
  if (pg.status !== 'publish') continue;
  let pth = '';
  try {
    const u = new URL(pg.link || '');
    let pathName = u.pathname || '/';
    try { pathName = decodeURI(pathName); } catch {}
    pathName = pathName.replace(/\\/+$/, '') || '/';
    if (pathName !== '/' && !pathName.endsWith('/')) pathName = pathName + '/';
    pth = pathName;
  } catch {
    pth = '/' + (pg.slug || '') + '/';
  }
  queryRedirects.push({ from: '/?page_id=' + pg.id, to: pth, status: 301, type: 'query' });
}
`;
if (!b.includes(marker)) { console.log('NO MARKER'); process.exit(2); }
fs.writeFileSync(file, b.replace(marker, add + marker));
console.log('ok');
