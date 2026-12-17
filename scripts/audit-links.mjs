// Audit the built site against the URL contract + legacy asset references.
// Usage: node scripts/audit-links.mjs
import fs from 'node:fs';
import path from 'node:path';

const contract = JSON.parse(fs.readFileSync('data/quranbook/inventory/url-contract.json', 'utf8'));
const oldUrls = JSON.parse(fs.readFileSync('data/quranbook/inventory/old-urls.json', 'utf8'));

const dist = path.join(process.cwd(), 'dist');
const exists = (p) => fs.existsSync(p);

function pathExists(urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  const asDir = path.join(dist, clean, 'index.html');
  if (exists(asDir)) return true;
  const asFile = path.join(dist, clean);
  if (exists(asFile) && fs.statSync(asFile).isFile()) return true;
  return false;
}

let keep = 0, keepOk = 0, redirect = 0, redirectOk = 0;
const missingKeep = [];
const missingRedirect = [];
for (const e of contract) {
  if (e.status === 'keep') {
    keep++;
    if (pathExists(e.old_path)) keepOk++; else missingKeep.push(e.old_path);
  } else if (e.status === 'redirect') {
    redirect++;
    // redirects are served by Functions; the target page should exist
    if (pathExists(e.new_path)) redirectOk++; else missingRedirect.push(e.old_path + ' -> ' + e.new_path);
  }
}
console.log('URL CONTRACT:');
console.log('  keep pages:', keep, '| present in dist:', keepOk, '| missing:', missingKeep.length);
console.log('  redirects:', redirect, '| target present:', redirectOk, '| target missing:', missingRedirect.length);
missingKeep.slice(0, 25).forEach((u) => console.log('   MISSING KEEP', u));
missingRedirect.slice(0, 25).forEach((u) => console.log('   MISSING REDIRECT TARGET', u));

// old URLs inventory
const list = Array.isArray(oldUrls) ? oldUrls : (oldUrls.urls || []);
console.log('\nOLD URL INVENTORY:', list.length);

// Legacy asset references in built HTML
let htmlRefs = 0, htmlUnique = new Set(), assetMissing = [];
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.html')) {
      const s = fs.readFileSync(p, 'utf8');
      for (const m of s.matchAll(/(?:src|href)="([^"]*)"/g)) {
        let u = m[1];
        if (!u.includes('wp-content/uploads')) continue;
        if (u.startsWith('http') && !u.includes('quranbook.org')) continue;
        if (u.startsWith('https://quranbook.org')) u = u.slice('https://quranbook.org'.length);
        if (!u.startsWith('/wp-content/')) continue;
        htmlRefs++;
        htmlUnique.add(u.split('?')[0]);
        const local = path.join(dist, decodeURIComponent(u.split('?')[0]));
        if (!exists(local)) assetMissing.push(u);
      }
    }
  }
}
walk(dist);
console.log('\nLEGACY ASSET REFS: total', htmlRefs, '| unique', htmlUnique.size, '| missing in dist:', assetMissing.length);
[...new Set(assetMissing)].slice(0, 25).forEach((u) => console.log('   MISSING ASSET', u));
