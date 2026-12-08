import fs from 'node:fs';

function info(p) {
  const f = 'C:/httpsquranbook.org/dist' + p + 'index.html';
  if (!fs.existsSync(f)) return { p, exists: false };
  const h = fs.readFileSync(f, 'utf8');
  const m = (r) => (h.match(r) || [])[1] || '';
  return {
    p,
    exists: true,
    title: m(/<title>([^<]*)<\/title>/),
    canonical: m(/rel="canonical" href="([^"]+)"/),
    ogType: m(/property="og:type" content="([^"]+)"/),
    noObj: !h.includes('[object Object]'),
    hasLogo: h.includes('logo.webp'),
    faviconSvg: h.includes('favicon.svg'),
  };
}

const paths = [
  '/',
  '/blog/',
  '/about/',
  '/contact/',
  '/the-quranic-library/',
  '/سورة-الإسراء-مكتوبة/',
  '/tag/القرآن-الكريم/',
  '/category/الي-محمد/',
];
for (const p of paths) console.log(JSON.stringify(info(p)));

// check 404
const h = fs.readFileSync('C:/httpsquranbook.org/dist/404.html', 'utf8');
console.log('404:', JSON.stringify({
  deadAsma: h.includes('/أسماء-الله-الحسنى/'),
  deadReaders: h.includes('/قراء-القران-الكريم/'),
  deadOldBlog: h.includes('/المدونه/'),
  deadAbout: h.includes('/من-نحن/'),
  hasBlog: h.includes('href="/blog/"'),
  hasContact: h.includes('href="/contact/"'),
  hasAbout: h.includes('href="/about/"'),
  hasLibrary: h.includes('href="/the-quranic-library/"'),
  hasLogo: h.includes('logo.webp'),
}));
