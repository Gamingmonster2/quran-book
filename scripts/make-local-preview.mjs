// Build a self-contained local preview of the Quranic Library (dist/local-preview.html)
// so the user can inspect the new design in the browser without running a server or publishing.
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dist = path.join(root, 'dist');
let html = fs.readFileSync(path.join(dist, 'the-quranic-library', 'index.html'), 'utf8');
const style = fs.readFileSync(path.join(dist, 'assets', 'css', 'style.css'), 'utf8').replace(/^\uFEFF/, '');
const media = fs.readFileSync(path.join(dist, 'assets', 'css', 'media.css'), 'utf8').replace(/^\uFEFF/, '');
const js = fs.readFileSync(path.join(dist, 'assets', 'js', 'enhancements.js'), 'utf8');
const mushafJs = fs.readFileSync(path.join(dist, 'assets', 'js', 'mushaf.js'), 'utf8');
const libIndex = fs.readFileSync(path.join(dist, 'assets', 'data', 'library-index.json'), 'utf8');

// Bundle all upstream Mushaf JSON files into one local JS file (file:// cannot fetch JSON without CORS)
const mushafDir = path.join(dist, 'assets', 'data', 'mushaf');
const bundle = {};
function collect(dir, prefix = '') {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    const rel = prefix + e.name;
    if (e.isDirectory()) collect(full, rel + '/');
    else bundle[rel] = fs.readFileSync(full, 'utf8').replace(/<\//g, '<\\/');
  }
}
if (fs.existsSync(mushafDir)) collect(mushafDir);
const bundlePath = path.join(dist, 'local-mushaf-bundle.js');
fs.writeFileSync(bundlePath,
  'window.__MUSHAF_LOCAL__=true;window.__MUSHAF_BUNDLE__=' + JSON.stringify(bundle).replace(/<\//g, '<\\/') + ';',
  'utf8');
console.log('Wrote mushaf-bundle.js', Object.keys(bundle).length, 'files,', fs.statSync(bundlePath).size, 'bytes');

// Inline CSS (keep Google font link absolute)
html = html.replace('<link rel="stylesheet" href="/assets/css/style.css">', `<style>\n${style}\n</style>`);
html = html.replace('<link rel="stylesheet" href="/assets/css/media.css">', `<style>\n${media}\n</style>`);

// Use embedded library index instead of fetch('/assets/data/library-index.json')
const shim = `<script>
window.__LOCAL_LIB_INDEX__ = ${libIndex};
(function(){
  const origFetch = window.fetch;
  window.fetch = function(input, init){
    const u = String(input && input.url ? input.url : input || '');
    if (u.includes('assets/data/library-index.json')) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve(window.__LOCAL_LIB_INDEX__) });
    }
    return origFetch.apply(this, arguments);
  };
})();
</script>`;
html = html.replace(/<script[^>]*src="\/assets\/js\/enhancements\.js"[^>]*><\/script>/, `${shim}\n<script>\n${js}\n</script>`);
html = html.replace(/<script[^>]*src="\/assets\/js\/mushaf\.js"[^>]*><\/script>/,
  `<script src="local-mushaf-bundle.js"></script>\n<script>\n${mushafJs}\n</script>`);

// Make local asset paths relative to dist/local-preview.html
html = html.replace(/src="\/assets\//g, 'src="assets/');
html = html.replace(/href="\/assets\//g, 'href="assets/');

// Anchor inner links to local preview or hash so viewing offline stays on the page
html = html.replace(/href="\/the-quranic-library\/"/g, 'href="local-preview.html"');

fs.writeFileSync(path.join(dist, 'local-preview.html'), html, 'utf8');
console.log('Wrote dist/local-preview.html', html.length, 'bytes');
