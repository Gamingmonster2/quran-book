import fs from 'node:fs';

const file = 'C:/httpsquranbook.org/src/template.html';
let t = fs.readFileSync(file, 'utf8');
const old = `      <nav class="nav-links" aria-label="التنقل الرئيسي">
        <a href="/">الرئيسية</a>
        <a href="/blog/">المدونة</a>
        <a href="/أسماء-الله-الحسنى/">الأسماء الحسنى</a>
        <a href="/من-نحن/">من نحن</a>
        <a href="/الخصوصية/">الخصوصية</a>
        <a href="#site-contact">تواصل</a>
      </nav>`;
const neu = `      <nav class="nav-links" aria-label="التنقل الرئيسي">
        <a href="/">الرئيسية</a>
        <a href="/blog/">المدونة</a>
        <a href="/the-quranic-library/">المكتبة القرآنية</a>
        <a href="/about/">من نحن</a>
        <a href="/contact/">تواصل</a>
      </nav>`;
if (!t.includes(old)) { console.log('NOT FOUND'); process.exit(2); }
fs.writeFileSync(file, t.replace(old, neu));
console.log('ok');
