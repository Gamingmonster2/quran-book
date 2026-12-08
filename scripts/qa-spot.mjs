import fs from 'node:fs';

const h = fs.readFileSync('C:/httpsquranbook.org/dist/404.html', 'utf8');
console.log({
  logoWebp: h.includes('logo.webp'),
  asma: h.includes('/أسماء-الله-الحسنى/'),
  readers: h.includes('/قراء-القران-الكريم/'),
  oldBlog: h.includes('/المدونه/'),
  blog: h.includes('href="/blog/"'),
  contact: h.includes('href="/contact/"'),
  library: h.includes('/the-quranic-library/'),
  faviconSvg: h.includes('favicon.svg'),
});

const blog = fs.readFileSync('C:/httpsquranbook.org/dist/blog/index.html', 'utf8');
console.log('blog is archive index:', blog.includes('أرشيف المقالات') || blog.includes('class="grid"'));
console.log('blog has canonical /blog/:', blog.includes('rel="canonical" href="https://quranbook.org/blog/"'));

const home = fs.readFileSync('C:/httpsquranbook.org/dist/index.html', 'utf8');
console.log('home title:', (home.match(/<title>([^<]*)<\/title>/) || [])[1]);
console.log('home has logo.webp:', home.includes('logo.webp'));

const contactJs = fs.readFileSync('C:/httpsquranbook.org/functions/api/contact.js', 'utf8');
console.log('contact has Quran Voice:', contactJs.includes('Quran Voice'));
console.log('contact has garbled:', /�/.test(contactJs));
console.log('contact default site:', (contactJs.match(/cleanValue\(env\.SITE_NAME, LIMITS\.siteName\) \|\| '([^']+)'/)||[])[1]);

const routes = JSON.parse(fs.readFileSync('C:/httpsquranbook.org/dist/_routes.json', 'utf8'));
console.log('routes include blog/page prefix:', routes.include.includes('/blog/') || routes.include.some(x=>x.includes('blog')));
console.log('routes:', JSON.stringify(routes));

const map = fs.readFileSync('C:/httpsquranbook.org/functions/_lib/redirect-map.js', 'utf8');
const obj = JSON.parse(map.match(/export const redirectMap = ([\s\S]*);\n/)[1]);
console.log('redirect map counts:', {byId:Object.keys(obj.byId).length, byPageId:Object.keys(obj.byPageId).length, byPath:Object.keys(obj.path).length});

const contract = JSON.parse(fs.readFileSync('C:/httpsquranbook.org/data/quranbook/inventory/url-contract.json', 'utf8'));
const statuses = {};
for (const r of contract) statuses[r.status]=(statuses[r.status]||0)+1;
console.log('contract:', {total:contract.length, statuses});
