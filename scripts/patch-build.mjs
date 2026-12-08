import fs from 'node:fs';

const file = 'C:/httpsquranbook.org/scripts/build.mjs';
let b = fs.readFileSync(file, 'utf8');
const before = b;

const old = `    <nav class="not-found__links" aria-label="روابط سريعة">
      <a href="/أسماء-الله-الحسنى/">أسماء الله الحسنى</a>
      <a href="/قراء-القران-الكريم/">قراء القرآن</a>
      <a href="/المدونه/">المدونة</a>
      <a href="/من-نحن/">من نحن</a>
      <a href="/#site-contact">اكتب لنا رسالة</a>
    </nav>`;

const neu = `    <nav class="not-found__links" aria-label="روابط سريعة">
      <a href="/blog/">المدونة</a>
      <a href="/contact/">تواصل معنا</a>
      <a href="/about/">من نحن</a>
      <a href="/the-quranic-library/">المكتبة القرآنية</a>
      <a href="/#site-contact">اكتب لنا رسالة</a>
    </nav>`;

if (!b.includes(old)) {
  console.log('NOT FOUND');
  process.exit(2);
}
b = b.replace(old, neu);
b = b.replace('\ngenerateQuranPages();\n', '\n');
b = b.replace("const quran = readJsonOptional('quranbook/inventory/quran-gateway.json');\n", '');

fs.writeFileSync(file, b);
console.log('changed', b !== before);
console.log('has quran link', b.includes('href="/quran/"'));
console.log('has generateQuranPages', b.includes('generateQuranPages'));
console.log('has أسماء-الله-الحسنى in 404', b.includes('href="/أسماء-الله-الحسنى/">'));
