import fs from 'node:fs';

const file = 'C:/httpsquranbook.org/src/template.html';
let t = fs.readFileSync(file, 'utf8');
const before = t;

// Replace header brand block (current actual form)
const oldBrand = `      <a class="brand" href="/" aria-label="{{SITE_NAME}} - الرئيسية">
        <img class="brand__logo" src="/assets/img/logo.webp" width="56" height="56" alt="" fetchpriority="high" decoding="async">
        <span>{{SITE_NAME}}</span>
      </a>`;
const newBrand = `      <a class="brand" href="/" aria-label="{{SITE_NAME}} - الرئيسية">
        <span class="brand__name">{{SITE_NAME}}</span>
      </a>`;
if (t.includes(oldBrand)) {
  t = t.replace(oldBrand, newBrand);
} else {
  // fallback: remove any remaining logo.webp img tag
  t = t.replace(/\s*<img[^>]*logo\.webp[^>]*>\s*/g, '\n        ');
}

// Also fix favicon if still pointing at logo.webp
t = t.replace(/<link rel="icon" href="\/assets\/img\/logo\.webp" type="image\/webp">/g,
  '<link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">');

fs.writeFileSync(file, t);
console.log('changed', t !== before);
console.log('has logo.webp', t.includes('logo.webp'));
console.log('has favicon.svg', t.includes('favicon.svg'));
