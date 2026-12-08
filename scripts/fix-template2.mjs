import fs from 'node:fs';

const file = 'C:/httpsquranbook.org/src/template.html';
let t = fs.readFileSync(file, 'utf8');
const before = t;

t = t.replace(
  `        <img class="brand__logo" src="/assets/img/logo.webp" width="56" height="56" alt="" fetchpriority="high" decoding="async">\n        <span class="brand__name">{{SITE_NAME}}</span>`,
  `        <span class="brand__name" aria-label="{{SITE_NAME}}">{{SITE_NAME}}</span>`
);

t = t.replace(
  `  <link rel="icon" href="/assets/img/logo.webp" type="image/webp">`,
  `  <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">`
);

t = t.replace(
  `      <p class="muted">محتوى قرآني وإسلامي - تم نقله إلى بنية ثابتة سريعة. الآيات من بيانات Quran Gateway (EDC) بصيغة ثابتة.</p>`,
  `      <p class="muted">محتوى قرآني وإسلامي - بنية ثابتة سريعة لتصفح مريح.</p>`
);

fs.writeFileSync(file, t);
console.log('changed', t !== before);
console.log('has logo.webp', t.includes('logo.webp'));
