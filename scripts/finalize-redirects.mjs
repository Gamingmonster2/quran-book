import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dist = path.join(root, 'dist');
const old = JSON.parse(fs.readFileSync(path.join(root, 'data', 'quranbook', 'inventory', 'old-urls.json'), 'utf8'));
const posts = JSON.parse(fs.readFileSync(path.join(root, 'data', 'quranbook', 'raw', 'wp', 'posts.json'), 'utf8'));

const newPaths = new Set();
function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name === 'index.html') newPaths.add('/' + path.relative(dist, path.dirname(p)).split(path.sep).join('/') + '/');
  }
}
walk(dist);

const missing = [];
const contract = [];
const redirects = [];
for (const e of old) {
  const p = (e.path || '').startsWith('/') ? e.path : '/' + e.path;
  const norm = p !== '/' && p.endsWith('/') ? p : p + '/';
  const decNorm = norm.replace(/%[0-9a-fA-F]{2}/g, (m) => decodeURIComponent(m));
  const found = [...newPaths].some((np) => np === norm || np === decNorm);
  let status = 'keep';
  let to = norm;
  if (!found) {
    status = 'redirect';
    to = '/blog/';
  }
  contract.push({ old_url: e.url, old_path: e.path, new_path: e.path, status, type: e.kind, notes: found ? '' : 'not built -> blog index' });
  if (status === 'redirect') {
    redirects.push({ from: norm, to, status: 301, type: 'path' });
  }
}

// Query-based legacy redirects: /?p=<postId> -> post path (old WordPress style).
const queryRedirects = [];
for (const p of posts) {
  if (p.status !== 'publish') continue;
  let pth = '';
  try {
    const u = new URL(p.link || '');
    let path = u.pathname || '/';
    try { path = decodeURI(path); } catch {}
    path = path.replace(/\/+$/, '') || '/';
    if (path !== '/' && !path.endsWith('/')) path = path + '/';
    pth = path;
  } catch {
    pth = '/' + (p.slug || '') + '/';
  }
  queryRedirects.push({ from: '/?p=' + p.id, to: pth, status: 301, type: 'query' });
}


// Query-based legacy redirects: /?page_id=<id> -> page path
const pagesRaw = JSON.parse(fs.readFileSync(path.join(root, 'data', 'quranbook', 'raw', 'wp', 'pages.json'), 'utf8'));
for (const pg of pagesRaw) {
  if (pg.status !== 'publish') continue;
  let pth = '';
  try {
    const u = new URL(pg.link || '');
    let pathName = u.pathname || '/';
    try { pathName = decodeURI(pathName); } catch {}
    pathName = pathName.replace(/\/+$/, '') || '/';
    if (pathName !== '/' && !pathName.endsWith('/')) pathName = pathName + '/';
    pth = pathName;
  } catch {
    pth = '/' + (pg.slug || '') + '/';
  }
  queryRedirects.push({ from: '/?page_id=' + pg.id, to: pth, status: 301, type: 'query' });
}
fs.writeFileSync(path.join(root, 'data', 'quranbook', 'inventory', 'redirects.json'), JSON.stringify([...queryRedirects, ...redirects], null, 2) + '\n');
fs.writeFileSync(path.join(root, 'data', 'quranbook', 'inventory', 'url-contract.json'), JSON.stringify(contract, null, 2) + '\n');

const byKind = {};
for (const r of contract) { byKind[r.type] = (byKind[r.type] || 0) + 1; }
const statusCount = {};
for (const r of contract) { statusCount[r.status] = (statusCount[r.status] || 0) + 1; }
console.log(JSON.stringify({ total: contract.length, statusCount, byKind, queryRedirects: queryRedirects.length, pathRedirects: redirects.length }));
