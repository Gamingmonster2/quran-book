import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dataDir = path.join(root, 'data');
const dist = path.join(root, 'dist');
const template = fs.readFileSync(path.join(root, 'src', 'template.html'), 'utf8');
const mushafTemplate = fs.readFileSync(path.join(root, 'src', 'mushaf.html'), 'utf8');

const itemPath = (item) => {
  const link = String(item.link || '').trim();
  if (link) {
    try {
      const u = new URL(link);
      let p = u.pathname || '/';
      try { p = decodeURI(p); } catch {}
      p = p.replace(/\/+$/, '') || '/';
      if (p !== '/' && !p.endsWith('/')) return p + '/';
      return p;
    } catch {}
  }
  // Fallback: slug may already be a path ("/foo/") or a bare slug ("foo").
  let p = String(item.slug || '').trim();
  try { p = decodeURI(p); } catch {}
  if (!p) return '/';
  if (!p.startsWith('/')) p = '/' + p;
  p = p.replace(/\/+/g, '/');
  p = p.replace(/\/+$/, '') || '/';
  if (p !== '/' && !p.endsWith('/')) p += '/';
  return p;
};

const meta = readJson('quranbook/meta.json');
const generatedPosts = [
  ...(readJsonOptional('quranbook/generated-surah-posts.json') || []),
  ...(readJsonOptional('quranbook/generated-reciters-posts.json') || []),
  ...(readJsonOptional('quranbook/generated-edition-posts.json') || []),
  ...(readJsonOptional('quranbook/generated-reciter-surah-posts.json') || []),
];
const rawPosts = readJson('quranbook/raw/wp/posts.json');
const postBySlug = new Set(rawPosts.map((p) => String(p.slug || '')));
const extraPosts = [];
for (const p of generatedPosts) {
  if (!p || p.status !== 'publish' || p.type !== 'post') continue;
  const slug = String(p.slug || '');
  if (!slug || postBySlug.has(slug)) continue;
  postBySlug.add(slug);
  extraPosts.push(p);
}
const posts = [...rawPosts, ...extraPosts]
  .filter((p) => p.status === 'publish' && p.type === 'post')
  .map((p) => ({
    ...p,
    path: itemPath(p),
    title: typeof p.title === 'string' ? p.title : (p.title?.rendered || ''),
    content: typeof p.content === 'string' ? p.content : (p.content?.rendered || ''),
    excerpt: typeof p.excerpt === 'string' ? p.excerpt : (p.excerpt?.rendered || ''),
  }))
  .sort((a,b)=> String(b.date||'').localeCompare(String(a.date||'')));
const pages = readJson('quranbook/raw/wp/pages.json')
  .filter((p) => p.status === 'publish' && p.type === 'page')
  .map((p) => ({
    ...p,
    path: itemPath(p),
    title: typeof p.title === 'string' ? p.title : (p.title?.rendered || ''),
    content: typeof p.content === 'string' ? p.content : (p.content?.rendered || ''),
    excerpt: typeof p.excerpt === 'string' ? p.excerpt : (p.excerpt?.rendered || ''),
  }));
const redirects = readJson('quranbook/inventory/redirects.json');
const categories = readJson('quranbook/raw/wp/categories.json');
const tags = readJson('quranbook/raw/wp/tags.json');
const categoriesById = new Map();
for (const c of categories) categoriesById.set(String(c.id), c);
const tagsById = new Map();
for (const t of tags) tagsById.set(String(t.id), t);
const resolveCategory = (c) => (c && typeof c === 'object') ? c : (categoriesById.get(String(c)) || { id: c, name: `#cat-${c}` });
const resolveTag = (t) => (t && typeof t === 'object') ? t : (tagsById.get(String(t)) || { id: t, name: `#tag-${t}` });
const enhancements = readJsonOptional('quranbook/inventory/enhancements.json');
const comments = readJsonOptional('quranbook/inventory/comments.json');
const asma = readJsonOptional('quranbook/inventory/asma.json');
const imageMap = readJsonOptional('quranbook/inventory/image-map.json');
const imageLookup = new Map(Object.entries(imageMap));
const imagePathLookup = new Map([...imageLookup.values()].filter((x) => x?.path && x?.width && x?.height).map((x) => [x.path, x]));

const surahIndex = readJsonOptional('quran/index.json');
const imageManifest = readJsonOptional('quranbook/image-manifest.json') || { surahs: {} };
const reciterGroups = readJsonOptional('quranbook/reciter-groups.json') || { base: [], groups: [] };
const surahCache = new Map();
function getSurah(n){
  const k = String(n).padStart(3,'0');
  if (surahCache.has(k)) return surahCache.get(k);
  const file = path.join(dataDir, 'quran/surahs', k + '.json');
  if (!fs.existsSync(file)) { surahCache.set(k, null); return null; }
  const surah = JSON.parse(fs.readFileSync(file, 'utf8'));
  surahCache.set(k, surah);
  return surah;
}
const SURAH_NAMES = (surahIndex && surahIndex.names) || [];
function normAr(str=''){ return String(str).replace(/[إأآٱ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/ء/g,'').replace(/[\u064B-\u0652\u0670\u0640]/g,'').replace(/\s+/g,' ').trim(); }
const SURAH_LOOKUP = new Map(SURAH_NAMES.map((n,i)=>[normAr(n), i+1]));
function detectSurahNumber(item){
  const rawTitle = String(item?.title || '');
  const rawSlug = decodeURIComponentSafe(item?.slug || '');
  const hay = [rawTitle, rawSlug, item?.path].filter(Boolean).join(' ');
  const n = normAr(hay);
  const slugN = normAr(rawSlug.replace(/[-_/]+/g, ' '));
  const titleN = normAr(rawTitle);
  const sorted = [...SURAH_LOOKUP.entries()].sort((a,b)=>b[0].length-a[0].length);

  // Primary: explicit "سورة <name>" in title/slug/path (normalized). Avoid false positives like "الناس".
  for (const [name,num] of sorted){
    const nameN = normAr(name);
    const noAl = nameN.replace(/^ال/, '');
    const patterns = [
      'سوره ' + nameN,
      'سورة ' + nameN,
      'سوره ال ' + noAl,
      'سورة ال ' + noAl,
      'سوره ال' + noAl,
      'سورة ال' + noAl
    ];
    if (patterns.some(p => n.includes(p))) return num;
    if (patterns.some(p => slugN.includes(p))) return num;
  }

  // Secondary: slug starts/contains "سورة-<name>" as bounded token.
  const m = rawSlug.match(/(?:^|\/)سورة-([^\/]+)/);
  if (m){
    const cand = normAr(m[1].replace(/-(?:مكتوبة|كاملة|مع|بخط|mp3|مكتوبه|كامل|pdf).*$/,'').replace(/-/g,' ').trim());
    if (SURAH_LOOKUP.has(cand)) return SURAH_LOOKUP.get(cand);
    for (const [name,num] of sorted){
      const nn = normAr(name);
      if (cand === nn || cand.startsWith(nn + ' ') || ('ال' + cand) === nn) return num;
    }
  }

  // Tertiary: title starts with سورة <name>
  for (const [name,num] of sorted){
    const nameN = normAr(name);
    if (titleN.startsWith('سوره ' + nameN) || titleN.startsWith('سورة ' + nameN)) return num;
  }

  return null;
}function isQuranSurahPost(item){ return detectSurahNumber(item) !== null; }
function renderSurahArticle(item){
  const surahNum = detectSurahNumber(item);
  const surah = getSurah(surahNum);
  const name = SURAH_NAMES[surahNum-1] || (surah && surah.name) || item.title || '';
  const displayTitle = item.title || ('سورة ' + name + ' مكتوبة كاملة');
  if(!surah){
    return { displayTitle, contentHtml: cleanContent(item.content||'', {title:displayTitle}), desc: makeDesc(item), surahNum, isMushaf:false };
  }
  const ayahCount = surah.numberOfAyahs || (surah.ayahs?surah.ayahs.length:0);
  const typeLabel = surah.revelationType === 'Meccan' ? 'مكية' : (surah.revelationType === 'Medinan' ? 'مدنية' : (surah.revelationType||''));
  const intro = `<p class="q-intro">تقرأون في هذه الصفحة <strong>${esc(displayTitle)}</strong> كاملة بالتشكيل من المصحف الشريف، مع إمكانية إظهار الترجمة الإنجليزية (Sahih International)، والاستماع للتلاوة، وتكبير الخط ونسخ النص.</p>`;
  const infoTable = `
    <div class="q-info">
      <div class="q-info__row"><span class="q-info__k">السورة</span><span class="q-info__v">سورة ${esc(name)}</span></div>
      <div class="q-info__row"><span class="q-info__k">رقم السورة</span><span class="q-info__v">${surahNum}</span></div>
      <div class="q-info__row"><span class="q-info__k">عدد الآيات</span><span class="q-info__v">${ayahCount}</span></div>
      <div class="q-info__row"><span class="q-info__k">النوع</span><span class="q-info__v">${esc(typeLabel)}</span></div>
    </div>`;
  const featuredIm = imageManifest.surahs ? imageManifest.surahs[String(surahNum)] : null;
  const featured = featuredIm
    ? `<figure class="q-featured"><img src="${esc(featuredIm.file)}" alt="${esc(featuredIm.alt)}" width="${featuredIm.width}" height="${featuredIm.height}" loading="eager" decoding="async"></figure>`
    : '';
  const toolbar = `
    <div class="q-toolbar" data-quran-toolbar>
      <div class="q-toolbar__row">
        <span class="q-toolbar__label">الخط</span>
        <button type="button" class="q-btn" data-q-action="font-inc" aria-label="تكبير الخط">أ+</button>
        <button type="button" class="q-btn" data-q-action="font-dec" aria-label="تصغير الخط">أ-</button>
        <button type="button" class="q-btn" data-q-action="font-toggle">تبديل الخط</button>
        <button type="button" class="q-btn" data-q-action="toggle-trans">إظهار/إخفاء الترجمة</button>
        <button type="button" class="q-btn" data-q-action="copy">نسخ النص</button>
      </div>
      <div class="q-toolbar__row q-toolbar__row--audio">
        <label class="q-toolbar__label" for="q-reciter-${surahNum}">القارئ</label>
        <select id="q-reciter-${surahNum}" class="q-select" data-q-reciter>
          <option value="ar.alafasy" data-src="https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/${surahNum}.mp3">مشاري راشد العفاسي</option>
          <option value="ar.abdulbasitmurattal" data-src="https://cdn.islamic.network/quran/audio-surah/128/ar.abdulbasitmurattal/${surahNum}.mp3">عبدالباسط عبدالصمد (مرتل)</option>
          <option value="ar.abdulbasitmujawwad" data-src="https://cdn.islamic.network/quran/audio-surah/128/ar.abdulbasitmujawwad/${surahNum}.mp3">عبدالباسط عبدالصمد (مجوّد)</option>
          <option value="ar.abdullahbasfar" data-src="https://cdn.islamic.network/quran/audio-surah/128/ar.abdullahbasfar/${surahNum}.mp3">عبدالله بصفر</option>
        </select>
      </div>
      <div class="q-player" data-q-player>
        <audio class="q-audio-native" data-q-audio controls preload="none" src="https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/${surahNum}.mp3"></audio>
      </div>
    </div>`;
  const bism = (surahNum !== 1 && surahNum !== 9) ? '<div class="q-bismillah">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</div>' : '';
  const ayahs = surah.ayahs.map(a => {
    let text = String(a.text || '').trim();
    if (surahNum !== 1 && a.numberInSurah === 1) text = text.replace(/^بِسْمِ\s+ٱللَّهِ\s+ٱلرَّحْمَٰنِ\s+ٱلرَّحِيمِ\s*/,'').trim();
    return `
      <div class="q-ayah">
        <p class="q-ar" dir="rtl"><span class="q-ar-text">${esc(text)}</span> <span class="q-ayah-num">﴿${a.numberInSurah}﴾</span></p>
        <p class="q-en" lang="en" dir="ltr" hidden>${esc(a.en || '')}</p>
      </div>`;
  }).join('\n');
  const contentHtml = `
    <section class="quran-reader" data-quran-reader data-surah="${surahNum}">
      ${intro}
      ${infoTable}
      ${featured}
      ${toolbar}
      <div class="q-sheet">
        <div class="q-sheet__head">
          <span class="q-sheet__label">سورة ${esc(name)}</span>
          <span class="q-sheet__meta">${ayahCount} آيات • ${esc(typeLabel)}</span>
        </div>
        ${bism}
        <div class="q-ayahs" id="q-ayahs">${ayahs}</div>
      </div>
      <p class="q-note">النص القرآني: المصحف العثماني. الترجمة الإنجليزية: Sahih International. مصدر الصوت: Islamic Network CDN (قابل للتبديل بالقارئ).</p>
    </section>`;
  const desc = `سورة ${name} مكتوبة كاملة بالتشكيل من المصحف الشريف مع ترجمة إنجليزية (Sahih International) والاستماع للتلاوة.`;
  const enName = surah.englishNameTranslation || '';
  const faqItems = [
    [`كم عدد آيات سورة ${name}؟`, `تحتوي سورة ${name} على ${ayahCount} آية.`],
    [`هل سورة ${name} مكية أم مدنية؟`, `سورة ${name} ${typeLabel}.`],
  ];
  if (enName) faqItems.push([`ما معنى اسم سورة ${name} بالإنجليزية؟`, `يُترجم اسمها إلى الإنجليزية بـ «${enName}».`]);
  faqItems.push([`كيف أقرأ سورة ${name} كاملة وأستمع إليها؟`, `تجد في هذه الصفحة النص الكامل بالتشكيل، ويمكنك الاستماع للتلاوة من المشغل أعلاه بعد اختيار القارئ، كما يمكنك إظهار الترجمة الإنجليزية أو نسخ النص.`]);
  const faqHtml = `
      <section class="q-faq" aria-labelledby="q-faq-title">
        <h2 id="q-faq-title" class="q-faq__title">أسئلة شائعة عن سورة ${esc(name)}</h2>
        ${faqItems.map(([q, a]) => `<div class="q-faq__item"><h3>${esc(q)}</h3><p>${esc(a)}</p></div>`).join('\n        ')}
      </section>`;
  const faqLd = {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: faqItems.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };
  return { displayTitle, contentHtml: contentHtml + faqHtml, desc, surahNum, surahName:name, isMushaf:true, faqLd, image: featuredIm ? featuredIm.file : '' };
}
const reciters = Array.isArray(readJsonOptional('quranbook/inventory/reciters.json')) ? readJsonOptional('quranbook/inventory/reciters.json') : [];
const tvquranCache = readJsonOptional('quranbook/inventory/tvquran.json') || {};
const youtubeMeta = readJsonOptional('quranbook/inventory/youtube-meta.json') || {};
const attachments = readJsonOptional('quranbook/inventory/attachments.json');
const attachmentsByParent = new Map();
if (Array.isArray(attachments)) {
  for (const attachment of attachments) {
    if (!attachment?.parent) continue;
    const key = String(attachment.parent);
    if (!attachmentsByParent.has(key)) attachmentsByParent.set(key, []);
    attachmentsByParent.get(key).push(attachment);
  }
}
let asmaInstance = 0;

posts.sort((a,b) => (b.date || '').localeCompare(a.date || ''));
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

copyDir(path.join(root, 'assets'), path.join(dist, 'assets'));
copyDir(path.join(root, 'public'), dist);
copyDir(path.join(dataDir, 'upstream-quran'), path.join(dist, 'assets', 'data', 'mushaf'));

// Query/path redirect map for Cloudflare Functions
const byId = {};
const byPageId = {};
const byPath = {};
for (const r of redirects) {
  if (r.type === 'query') {
    const m = r.from.match(/^\/?\?p=(.+)$/);
    if (m) byId[m[1]] = r.to;
    const m2 = r.from.match(/^\/?\?page_id=(.+)$/);
    if (m2) byPageId[m2[1]] = r.to;
  }
  if (r.type === 'path' && r.from !== r.to) {
    try { byPath[decodeURI(r.from)] = r.to; } catch {}
  }
}
const redirectMapJs = `export const redirectMap = ${JSON.stringify({ byId, byPageId, path: byPath })};\n`;
fs.mkdirSync(path.join(root, 'functions', '_lib'), { recursive: true });
fs.writeFileSync(path.join(root, 'functions', '_lib', 'redirect-map.js'), redirectMapJs, 'utf8');

// Static path redirects (_redirects) - only path type, no query strings
const pathRedirects = redirects.filter(r => r.type === 'path' && r.from !== r.to);
const redirectsLines = ['# Generated path redirects'];
const seenRedirectFrom = new Set();
for (const r of pathRedirects) {
  for (const from of redirectSourceVariants(r.from)) {
    if (seenRedirectFrom.has(from)) continue;
    seenRedirectFrom.add(from);
    redirectsLines.push(`${from} ${r.to} ${r.status}`);
  }
}
fs.writeFileSync(path.join(dist, '_redirects'), redirectsLines.join('\n') + '\n', 'utf8');

// Cloudflare Pages matches _redirects literally, so legacy paths that use
// lowercase percent escapes (%d8%aa...) do not match the uppercased rule form
// used by Pages' router. Send those specific requests through a middleware
// function; all other static pages/assets remain outside Functions and keep
// their unlimited static request handling.
const legacyArchivePrefixes = ['/tag/', '/author/', '/page/', '/المدونه/page/'];
const legacyArchivePatterns = legacyArchivePrefixes.flatMap(pattern => {
  const encoded = encodeURI(pattern).replace(/%[0-9A-F]{2}/g, m => m.toLowerCase());
  return [...new Set([
    pattern,
    encoded,
    encoded.replace(/%[0-9a-f]{2}/g, m => m.toUpperCase()),
  ])];
});
const legacyRoutePatterns = [...new Set([
  ...pathRedirects
    .filter(r => /%[0-9a-fA-F]{2}/.test(r.from))
    .map(r => redirectRoutePattern(r.from)),
  ...legacyArchivePatterns,
])];
fs.writeFileSync(path.join(dist, '_routes.json'), JSON.stringify({
  version: 1,
  include: ['/', '/api/*', ...legacyRoutePatterns],
  exclude: []
}, null, 2) + '\n', 'utf8');

// robots & sitemap helpers
const siteUrl = (meta.site.base_site_url || 'https://quranbook.org').replace(/\/$/, '');
const siteName = meta.site.title || 'Quran Book';

const allPages = [];
for (const p of pages) {
  // /blog/ exists as an empty WP page in the source but is also the blog archive URL.
  // Keep the archive index authoritative to avoid overwrite/collision while preserving the URL.
  const pContent = typeof p.content === 'string' ? p.content : (p.content?.rendered || ''); if (p.path === '/blog/' && !String(pContent).trim()) continue;
  generateContentPage(p, 'page');
}
for (const p of posts) generateContentPage(p, 'post');
generateBlogIndex();
generateCategoryPages();
generateBaqaraLargeFontHub();
generateTagPages();
generate404();
generateRobots();
generateMushafPage();
generateSitemap();
generateRss();
generateLlmsTxt();
generateLibraryIndex();
generateQuranSearchIndex();

console.log(`Built ${allPages.length} URLs, posts=${posts.length}, pages=${pages.length}`);

function redirectRoutePattern(from, max = 90) {
  if (from.length <= max) return from;
  let cut = max;
  while (cut > 1 && (from[cut - 1] === '%' || (from[cut - 2] === '%' && /[0-9a-fA-F]/.test(from[cut - 1])))) cut--;
  return from.slice(0, cut) + '*';
}

function redirectSourceVariants(from) {
  const out = new Set([from]);
  if (/%[0-9a-fA-F]{2}/.test(from)) {
    out.add(from.replace(/%[0-9a-fA-F]{2}/g, m => m.toUpperCase()));
    out.add(from.replace(/%[0-9a-fA-F]{2}/g, m => m.toLowerCase()));
  }
  try {
    const decoded = decodeURI(from);
    if (decoded && decoded !== from) out.add(decoded);
  } catch {}
  return [...out];
}

// Prominent deep-links into the standalone Mushaf for the pages that already
// win large-font / PDF / surah traffic. Paths are decoded (item.path uses
// decoded Arabic slugs); matching ignores trailing slashes.
function buildReaderCta(item) {
  const readerCtas = [
    {
      paths: ['/تنزيل-المصحف-بخط-كبير-pdf/'],
      href: '/mushaf/?font=42', kicker: 'بديل تفاعلي عن ملف PDF',
      title: 'اقرأ المصحف بخط كبير الآن',
      text: 'مصحف المدينة في 604 صفحات داخل المتصفح — كبّر الخط حتى 52px، مع التجويد الملوّن والاستماع دون تنزيل ملف كبير.',
      cta: 'افتح المصحف بخط كبير'
    },
    {
      paths: ['/جزء-عم-مكتوب-بخط-كبير-pdf/'],
      href: '/mushaf/?juz=30&font=40', kicker: 'جزء عم · الجزء 30',
      title: 'اقرأ جزء عم بخط كبير وواضح',
      text: 'الجزء الثلاثون كامل في المصحف التفاعلي: خط كبير مريح للقراءة، ألوان التجويد، وتلاوة بعدة قراء.',
      cta: 'افتح جزء عم الآن',
      mirrors: [
        { label: 'تحميل PDF سريع (Cloudflare)', href: 'https://cdn.quran.ws/KFGQPC/resources/quran-hafs/juzuamma-2/juzuamma-2.pdf' }
      ]
    },
    {
      paths: ['/تنزيل-القرآن-الكريم-pdf-كامل/'],
      href: '/mushaf/', kicker: 'المصحف الشريف',
      title: 'المصحف التفاعلي الكامل',
      text: '604 صفحات مطابقة للمصحف المطبوع، مع تفسير ميسر وعشر ترجمات وعشرين قارئًا وأدوات حفظ هادئة.',
      cta: 'افتح المصحف'
    },
    {
      paths: ['/تحميل-مصحف-مع-هامش-التفسير-الميسر-pdf-بجو/'],
      href: '/mushaf/?tafsir=1', kicker: 'التفسير الميسر',
      title: 'اقرأ مع التفسير تحت كل آية',
      text: 'فعّل التفسير والترجمة مباشرة في المصحف التفاعلي دون تنزيل ملفات PDF كبيرة.',
      cta: 'اقرأ مع التفسير'
    },
    {
      paths: [
        '/سورة-البقرة-مكتوبة-كاملة-بخط-كبير/',
        '/قراءة-سورة-البقرة-مكتوبة-كاملة-بخط-كبي/',
        '/سورة-البقرة-مكتوبة-بخط-واضح-مع-خاصية-ال/',
        '/سورة-البقرة-مكتوبة-بالتشكيل/'
      ],
      href: '/mushaf/?surah=2&font=40', kicker: 'سورة البقرة · 286 آية',
      title: 'اقرأ سورة البقرة في المصحف التفاعلي',
      text: 'انتقال مباشر إلى بداية السورة على صفحات المصحف المطبوع، بخط كبير واضح مع التجويد والاستماع.',
      cta: 'افتح سورة البقرة'
    },
    {
      paths: ['/سوره-البقرة-قراءه-بخط-كبير-جدا/'],
      href: '/mushaf/?surah=2&font=46', kicker: 'سورة البقرة · خط كبير جدًا',
      title: 'سورة البقرة بخط كبير جدًا',
      text: 'وضع قراءة مريح لكبار السن وأصحاب الأعذار: خط مكبّر، صفحات مصحف واضحة، واستماع بجودة عالية.',
      cta: 'اقرأ البقرة بخط كبير'
    }
  ];
  const cur = decodeURIComponentSafe(String(item.path || '')).replace(/\/+$/, '');
  const cfg = readerCtas.find(c => c.paths.some(x => decodeURIComponentSafe(x).replace(/\/+$/, '') === cur));
  if (!cfg) return '';
  return `<aside class="reader-cta" dir="rtl">
    <span class="reader-cta__icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4.5A2.5 2.5 0 0 1 4.5 2H12v20H4.5A2.5 2.5 0 0 0 2 19.5z"/><path d="M22 4.5A2.5 2.5 0 0 0 19.5 2H12v20h7.5a2.5 2.5 0 0 1 2.5 2.5z"/></svg></span>
    <div class="reader-cta__body">
      <p class="reader-cta__kicker">${esc(cfg.kicker)}</p>
      <h2 class="reader-cta__title">${esc(cfg.title)}</h2>
      <p class="reader-cta__text">${esc(cfg.text)}</p>
      <div class="reader-cta__actions">
        <a class="btn btn--primary reader-cta__btn" href="${esc(cfg.href)}">${esc(cfg.cta)}</a>
        ${(cfg.mirrors || []).map(m => `<a class="btn btn--ghost reader-cta__mirror" href="${esc(m.href)}" target="_blank" rel="noopener">${esc(m.label)}</a>`).join('')}
        <a class="reader-cta__more" href="/mushaf/">المصحف الكامل ←</a>
      </div>
    </div>
  </aside>`;
}

function generateContentPage(item, kind) {
  const enh = kind === 'post' ? (enhancements[String(item.id)] || null) : null;
  const isBuilder = kind === 'page' && (String(item.id) === '7416' || item.path === '/أسماء-الله-الحسنى-api/');
  const isReciterHub = kind === 'page' && (String(item.id) === '7342' || item.path === '/الأصوات-القرآنية/');
  const isLibrary = kind === 'page' && (String(item.id) === '7539' || item.path === '/the-quranic-library/');
  const customPage = kind === 'page' ? customPagesFor(item.path) : null;
  const displayTitle = normalizeText(isBuilder ? 'منشئ ودجت أسماء الله الحسنى' : isLibrary ? 'المكتبة القرآنية' : customPage ? customPage.title : (enh?.title || item.title || siteName));
  const title = esc(displayTitle);
  const desc = isBuilder
    ? 'أنشئ ودجت أسماء الله الحسنى وخصص اللون والخط وطريقة العرض، مع معاينة حية وكود تضمين جاهز.'
    : isLibrary
    ? 'المكتبة القرآنية في Quran Book: ابحث فورًا في السور والمقالات والتفسير والترجمات وملفات PDF مع تصفية حسب النوع واللغة.'
    : customPage ? customPage.desc
    : (enh?.description || makeDesc(item));
  const canonical = siteUrl + item.path;
  const ogType = kind === 'post' ? 'article' : 'website';
  const recoveredMedia = !!((enh?.content && /<(iframe|audio)\b/i.test(enh.content)) || /<audio\b[^>]*\bsrc=/i.test(String(item.content || '')));
  const mushaf = (!isBuilder && !isReciterHub && !recoveredMedia && kind === 'post' && isQuranSurahPost(item)) ? renderSurahArticle(item) : null;
  const contentHtml = isBuilder ? renderAsmaBuilder() : isReciterHub ? renderReciterHub() : isLibrary ? renderQuranicLibrary() : customPage ? customPage.html : (mushaf ? mushaf.contentHtml : cleanContent(enh?.content || item.content || '', { title: (mushaf ? mushaf.displayTitle : displayTitle) }));
  const dateStr = fmtDate(item.date);
  const modifiedDate = enh?.dateModified || item.modified || item.date;
  const cats = (item.categories || []).map(c => { const rc = resolveCategory(c); return `<a href="/category/${catSlug(rc)}/">${esc(rc.name)}</a>`; }).join('، ');
  const isHome = kind === 'page' && item.path === '/';
  const hideTitle = isBuilder || isReciterHub;
  const pageTitle = (typeof mushaf !== 'undefined' && mushaf) ? mushaf.displayTitle : displayTitle;
  const pageDesc = (typeof mushaf !== 'undefined' && mushaf) ? mushaf.desc : desc;
  const breadcrumb = (kind === 'post' || (kind === 'page' && !isHome))
    ? `<nav class="breadcrumbs"><a href="/">الرئيسية</a> / ${kind === 'post' ? ((typeof mushaf !== 'undefined' && mushaf) ? '<a href="/blog/">المقالات</a> / <a href="/category/%d8%a7%d9%84%d9%82%d8%b1%d8%a2%d9%86-%d8%a7%d9%84%d9%83%d8%b1%d9%8a%d9%85-%d9%85%d9%83%d8%aa%d9%88%d8%a8/">المصحف مكتوب كامل</a> / ' : '<a href="/blog/">المقالات</a> / ') : ''}<span>${esc(pageTitle)}</span></nav>`
    : '';
  const metaLine = kind === 'post'
    ? `<div class="meta">${enh ? '' : `<span>📅 ${dateStr}</span>`}${cats ? `<span>🏷 ${cats}</span>` : ''}</div>`
    : '';
  const strip = enh ? articleStrip(enh, dateStr) : '';
  const oldComments = kind === 'post' ? (comments[String(item.id)] || []) : [];

  if (isHome) {
    const latest = posts.slice(0, 6).map(card).join('\n');
    const catsFeatured = Object.values(
      posts.reduce((acc, post) => {
        for (const c of (post.categories || [])) {
          const rc = resolveCategory(c);
          const key = String(rc.id);
          if (!acc[key]) acc[key] = { cat: rc, count: 0 };
          acc[key].count++;
        }
        return acc;
      }, {})
    ).sort((a,b)=>b.count-a.count).slice(0, 8);
    const catsHtml = catsFeatured.map(({cat, count}) => `<a class="topic-chip" href="/category/${catSlug(cat)}/"><span>${esc(cat.name)}</span><small>${count}</small></a>`).join('');
    const content = `
      <section class="home-hero">
        <div class="home-hero__inner">
          <div class="home-hero__main">
            <p class="home-hero__eyebrow">✦ منصة قرآنية متكاملة</p>
            <h1>${esc(siteName)}</h1>
            <p class="home-hero__lead">اقرأ القرآن الكريم مباشرة في متصفحك: مصحف كامل برواية حفص عن عاصم، تجويد ملوّن، تفسير ميسّر، وعشر ترجمات — ثم تصفح المقالات والمكتبة في مكان واحد.</p>
            <div class="home-hero__actions">
              <a class="btn btn--primary" href="/mushaf/">اقرأ المصحف الآن</a>
              <a class="btn btn--ghost" href="/the-quranic-library/">المكتبة القرآنية</a>
              <a class="btn btn--ghost" href="/blog/">تصفح المقالات</a>
            </div>
          </div>
          <aside class="home-hero__aside" aria-label="آية">
            <p class="hero-verse">﴿ كِتَابٌ أَنزَلْنَاهُ إِلَيْكَ مُبَارَكٌ لِّيَدَّبَّرُوا آيَاتِهِ ﴾<span class="hero-verse__ref">سورة ص — 29</span></p>
          </aside>
        </div>
      </section>

      <section class="home-reader home-reader--promo" aria-labelledby="home-reader-title">
        <p class="section-kicker">المصحف الشريف</p>
        <h2 id="home-reader-title" class="home-reader__verse">﴿ ٱقْرَأْ بِٱسْمِ رَبِّكَ ٱلَّذِى خَلَقَ ﴾</h2>
        <p class="home-reader__lead">مصحف كامل برواية حفص عن عاصم في 604 صفحات، بتجويد ملوّن وتفسير وعشر ترجمات وعشرين قارئًا — مع أدوات حفظ هادئة داخل تجربة قراءة مستقلة.</p>
        <div class="home-reader__actions">
          <a class="btn btn--primary" href="/mushaf/">افتح المصحف</a>
        </div>
        <p class="home-reader__hint">صفحة قراءة مستقلة — تفتح المصحف مباشرة دون عناصر زائدة.</p>
      </section>

      <section class="stats-strip" aria-label="إحصاءات">
        <div class="stat-card"><span class="stat-card__num">${posts.length}</span><span class="stat-card__label">مقال ومنشور</span></div>
        <div class="stat-card"><span class="stat-card__num">${categories.length || ''}</span><span class="stat-card__label">تصنيف</span></div>
        <div class="stat-card"><span class="stat-card__num">${(tags||[]).length || ''}</span><span class="stat-card__label">وسم</span></div>
        <div class="stat-card"><span class="stat-card__num">114</span><span class="stat-card__label">سورة</span></div>
      </section>

      <div class="section-head">
        <div>
          <p class="section-kicker">محتوى مختار</p>
          <h2>المقالات</h2>
          <p>مختارات حديثة من مكتبة Quran Book.</p>
        </div>
        <a class="section-link" href="/blog/">كل المقالات ←</a>
      </div>
      <section class="grid">${latest || '<div class="empty">لا يوجد محتوى حالياً.</div>'}</section>

      <div class="section-head">
        <div>
          <p class="section-kicker">التصنيفات</p>
          <h2>تصفح حسب الموضوع</h2>
          <p>تصنيفات تساعدك على الوصول السريع.</p>
        </div>
      </div>
      <div class="topics-wrap">${catsHtml || '<p class="muted">لا توجد تصنيفات حالياً.</p>'}</div>

      <div class="section-head">
        <div>
          <p class="section-kicker">المشاريع المرتبطة</p>
          <h2>منظومة Quran Book</h2>
          <p>مشاريع مرتبطة تتكامل مع هذه المنصة.</p>
        </div>
      </div>
      <div class="eco-grid">
        <a class="eco-card" href="https://quran.com.ly" target="_blank" rel="noopener"><span class="eco-card__icon">📖</span><h3>القرآن الكريم</h3><p>تصفح وقراءة القرآن الكريم بواجهة واضحة.</p></a>
        <a class="eco-card" href="https://quranvoice.org" target="_blank" rel="noopener"><span class="eco-card__icon">🎧</span><h3>Quran Voice</h3><p>مشاريع صوتية وخدمات قرآنية وتجارب تفاعلية.</p></a>
        <a class="eco-card" href="https://www.qurancomplex.ly" target="_blank" rel="noopener"><span class="eco-card__icon">🏛</span><h3>مجمع القرآن الكريم</h3><p>موقع المجمع والجهود والخدمات القرآنية.</p></a>
        <a class="eco-card" href="https://q.com.ly" target="_blank" rel="noopener"><span class="eco-card__icon">🔗</span><h3>Q.com.ly</h3><p>بوابة وروابط ومشاريع ضمن المنظومة.</p></a>
      </div>

      <section class="home-about">
        <div class="home-about__inner">
          <div>
            <p class="hero__eyebrow">عن المنصة</p>
            <h2>نبني منصة قرآنية أوضح وأنفع</h2>
            <p>Quran Book منصة تجمع المقالات والمكتبة والموارد القرآنية في مكان واحد منظم، مع الحفاظ على الروابط الأصلية.</p>
          </div>
          <a class="btn btn--ghost" href="/about/">عن المنصة ←</a>
        </div>
      </section>`;
    const html = render({ title: siteName, description: desc || 'منصة قرآنية تجمع المقالات والمكتبة — Quran Book', canonical, ogType: 'website', content, jsonLd: {'@context':'https://schema.org','@type':'WebSite',name:siteName,url:siteUrl} });
    writePage(item.path, html);
    allPages.push({ loc: canonical, lastmod: (item.modified || item.date || '').slice(0,10) });
    return;
  }

  const readerCta = buildReaderCta(item);
  const article = `
    ${breadcrumb}
    <article class="article${isBuilder ? ' page-builder' : ''}${isReciterHub ? ' page-reciter-hub' : ''}">
      ${strip}
      ${hideTitle ? '' : `<h1>${title}</h1>`}
      ${metaLine}
      <div class="prose">${contentHtml || '<p class="empty">لا يوجد محتوى حالياً.</p>'}</div>
      ${readerCta}
      ${kind === 'post' ? commentsSection(oldComments) : ''}
      ${kind === 'post' ? commentForm(displayTitle, canonical) : ''}
    </article>`;

  const ld = kind === 'post' ? {
    '@context':'https://schema.org', '@type':'Article', headline:displayTitle,
    description:desc, datePublished:item.date, dateModified:modifiedDate,
    mainEntityOfPage: canonical, url: canonical,
    ...(oldComments.length ? { commentCount: oldComments.length } : {}),
    publisher:{'@type':'Organization', name:siteName}, author:{'@type':'Organization', name:siteName}
  } : {
    '@context':'https://schema.org', '@type':'WebPage', name:displayTitle, url: canonical,
    datePublished:item.date, dateModified:modifiedDate,
    isPartOf:{'@type':'WebSite', name:siteName, url:siteUrl}
  };
  const fullTitle = (item.path === '/' || displayTitle === siteName) ? siteName : `${displayTitle} | ${siteName}`;
  const ogImage = (typeof mushaf !== 'undefined' && mushaf && mushaf.image) ? siteUrl + mushaf.image : '';
  if (ogImage) ld.image = ogImage;
  const structured = [];
  if (kind === 'post') {
    structured.push({
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: siteUrl + '/' },
        { '@type': 'ListItem', position: 2, name: 'المقالات', item: siteUrl + '/blog/' },
        { '@type': 'ListItem', position: 3, name: displayTitle, item: canonical },
      ],
    });
  }
  if (typeof mushaf !== 'undefined' && mushaf && mushaf.faqLd) structured.push(mushaf.faqLd);
  if (customPage && customPage.faqLd) structured.push(customPage.faqLd);
  const articleMeta = kind === 'post'
    ? `<meta property="article:published_time" content="${esc(item.date || '')}">\n  <meta property="article:modified_time" content="${esc(modifiedDate || '')}">\n  <meta property="article:author" content="${esc(siteName)}">`
    : '';
  const extraHead = [articleMeta, ...structured.map((o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`)].filter(Boolean).join('\n  ');
  const html = render({ title: fullTitle, description: desc, canonical, ogType, content: article, jsonLd: ld, ogImage, extraHead });
  writePage(item.path, html);
  allPages.push({ loc: canonical, lastmod: (modifiedDate || '').slice(0,10), image: ogImage || '' });
}

function commentForm(title, pageUrl) {
  return `<section class="comment-form-wrap" id="respond" aria-labelledby="reply-title">
    <h2 id="reply-title">اترك تعليقاً</h2>
    <p class="form-note">سيتم حفظ التعليقات بعد المراجعة. لن يتم نشر البريد الإلكتروني.</p>
    <form class="comment-form" action="/api/contact" method="post">
      <input type="hidden" name="kind" value="comment">
      <input type="hidden" name="pageTitle" value="${esc(title)}">
      <input type="hidden" name="pageUrl" value="${esc(pageUrl)}">
      <div class="form-row">
        <label>الاسم (اختياري)<input type="text" name="identity" maxlength="120" autocomplete="name"></label>
        <label>البريد الإلكتروني (اختياري)<input type="text" name="email" maxlength="200" autocomplete="email"></label>
      </div>
      <label>التعليق<textarea name="message" rows="4" maxlength="4000" required placeholder="اكتب تعليقك هنا..."></textarea></label>
      <div class="form-honey" aria-hidden="true"><label>لا تملأ هذا الحقل<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
      <div class="form-actions">
        <button type="submit" class="form-submit">إرسال التعليق</button>
        <span class="form-note">لن يظهر التعليق مباشرة بعد الإرسال.</span>
      </div>
    </form>
  </section>`;
}

function commentsSection(comments) {
  const items = (comments || [])
    .map(comment => ({ ...comment, body: commentBody(comment.content) }))
    .filter(comment => comment.body);
  if (!items.length) return '';

  const list = items.map(comment => {
    const author = comment.author && comment.author !== 'Unknown' ? comment.author : 'زائر';
    const date = fmtDate(comment.date);
    return `<article class="comment" id="comment-${esc(comment.id)}">
      <header class="comment__head">
        <strong>${esc(author)}</strong>
        ${date ? `<time datetime="${esc(date)}">${esc(date)}</time>` : ''}
      </header>
      <div class="comment__body">${comment.body}</div>
    </article>`;
  }).join('');

  return `<section class="comments-list" aria-labelledby="comments-title">
    <div class="comments-list__head">
      <div>
        <p class="comments-list__eyebrow">أرشيف التعليقات</p>
        <h2 id="comments-title">التعليقات <span>${items.length}</span></h2>
      </div>
      <p>تعليقات الزوار السابقة على هذا المقال.</p>
    </div>
    <div class="comments-list__items">${list}</div>
  </section>`;
}

function commentBody(raw) {
  let text = String(raw || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p\s*>/gi, '\n\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ');
  text = decodeHtmlEntities(text).replace(/\u0000/g, '').trim().slice(0, 4000);
  if (!text) return '';
  return text.split(/\n{2,}/).map(part => {
    const safe = esc(part.trim()).replace(/\n/g, '<br>');
    return safe ? `<p>${safe}</p>` : '';
  }).join('');
}

function articleStrip(enh, publishedDate) {
  return `<div class="article-strip" aria-label="معلومات المقالة">
      <span class="article-strip__brand">✦ ${siteName}</span>
      ${enh.author ? `<span class="article-strip__author">✍ ${esc(enh.author)}</span><span class="article-strip__sep" aria-hidden="true">•</span>` : ''}
      <span>⏱ وقت القراءة ${esc(enh.readingMinutes || 1)} دقيقة</span>
      <span class="article-strip__sep" aria-hidden="true">•</span>
      <span>نُشر: ${esc(publishedDate)}</span>
      <span class="article-strip__updated">آخر تحديث ${esc(fmtDate(enh.dateModified))}</span>
    </div>`;
}

function generateBlogIndex() {
  const perPage = 24;
  const total = Math.max(1, Math.ceil(posts.length / perPage));
  for (let i = 1; i <= total; i++) {
    const slice = posts.slice((i-1)*perPage, i*perPage);
    const cards = slice.map(card).join('\n');
    const pagination = paginate(i, total, p => p === 1 ? '/blog/' : `/blog/page/${p}/`);
    const tools = `
      <div class="blog-tools" data-blog-tools>
        <label class="blog-tools__field">ترتيب
          <select data-blog-sort>
            <option value="newest">الأحدث أولًا</option>
            <option value="oldest">الأقدم أولًا</option>
            <option value="az">الاسم أ → ي</option>
            <option value="za">الاسم ي → أ</option>
          </select>
        </label>
        <label class="blog-tools__field">تصفية
          <input type="search" placeholder="اكتب جزءًا من العنوان…" data-blog-filter>
        </label>
      </div>`;
    const content = `
      <section class="hero"><h1>المدونة</h1><p>أرشيف المقالات والتلاوات والمحتوى القرآني (${posts.length} مادة).</p></section>
      ${tools}
      <section class="grid">${cards || '<div class="empty">لا توجد مقالات.</div>'}</section>
      ${pagination}`;
    const pth = i === 1 ? '/blog/' : `/blog/page/${i}/`;
    const canonical = siteUrl + pth;
    const html = render({ title: i===1 ? `المقالات | ${siteName}` : `المقالات - صفحة ${i} | ${siteName}`, description: `أرشيف المقالات في ${siteName} - صفحة ${i}`, canonical, ogType: 'website', content, jsonLd: {'@context':'https://schema.org','@type':'CollectionPage',name:'المدونة',url:canonical} });
    writePage(pth, html);
    allPages.push({ loc: canonical, lastmod: posts[0]?.modified?.slice(0,10) || '' });
  }
}

function generateCategoryPages() {
  const byCat = new Map();
  for (const p of posts) {
    for (const c of (p.categories || [])) {
      const rc = resolveCategory(c);
      const key = String(rc.id);
      if (!byCat.has(key)) byCat.set(key, { cat: rc, posts: [] });
      byCat.get(key).posts.push(p);
    }
  }
  for (const { cat, posts: cps } of byCat.values()) {
    const slug = catSlug(cat);
    const pth = `/category/${slug}/`;
    const cards = cps.map(card).join('\n');
    const catName = normalizeText(cat.name);
    const content = `
      <nav class="breadcrumbs"><a href="/">الرئيسية</a> / <a href="/blog/">المقالات</a> / <span>${esc(catName)}</span></nav>
      <section class="hero hero--page"><p class="hero__eyebrow">تصنيف</p><h1>${esc(catName)}</h1><p>${cps.length} عنصر ضمن هذا التصنيف.</p></section>
      <section class="grid">${cards}</section>`;
    const canonical = siteUrl + pth;
    const html = render({ title: `${catName} | ${siteName}`, description: `مقالات وتصنيفات ضمن قسم ${catName} في ${siteName}`, canonical, ogType: 'website', content, jsonLd: {'@context':'https://schema.org','@type':'CollectionPage',name:catName,url:canonical} });
    writePage(pth, html);
    allPages.push({ loc: canonical, lastmod: cps[0]?.modified?.slice(0,10) || '' });
  }
}

// Approved Dec 31 2026: the ranked nested category URL
// /category/القرآن-الكريم-مكتوب/سوره-البقرة-بخط-كبير-جدا/ (top-click page in GSC)
// used to 301 -> /blog/ in the static rebuild. Rebuild it as a real curated hub
// at the SAME URL to preserve its search relevance and traffic.
function generateBaqaraLargeFontHub() {
  const BAQARA_HUB_PATH = '/category/القرآن-الكريم-مكتوب/سوره-البقرة-بخط-كبير-جدا/';
  const BAQARA_HUB_LINKS = [
    { p: '/سورة-البقرة-مكتوبة-بالتشكيل/', label: 'سورة البقرة مكتوبة بالتشكيل بخط كبير' },
    { p: '/سورة-البقرة-مكتوبة-كاملة-بخط-كبير/', label: 'سورة البقرة مكتوبة كاملة بخط كبير' },
    { p: '/قراءة-سورة-البقرة-مكتوبة-كاملة-بخط-كبي/', label: 'قراءة سورة البقرة كاملة بخط كبير' },
    { p: '/سورة-البقرة-مكتوبة-بخط-واضح-مع-خاصية-ال/', label: 'سورة البقرة مكتوبة بخط واضح' },
    { p: '/سوره-البقرة-قراءه-بخط-كبير-جدا/', label: 'سوره البقرة بخط كبير جداً للجوال' }
  ];
  const norm = (p) => decodeURIComponentSafe(String(p || '')).replace(/\/+$/, '');
  const entries = BAQARA_HUB_LINKS.map(l => ({ ...l, post: posts.find(x => norm(x.path) === norm(l.p)) }));
  const cards = entries.filter(e => e.post).map(e => card(e.post)).join('\n');
  const quickLinks = entries.map(e => {
    const label = e.post ? normalizeText(e.post.title) : e.label;
    return `<li><a href="${esc(e.p)}">${esc(label)}</a></li>`;
  }).join('');
  const canonical = siteUrl + BAQARA_HUB_PATH;
  const content = `
  <nav class="breadcrumbs"><a href="/">الرئيسية</a> / <a href="/blog/">المقالات</a> / <span>القرآن الكريم مكتوب</span> / <span>سوره البقرة بخط كبير جدا</span></nav>
  <section class="hero hero--page hub-hero">
    <p class="hero__eyebrow">القرآن الكريم مكتوب · خط كبير</p>
    <h1>سوره البقرة بخط كبير جدا</h1>
    <p>صفحة جامعة لقراءة سورة البقرة كاملة بخط كبير وواضح — مكتوبة بالتشكيل، ومحسّنة للجوال وكبار السن وأصحاب الأعذار — مع المصحف التفاعلي والاستماع وتنزيل PDF.</p>
    <div class="hub-hero__actions">
      <a class="btn btn--primary" href="/mushaf/?surah=2&amp;font=44">اقرأ البقرة في المصحف التفاعلي</a>
      <a class="btn btn--ghost" href="/تنزيل-المصحف-بخط-كبير-pdf/">تحميل المصحف PDF بخط كبير</a>
    </div>
  </section>
  <section class="hub-features" aria-label="مزايا القراءة">
    <div class="hub-feature"><strong>خط كبير جدًا</strong><span>مريح لكبار السن وضعاف البصر، مع تكبير حتى 52px داخل المصحف.</span></div>
    <div class="hub-feature"><strong>تشكيل وتجويد</strong><span>نص عثماني بالتشكيل وألوان التجويد وآيات واضحة.</span></div>
    <div class="hub-feature"><strong>استماع وتكرار</strong><span>عشرون قارئًا مع أدوات حفظ وتكرار الآية والنطاق.</span></div>
  </section>
  ${cards ? `<div class="section-head"><div><h2>مقالات سورة البقرة</h2><p>روابط مختارة بنفس الخط الكبير.</p></div></div><section class="grid">${cards}</section>` : ''}
  <section class="hub-quick"><h2>روابط سريعة</h2><ul>${quickLinks}</ul>
    <p>أو افتح <a href="/mushaf/?surah=2">سورة البقرة مباشرة في المصحف التفاعلي</a>.</p>
  </section>`;
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'CollectionPage',
    name: 'سوره البقرة بخط كبير جدا',
    description: 'سورة البقرة مكتوبة بخط كبير وواضح مع المصحف التفاعلي والاستماع وروابط PDF.',
    url: canonical,
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: siteUrl + '/' },
        { '@type': 'ListItem', position: 2, name: 'المقالات', item: siteUrl + '/blog/' },
        { '@type': 'ListItem', position: 3, name: 'سوره البقرة بخط كبير جدا', item: canonical }
      ]
    }
  };
  const html = render({ title: 'سوره البقرة بخط كبير جدا', description: 'سورة البقرة كاملة مكتوبة بخط كبير جدا وواضح بالتشكيل، مع مصحف تفاعلي واستماع وتحميل PDF.', canonical, ogType: 'website', content, jsonLd });
  writePage(BAQARA_HUB_PATH, html);
  allPages.push({ loc: canonical, lastmod: new Date().toISOString().slice(0, 10) });
}
function catKey(c){ return (c.nicename || c.name || '').toLowerCase(); }
function catSlug(c){
  const raw = decodeURIComponentSafe(c.nicename || '') || c.name || 'category';
  return raw.replace(/[^\p{L}\p{N}\-]+/gu,'-').replace(/-+/g,'-').replace(/^-|-$/g,'') || 'category';
}
function decodeURIComponentSafe(s){ try { return decodeURIComponent(String(s).replace(/\+/g,'%2B')); } catch { return String(s); } }

function generateTagPages() {
  const byTag = new Map();
  for (const p of posts) {
    for (const tagId of (p.tags || [])) {
      const key = String(tagId);
      if (!byTag.has(key)) byTag.set(key, { tag: { id: Number(tagId) }, posts: [] });
      byTag.get(key).posts.push(p);
    }
  }
  const tagList = [...byTag.values()].map((entry) => ({
    ...entry,
    tag: tags.find((t) => String(t.id) === String(entry.tag.id)) || entry.tag,
  }));
  for (const entry of tagList) {
    const tag = entry.tag;
    const slug = String(decodeURIComponentSafe(tag?.slug || tag?.name || tag?.id || ''));
    const pth = `/tag/${slug}/`;
    const cards = entry.posts.slice(0, 24).map(card).join('\n');
    const tagName = normalizeText(tag?.name || slug);
    const content = `
      <nav class="breadcrumbs"><a href="/">الرئيسية</a> / <a href="/blog/">المقالات</a> / <span>${esc(tagName)}</span></nav>
      <section class="hero hero--page"><p class="hero__eyebrow">وسم</p><h1>${esc(tagName)}</h1><p>${entry.posts.length} ${entry.posts.length === 1 ? 'مقال' : 'مقالات'} مرتبطة بهذا الوسم.</p></section>
      <section class="grid">${cards || '<div class="empty">لا يوجد محتوى.</div>'}</section>`;
    const canonical = siteUrl + pth;
    const html = render({ title: `${tagName} | ${siteName}`, description: `مقالات مرتبطة بوسم ${tagName} في ${siteName}`, canonical, ogType: 'website', content, jsonLd: {'@context':'https://schema.org','@type':'CollectionPage',name:tagName,url:canonical} });
    writePage(pth, html);
    allPages.push({ loc: canonical, lastmod: '' });
  }
}

function generate404() {
  const latest = posts.slice(0, 3).map(card).join('\n');
  const content = `<section class="not-found" aria-labelledby="not-found-title">
    <p class="not-found__eyebrow">خطأ 404</p>
    <h1 id="not-found-title">الصفحة غير موجودة</h1>
    <p class="not-found__lead">تعذر العثور على الصفحة المطلوبة. ربما نُقلت أو لم تعد موجودة.</p>
    <div class="not-found__actions">
      <a class="btn btn--primary" href="/">الصفحة الرئيسية</a>
      <a class="btn btn--ghost" href="/blog/">المقالات</a>
      <a class="btn btn--ghost" href="/contact/">تواصل معنا</a>
    </div>
  ${latest ? `<section class="not-found__latest"><div class="section-head"><div><h2>مقالات مقترحة</h2><p>قد تجد ما تبحث عنه هنا.</p></div><a class="section-link" href="/blog/">كل المقالات ←</a></div><div class="grid">${latest}</div></section>` : ''}`;
  const html = render({
    title: `404 | ${siteName}`,
    description: 'الصفحة غير موجودة - Quran Book',
    canonical: siteUrl + '/404.html',
    ogType: 'website',
    content,
    extraHead: '<meta name="robots" content="noindex,follow">',
    jsonLd: {'@context':'https://schema.org','@type':'WebPage',name:'404'}
  });
  fs.writeFileSync(path.join(dist, '404.html'), html, 'utf8');
}

function generateRobots() {
  fs.writeFileSync(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n`, 'utf8');
}

function generateLibraryIndex() {
  const items = [];
  const langOf = (t) => /[\u0600-\u06FF]/.test(String(t || '')) ? 'ar' : 'en';
  const excerptOf = (p) => String(makeDesc(p) || '').replace(/\s+/g, ' ').slice(0, 130);
  for (const p of posts) {
    const title = p.title || '';
    const surahNum = detectSurahNumber(p);
    let type = 'article';
    if (surahNum) type = 'surah';
    else if (/pdf|بي دي اف|كتاب|تحميل/i.test(title) || /\.pdf/i.test(String(p.content || ''))) type = 'pdf';
    else if (/تفسير/.test(title)) type = 'tafsir';
    else if (/ترجم|translation|english|urdu|french|indonesian|sign language|لغة الإشارة/i.test(title)) type = 'translation';
    // Library scope: surahs/articles with Quran content, tafsir, translations, pdfs. No images or standalone pages.
    if (type === 'article') continue;
    items.push({ title, url: p.path, type, lang: langOf(title), date: String(p.date || '').slice(0, 10), excerpt: excerptOf(p) });
  }
  // pages intentionally excluded from library index (they have their own site sections)
  items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const out = path.join(dist, 'assets', 'data');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'library-index.json'), JSON.stringify(items), 'utf8');
}

// Full-text Quran search index: one row per ayah → [globalAyah, surah, ayah, uthmani, en.sahih]
// Served from /assets/data/mushaf/search.json and loaded lazily by the reader's search box.
function generateQuranSearchIndex() {
  const rows = [];
  for (let n = 1; n <= 114; n++) {
    const u = JSON.parse(fs.readFileSync(path.join(dataDir, 'upstream-quran', 'uthmani', `${n}.json`), 'utf8'));
    const s = JSON.parse(fs.readFileSync(path.join(dataDir, 'upstream-quran', 'surahs', `${n}.json`), 'utf8'));
    for (let i = 0; i < u.ayahs.length; i++) {
      const ar = String(u.ayahs[i] || '').replace(/^\uFEFF/, '');
      const en = String(s.ayahs[i]?.[7] || '').replace(/^\uFEFF/, '');
      rows.push([s.ayahs[i]?.[0] ?? 0, n, i + 1, ar, en]);
    }
  }
  const out = path.join(dist, 'assets', 'data', 'mushaf');
  fs.mkdirSync(out, { recursive: true });
  const file = path.join(out, 'search.json');
  fs.writeFileSync(file, JSON.stringify(rows), 'utf8');
  console.log(`Search index: ${rows.length} ayahs -> ${path.relative(root, file)} (${(fs.statSync(file).size / 1048576).toFixed(2)} MB)`);
}

function generateLlmsTxt() {
  const surahPath = new Map();
  const surahScore = new Map();
  for (const p of posts) {
    const n = detectSurahNumber(p);
    if (!n) continue;
    const t = String(p.title || '');
    const score = (t.includes('مكتوبة') && t.includes('كاملة')) ? 3 : t.includes('مكتوبة') ? 2 : 1;
    if (score > (surahScore.get(n) || 0)) { surahScore.set(n, score); surahPath.set(n, p.path); }
  }
  const surahLines = SURAH_NAMES.map((n, i) => `- [سورة ${n}](${siteUrl}${surahPath.get(i + 1) || '/quran-karim/'})`).join('\n');
  const txt = `# ${siteName}

> منصة قرآنية متكاملة للقراءة والاستماع إلى القرآن الكريم: المصحف الشريف مكتوبًا بالخط العثماني، مع ترجمة إنجليزية (Sahih International)، وتلاوات صوتية لعدد من القراء، ومقالات منوعة في علوم القرآن.

## الصفحات الأساسية
- [الرئيسية](${siteUrl}/)
- [المصحف الشريف — قارئ الويب](${siteUrl}/mushaf/)
- [المصحف الشريف — صفحات السور](${siteUrl}/quran-karim/)
- [المدونة](${siteUrl}/blog/)
- [من نحن](${siteUrl}/about/)
- [تواصل معنا](${siteUrl}/contact/)

## السور
${surahLines}

## ملاحظات
- النص القرآني من المصحف العثماني، والترجمة الإنجليزية Sahih International.
- لكل سورة صفحة مستقلة فيها النص الكامل وعدد الآيات ونوع السورة (مكية/مدنية) وأسئلة شائعة مجابة.
- المحتوى باللغة العربية أساسًا مع ترجمة إنجليزية للنص القرآني.
`;
  fs.writeFileSync(path.join(dist, 'llms.txt'), txt, 'utf8');
}

function generateSitemap() {
  const urls = allPages.map(p => {
    const img = p.image ? `<image:image><image:loc>${esc(p.image)}</image:loc></image:image>` : '';
    return `  <url><loc>${esc(p.loc)}</loc>${p.lastmod?`<lastmod>${p.lastmod}</lastmod>`:''}${img}</url>`;
  }).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls}\n</urlset>\n`;
  fs.writeFileSync(path.join(dist, 'sitemap.xml'), xml, 'utf8');
}

// RSS 2.0 feed for the blog (50 newest posts)
function generateRss() {
  const desc = (s) => esc(normalizeText(s));
  const items = posts.slice(0, 50).map(p => {
    const link = siteUrl + encodeURI(p.path || '/');
    let pub = '';
    if (p.date) {
      const d = new Date(String(p.date).slice(0, 10));
      if (!Number.isNaN(d.getTime())) pub = `\n      <pubDate>${d.toUTCString()}</pubDate>`;
    }
    return `    <item>\n      <title>${desc(p.title)}</title>\n      <link>${esc(link)}</link>\n      <guid isPermaLink="true">${esc(link)}</guid>${pub}\n      <description>${desc(makeDesc(p))}</description>\n    </item>`;
  }).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n    <title>${desc(siteName)}</title>\n    <link>${siteUrl}/</link>\n    <description>منصة قرآنية: المصحف الشريف، التلاوات الصوتية، التفسير والترجمات، ومقالات علوم القرآن.</description>\n    <language>ar</language>\n    <atom:link href="${siteUrl}/rss.xml" rel="self" type="application/rss+xml"/>\n${items}\n  </channel>\n</rss>\n`;
  fs.writeFileSync(path.join(dist, 'rss.xml'), xml, 'utf8');
}

function card(p) {
  const enh = enhancements[String(p.id)] || null;
  const cardTitle = normalizeText(enh?.title || p.title);
  const desc = enh?.description || makeDesc(p);
  const thumb = thumbFor(p);
  const media = thumb
    ? `<a class="card__thumb" href="${p.path}" tabindex="-1" aria-hidden="true"><img src="${esc(thumb.path)}" alt="" width="${thumb.width || 640}" height="${thumb.height || 360}" loading="lazy" decoding="async"></a>`
    : `<span class="card__thumb card__thumb--fallback" aria-hidden="true"><span>📖</span></span>`;
  return `<article class="card card--media" data-date="${esc(String(p.date || '').slice(0, 10))}" data-title="${esc(cardTitle)}">${media}<div class="card__body"><h3><a href="${p.path}">${esc(cardTitle)}</a></h3><div class="meta"><span>${fmtDate(p.date)}</span></div><p>${esc(desc)}</p></div></article>`;
}

function thumbFor(item) {
  const surahNum = detectSurahNumber(item);
  const mushafImg = surahNum && imageManifest.surahs ? imageManifest.surahs[String(surahNum)] : null;
  if (mushafImg) return { path: mushafImg.file, width: mushafImg.width, height: mushafImg.height };
  const enh = enhancements[String(item.id)] || null;
  let source = enh?.content || item.content || '';
  if (source && typeof source === 'object') source = source.rendered || source.content?.rendered || source.excerpt?.rendered || '';
  const match = String(source).match(/<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
  const raw = match ? (match[1] || match[2] || match[3]) : '';
  const fromContent = raw && imageTarget(decodeHtmlEntities(raw));
  if (fromContent) return imageInfoFor(fromContent);

  for (const attachment of attachmentsByParent.get(String(item.id)) || []) {
    const fromAttachment = attachment?.url && imageTarget(decodeHtmlEntities(attachment.url));
    if (fromAttachment) return imageInfoFor(fromAttachment);
  }
  return null;
}

function imageInfoFor(imagePath) {
  const info = imagePathLookup.get(imagePath);
  return info ? { path: imagePath, width: info.width, height: info.height } : { path: imagePath, width: 0, height: 0 };
}

function paginate(current, total, href) {
  if (total <= 1) return '';
  const items = [];
  for (let i = 1; i <= total; i++) {
    if (i === 1 || i === total || (i >= current - 2 && i <= current + 2)) items.push(String(i));
    else if (items[items.length - 1] !== '…') items.push('…');
  }
  let out = '<nav class="pagination" aria-label="ترقيم الصفحات">';
  out += current > 1
    ? `<a class="pagination__nav" href="${href(current - 1)}" rel="prev">‹ السابق</a>`
    : '<span class="pagination__nav is-disabled">‹ السابق</span>';
  out += '<span class="pagination__nums">';
  for (const item of items) {
    if (item === '…') out += '<span class="pagination__dots">…</span>';
    else if (Number(item) === current) out += `<span class="current" aria-current="page">${item}</span>`;
    else out += `<a href="${href(Number(item))}">${item}</a>`;
  }
  out += '</span>';
  out += current < total
    ? `<a class="pagination__nav" href="${href(current + 1)}" rel="next">التالي ›</a>`
    : '<span class="pagination__nav is-disabled">التالي ›</span>';
  out += `<span class="pagination__info">الصفحة ${current} من ${total}</span>`;
  out += '</nav>';
  return out;
}

function render({ title, description, canonical, ogType, content, jsonLd, extraHead = '', ogImage = '' }) {
  return template
    .replaceAll('{{TITLE}}', esc(title))
    .replaceAll('{{DESCRIPTION}}', esc(description))
    .replaceAll('{{CANONICAL}}', esc(canonical))
    .replaceAll('{{OG_TYPE}}', esc(ogType))
    .replaceAll('{{SITE_NAME}}', esc(siteName))
    .replaceAll('{{OG_IMAGE}}', ogImage ? `<meta property="og:image" content="${esc(ogImage)}">\n  <meta property="og:image:width" content="930">\n  <meta property="og:image:height" content="620">\n  <meta property="og:image:alt" content="${esc(title)}">` : '')
    .replaceAll('{{TW_IMAGE}}', ogImage ? `<meta name="twitter:image" content="${esc(ogImage)}">` : '')
    .replaceAll('{{EXTRA_HEAD}}', extraHead)
    .replaceAll('{{JSON_LD}}', JSON.stringify(jsonLd).replace(/</g,'\\u003c'))
    .replaceAll('{{CONTENT}}', content)
    .replaceAll('{{YEAR}}', String(new Date().getFullYear()));
}

function cleanContent(html, opts = {}) {
  let s = html && typeof html === 'object' ? (html.rendered || html.content?.rendered || html.excerpt?.rendered || '') : (html || '');
  s = String(s);
  // The homepage embedded the entire builder as a nested HTML document. It
  // must be replaced before editor comments are stripped, because the wrapper
  // is marked by WordPress comments.
  s = replaceEmbeddedBuilderDocs(s);
  // Editor-only comments and embedded widget CSS/JS must not leak into the
  // static theme or override the global Kadence-style design tokens.
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  s = s.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  s = renderEmbeddedWidgets(s);
  s = renderMediaEmbeds(s, opts);
  // remove blogger clear divs
  s = s.replace(/<div[^>]*style="[^"]*clear:\s*both;?[^"]*"[^>]*>\s*(?:&nbsp;|\s|<a[^>]*>\s*<\/a>)*<\/div>/gi, '');
  // convert absolute site links to relative
  s = s.replace(/https?:\/\/(?:www\.)?quranbook\.org/gi, '');
  // remove empty anchors
  s = s.replace(/<a[^>]*>\s*<\/a>/gi, '');
  // repair dead/temporary archive.org download hosts
  s = normalizeArchiveLinks(s);
  return s.trim();
}

function balancedDivEnd(s, start) {
  const re = /<\/?div\b[^>]*>/gi;
  re.lastIndex = start;
  let depth = 0;
  let m;
  while ((m = re.exec(s))) {
    if (m[0].charAt(1) === '/') depth -= 1; else depth += 1;
    if (depth === 0) return re.lastIndex;
  }
  return -1;
}

function decodeEntitiesLite(v) {
  return String(v || '')
    .replace(/&#8211;/g, '\u2013').replace(/&#8217;/g, '\u2019').replace(/&#8216;/g, '\u2018')
    .replace(/&#8220;/g, '\u201c').replace(/&#8221;/g, '\u201d').replace(/&#8230;/g, '\u2026')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'")
    .replace(/&laquo;/g, '\u00ab').replace(/&raquo;/g, '\u00bb').replace(/&nbsp;/g, ' ')
    .replace(/&hellip;/g, '\u2026').replace(/&mdash;/g, '\u2014').replace(/&ndash;/g, '\u2013');
}

function ytGalleryItem(item, open) {
  const title = esc(item.title || 'فيديو من يوتيوب');
  return `<details class="yt-item"${open ? ' open' : ''}>
  <summary class="yt-item__summary">
    <img class="yt-item__thumb" src="https://i.ytimg.com/vi/${esc(item.id)}/hqdefault.jpg" alt="" loading="lazy" decoding="async" width="480" height="360">
    <span class="yt-item__title">${title}</span>
    <span class="yt-item__play" aria-hidden="true">\u25b6</span>
  </summary>
  <div class="yt-item__frame">
    <iframe src="https://www.youtube-nocookie.com/embed/${esc(item.id)}" title="${title}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen data-yt-gallery="1" data-emb="1"></iframe>
  </div>
</details>`;
}

// YouTube Embed Plus galleries were JS-driven and no longer work. Replace
// them with a native <details> gallery that needs no JavaScript.
function convertEpytGalleries(html) {
  let s = String(html || '');
  const firstRe = /<div\b[^>]*class="[^"]*epyt-[^"]*"[^>]*>/i;
  let guard = 0;
  while (guard++ < 60) {
    const m = firstRe.exec(s);
    if (!m) break;
    const start = m.index;
    const lastThumb = s.lastIndexOf('data-videoid="');
    if (lastThumb === -1 || lastThumb < start) { s = s.slice(0, start) + s.slice(balancedDivEnd(s, start)); continue; }
    const thumbDiv = s.lastIndexOf('<div', lastThumb);
    let regionEnd = thumbDiv !== -1 ? balancedDivEnd(s, thumbDiv) : -1;
    if (regionEnd === -1) {
      const close = s.indexOf('</div>', lastThumb);
      regionEnd = close === -1 ? s.length : close + 6;
    }
    const region = s.slice(start, regionEnd);
    const thumbs = [];
    for (const t of region.matchAll(/data-videoid="([\w-]{11})"/g)) thumbs.push({ id: t[1], index: t.index });
    const seen = new Set();
    const items = [];
    thumbs.forEach((t, k) => {
      if (seen.has(t.id)) return;
      seen.add(t.id);
      const seg = region.slice(t.index, k + 1 < thumbs.length ? thumbs[k + 1].index : region.length);
      const tm = seg.match(/class="epyt-gallery-title"[^>]*>([\s\S]*?)<\/div>/i);
      const title = tm ? decodeEntitiesLite(tm[1].replace(/<[^>]*>/g, '')).trim() : '';
      items.push({ id: t.id, title });
    });
    let replacement = '';
    if (items.length) {
      const cards = items.map((it, i) => ytGalleryItem(it, i === 0)).join('\n');
      replacement = `<section class="yt-gallery" aria-label="مكتبة فيديوهات">
  <div class="yt-gallery__head"><span class="yt-gallery__eyebrow">فيديوهات</span><span class="yt-gallery__count">${items.length} مقطع</span></div>
  <div class="yt-gallery__grid">${cards}</div>
</section>`;
    }
    s = s.slice(0, start) + replacement + s.slice(regionEnd);
  }
  return s;
}

// Drop any leftover plugin wrappers, keeping converted figures/players.
function cleanupEpytMarkup(html) {
  let s = String(html || '');
  const re = /<div\b[^>]*class="[^"]*epyt-[^"]*"[^>]*>/i;
  let guard = 0;
  while (guard++ < 300) {
    const m = re.exec(s);
    if (!m) break;
    const end = balancedDivEnd(s, m.index);
    if (end === -1) break;
    const block = s.slice(m.index, end);
    const kept = [];
    for (const fig of block.matchAll(/<figure\b[^>]*class="[^"]*video-embed[^"]*"[\s\S]*?<\/figure>/gi)) kept.push(fig[0]);
    for (const sec of block.matchAll(/<section\b[^>]*class="[^"]*tvq-player[^"]*"[\s\S]*?<\/section>/gi)) kept.push(sec[0]);
    s = s.slice(0, m.index) + kept.join('\n') + s.slice(end);
  }
  s = s.replace(/<img\b[^>]*epyt[^>]*>/gi, '');
  return s;
}

function renderMediaEmbeds(html, opts = {}) {
  const pageTitle = String(opts.title || '');
  const chunks = String(html || '').split(/(<figure\b[^>]*class="[^"]*video-embed[^"]*"[\s\S]*?<\/figure>)/i);
  let seq = 0;
  return chunks.map(chunk => {
    // Enhanced posts already contain a finished, responsive video figure.
    if (/^<figure\b[^>]*video-embed/i.test(chunk)) return chunk;
    let out = convertEpytGalleries(chunk);

    out = out.replace(/<iframe\b[^>]*\bsrc\s*=\s*["']([^"']*tvquran\.com[^"']*)["'][^>]*>[\s\S]*?<\/iframe>|<iframe\b[^>]*\bsrc\s*=\s*["']([^"']*tvquran\.com[^"']*)["'][^>]*\/>/gi,
      (tag, srcA, srcB) => {
        seq += 1;
        return renderTvquranEmbed(tag, srcA || srcB, pageTitle, seq);
      });

    out = out.replace(/<iframe\b[^>]*\bsrc\s*=\s*["']([^"']*(?:youtube\.com|youtu\.be)[^"']*)["'][^>]*>[\s\S]*?<\/iframe>|<iframe\b[^>]*\bsrc\s*=\s*["']([^"']*(?:youtube\.com|youtu\.be)[^"']*)["'][^>]*\/>/gi,
      (tag, srcA, srcB) => {
        if (/data-yt-gallery/i.test(tag)) return tag;
        seq += 1;
        return renderYoutubeEmbed(srcA || srcB, pageTitle, seq);
      });

    // WordPress embed blocks stored the provider URL as plain text.
    out = out.replace(/<figure\b[^>]*class="[^"]*wp-block-embed[^"]*"[\s\S]*?<\/figure>/gi, (figure) => {
      const id = youtubeIdFrom(figure);
      if (!id) return figure;
      seq += 1;
      return renderYoutubeEmbed(`https://www.youtube.com/embed/${id}`, pageTitle, seq);
    });

    // Plain links to YouTube.
    out = out.replace(/<a\b[^>]*href=["']([^"']*(?:youtube\.com|youtu\.be)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi,
      (tag, href) => {
        const id = youtubeIdFrom(href);
        if (!id) return tag;
        seq += 1;
        return renderYoutubeEmbed(`https://www.youtube.com/embed/${id}`, pageTitle, seq);
      });

    // Bare YouTube URLs in the text.
    out = out.replace(/(?<!["'=])(https?:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|live\/|embed\/|shorts\/)|youtu\.be\/)[\w-]{11}[^\s<"']*)/gi,
      (url) => {
        const id = youtubeIdFrom(url);
        if (!id) return url;
        seq += 1;
        return renderYoutubeEmbed(`https://www.youtube.com/embed/${id}`, pageTitle, seq);
      });

    out = cleanupEpytMarkup(out);
    // qurancomplex.gov.sa forbids embedding (X-Frame-Options: DENY + CSP
    // frame-ancestors none), so its iframes can never render. Offer direct links.
    out = out.replace(/<iframe\b[^>]*\bsrc\s*=\s*["']?[^"'\s>]*qurancomplex\.(?:gov\.sa|ly)[^"'\s>]*["']?[^>]*>[\s\S]*?<\/iframe>/gi, () => `<div class="ext-reader">
      <p class="ext-reader__title">قراءة المصحف أون لاين</p>
      <p class="ext-reader__note">الموقع الخارجي لا يسمح بعرضه داخل صفحات أخرى، لذلك نضع لك روابط مباشرة بدلًا من المشغل المعطّل.</p>
      <div class="ext-reader__actions">
        <a class="btn" href="/quran-karim/">اقرأ السور في الموقع</a>
        <a class="btn btn--ghost" href="https://archive.org/download/quran_hafs_with_bookmark/quran_with_bookmark.pdf" target="_blank" rel="noopener nofollow">تنزيل PDF (حفص)</a>
        <a class="btn btn--ghost" href="https://www.qurancomplex.ly/" target="_blank" rel="noopener nofollow">موقع مجمع القرآن</a>
      </div>
    </div>`);
    // Any remaining third-party iframe (archive.org, SoundCloud, Google Docs...)
    // gets a responsive 16:9 wrapper so it never overflows on mobile.
    out = out.replace(/<iframe\b(?![^>]*data-emb)[^>]*>[\s\S]*?<\/iframe>/gi, (tag) => `<div class="embed-responsive">${tag}</div>`);
    return out;
  }).join('');
}

function renderYoutubeEmbed(src, pageTitle, seq) {
  const id = youtubeIdFrom(src);
  const meta = youtubeMeta[id] || null;
  const title = meta?.title || pageTitle || 'فيديو من يوتيوب';
  const summary = meta?.author
    ? `فيديو من قناة ${meta.author} على يوتيوب، اخترناه لكم ضمن محتوى الموقع.`
    : 'فيديو من يوتيوب مضمّن داخل هذه الصفحة.';
  return videoFigure({
    type: 'youtube',
    shape: 'wide',
    src: `https://www.youtube.com/embed/${id}`,
    title,
    summary,
    controlId: `media-${seq}-yt`,
  });
}

function renderTvquranEmbed(tag, src, pageTitle, seq) {
  const normalized = normalizeEmbedUrl(src);
  const key = normalized ? new URL(normalized).pathname : '';
  let entry = (key && (tvquranCache[key] || tvquranCache[key.replace(/\/$/, '')])) || null;
  const shape = /\/selection\/|height=["']2\d\d["']/i.test(tag) ? 'wide' : 'tall';

  // A handful of cached TVQuran pages expose no playable tracks. When the same
  // reciter has another working collection, use it instead of falling back to
  // the external (sky-blue) player.
  if (!entry?.tracks?.length) {
    const substitute = findTvquranSubstitute(entry, key, pageTitle);
    if (substitute) entry = substitute;
  }

  if (!entry?.tracks?.length) {
    return videoFigure({
      type: 'tv',
      shape,
      src: normalized || src,
      title: pageTitle || 'تلاوة من قرآن تي في',
      summary: 'مشغل تلاوات من قرآن تي في. اختر السورة أو التلاوة من داخل المشغل.',
      controlId: `media-${seq}-tv`,
    });
  }

  const tracks = entry.tracks;
  const isCollection = entry.kind === 'collection';
  const first = tracks[0];
  const heading = entry.title || (entry.reciter ? `${entry.reciter}${entry.riwayah ? ` — ${entry.riwayah}` : ''}` : pageTitle || 'تلاوات قرآنية');
  const metaBits = [
    entry.reciter && !heading.includes(entry.reciter) ? entry.reciter : '',
    entry.riwayah ? `رواية ${entry.riwayah}` : '',
    entry.category || '',
  ].filter(Boolean);
  const unit = isCollection ? 'سورة' : 'تلاوة';
  const options = tracks.map((track, index) => {
    const label = track.title || `${unit} ${index + 1}`;
    return `<option value="${index}" data-src="${esc(track.src)}" data-title="${esc(label)}" data-page="${esc(track.page || '')}"${index === 0 ? ' selected' : ''}>${esc(label)}</option>`;
  }).join('');
  const picker = tracks.length > 1 ? `
      <div class="tvq-player__picker">
        <button type="button" class="tvq-nav" data-tvq-prev aria-label="التلاوة السابقة">السابق</button>
        <label class="tvq-select"><span>اختر ${isCollection ? 'السورة' : 'التلاوة'}</span><select data-tvq-select>${options}</select></label>
        <button type="button" class="tvq-nav" data-tvq-next aria-label="التلاوة التالية">التالي</button>
      </div>` : '';

  return `<section class="tvq-player" data-tvq-player aria-label="مشغل ${esc(unit)}">
  <div class="tvq-player__head">
    <div class="tvq-player__headtext">
      <span class="tvq-player__eyebrow">مشغل قرآن فويس</span>
      <h2 class="tvq-player__title">${esc(heading)}</h2>
      ${metaBits.length ? `<p class="tvq-player__sub">${esc(metaBits.join(' · '))}</p>` : ''}
    </div>
    <span class="tvq-player__count">${tracks.length} ${unit}</span>
  </div>
  <div class="tvq-player__body">
    <audio class="tvq-player__audio" controls preload="none" data-tvq-audio src="${esc(first.src)}"></audio>
    <div class="tvq-player__bar">
      <p class="tvq-player__now"><span>يُستمع الآن</span> <strong data-tvq-now>${esc(first.title || heading)}</strong></p>
      <div class="tvq-player__actions">
        <a class="tvq-btn" data-tvq-download href="${esc(first.src)}" download>تحميل ${unit === 'سورة' ? 'السورة' : 'التلاوة'}</a>
        ${entry.sourceUrl ? `<a class="tvq-btn tvq-btn--ghost" href="${esc(entry.sourceUrl)}" target="_blank" rel="noopener nofollow">صفحة المصدر</a>` : ''}
      </div>
    </div>
    ${picker}
  </div>
</section>`;
}

function findTvquranSubstitute(entry, key, pageTitle) {
  let reciter = String(entry?.reciter || '').trim();
  if (!reciter) {
    // The failing page sometimes yields no metadata at all; recover the reciter
    // name from the article heading, then look for their working collection.
    reciter = [...new Set(Object.values(tvquranCache).map(candidate => String(candidate?.reciter || '').trim()).filter(Boolean))]
      .filter(name => name.length >= 6 && String(pageTitle || '').includes(name))
      .sort((a, b) => b.length - a.length)[0] || '';
  }
  if (!reciter) return null;
  const candidates = Object.entries(tvquranCache).filter(([candidateKey, candidate]) => {
    if (candidateKey === key) return false;
    if (String(candidate?.reciter || '').trim() !== reciter) return false;
    if (!candidate?.tracks?.length) return false;
    return candidate.kind === entry?.kind || entry?.kind === 'collection';
  });
  // Prefer complete collections, then the largest available collection.
  candidates.sort((a, b) => {
    const ac = a[1].kind === 'collection' ? 1 : 0;
    const bc = b[1].kind === 'collection' ? 1 : 0;
    if (ac !== bc) return bc - ac;
    return (b[1].tracks?.length || 0) - (a[1].tracks?.length || 0);
  });
  return candidates.length ? candidates[0][1] : null;
}

function videoFigure({ type, shape, src, title, summary, controlId }) {
  const isVideo = type !== 'tv';
  const controls = isVideo ? `
  <input class="video-size-input" type="radio" name="${esc(controlId)}" id="${esc(controlId)}-large" value="large" checked>
  <label class="video-size-label" for="${esc(controlId)}-large">كبير</label>
  <input class="video-size-input" type="radio" name="${esc(controlId)}" id="${esc(controlId)}-medium" value="medium">
  <label class="video-size-label" for="${esc(controlId)}-medium">متوسط</label>
  <input class="video-size-input" type="radio" name="${esc(controlId)}" id="${esc(controlId)}-full" value="full">
  <label class="video-size-label" for="${esc(controlId)}-full">كامل الشاشة</label>` : '';
  return `<figure class="video-embed video-embed--${esc(type)}">
  <figcaption class="video-caption"><strong>${esc(title)}</strong>${summary ? `<span>${esc(summary)}</span>` : ''}</figcaption>${controls}
  <div class="video-frame video-frame--${esc(type)}" data-shape="${esc(shape)}">
    <iframe src="${esc(src)}" title="${esc(title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen data-emb="1"></iframe>
  </div>
</figure>`;
}

function youtubeIdFrom(value) {
  const match = String(value || '').match(/(?:youtube\.com\/(?:embed\/|watch\?v=|live\/|shorts\/)|youtu\.be\/)([\w-]{11})/i);
  return match ? match[1] : '';
}

function normalizeEmbedUrl(raw) {
  let value = String(raw || '').trim();
  if (!value) return '';
  if (value.startsWith('//')) value = `https:${value}`;
  if (!/^https?:/i.test(value)) return '';
  try { return new URL(value).href; } catch { return ''; }
}

function quranComplexTarget(raw) {
  const u = String(raw || '').toLowerCase();
  if (/warsh/.test(u)) return 'https://warsh.qurancomplex.ly/';
  if (/qaloon/.test(u)) return 'https://qaloon.qurancomplex.ly/';
  if (/shouba|shubah/.test(u)) return 'https://shubah.qurancomplex.ly/';
  if (/sousi|susi/.test(u)) return 'https://susi.qurancomplex.ly/';
  if (/douri/.test(u)) return 'https://douri.qurancomplex.ly/';
  if (/isdarat|\.pdf|archive|braille/.test(u)) return 'https://archive.qurancomplex.ly/mushaf-pdf/';
  if (/audio|huthify|muaiqly|ayyoub|muhanna|akhdar|quran-hafs/.test(u)) return 'https://hafs.qurancomplex.ly/';
  return 'https://www.qurancomplex.ly/';
}

function renderEmbeddedWidgets(html) {
  let s = String(html || '');
  s = s.replace(/https?:\/\/(?:www\.)?qurancomplex\.gov\.sa[^"'\s)<]*/gi, (u) => quranComplexTarget(u));
  s = replaceAsmaWidgets(s);
  s = renderQuranShortcodes(s);
  s = renderReciterWidgets(s);
  s = rewriteImages(s);
  return s;
}

function replaceEmbeddedBuilderDocs(html) {
  // The homepage used to embed the whole widget builder as a nested HTML
  // document. Scripts and styles are stripped for security, so the shell is
  // useless there; replace it with a clear link to the working builder.
  return html.replace(/<!--\s*wp:html\s*-->\s*<!DOCTYPE html>\s*<html\b[^>]*lang="ar"[\s\S]*?<\/html>\s*<!--\s*\/wp:html\s*-->/i, renderBuilderCta());
}

function renderBuilderCta() {
  return `<section class="builder-cta">
    <div class="builder-cta__icon" aria-hidden="true">🎛️</div>
    <div class="builder-cta__body">
      <span class="builder-cta__eyebrow">منشئ الودجت</span>
      <h2>اصنع ودجت أسماء الله الحسنى بلونك المفضل</h2>
      <p>خصص اللون والخط وطريقة العرض، عاين النتيجة مباشرة، ثم انسخ كود التضمين لموقعك.</p>
    </div>
    <a class="kb-button" href="/أسماء-الله-الحسنى-api/">افتح منشئ الودجت</a>
  </section>`;
}

function replaceAsmaWidgets(html) {
  if (!asma.names) return html;
  let shown = 0;
  return html.replace(/<a\b[^>]*class="[^"]*asma-widget-embed[^"]*"[^>]*>[\s\S]*?<\/a>\s*/gi, () => {
    shown += 1;
    if (shown > 1) return renderAsmaLink();
    const color = (html.match(/data-color="(#[0-9a-f]{6})"/i) || [])[1] || '#40645c';
    return renderAsmaWidget(color);
  });
}

function renderAsmaWidget(color) {
  const id = `asma-app-${++asmaInstance}`;
  const names = asma.names || [];
  const cards = names.map((n, i) => `
        <li class="asma-item" data-asma-item data-index="${i + 1}" data-ar="${esc(n.ar)}" data-en="${esc(n.en)}" data-mean="${esc(n.mean)}">
          <span class="asma-item__num" aria-hidden="true">${i + 1}</span>
          <span class="asma-item__text">
            <span class="asma-item__ar" lang="ar" dir="rtl">${plain(n.ar)}</span>
            <span class="asma-item__en" lang="en" dir="ltr">${plain(n.en)}</span>
            <span class="asma-item__mean" lang="en" dir="ltr">${plain(n.mean)}</span>
          </span>
        </li>`).join('');
  return `<section class="asma-app" id="${id}" style="--asma-color:${esc(color)}" data-asma data-asma-view="grid" data-asma-lang="both" aria-labelledby="${id}-title">
    <header class="asma-app__head">
      <div>
        <span class="asma-app__eyebrow">تأمّل · Translate · Recite</span>
        <h2 id="${id}-title">أسماء الله الحسنى</h2>
        <p>The 99 Names of Allah — العربية والإنجليزية مع المعنى</p>
      </div>
      <div class="asma-app__badge" aria-label="عدد الأسماء"><strong>${names.length}</strong><span>اسمًا</span></div>
    </header>

    <div class="asma-toolbar" role="group" aria-label="أدوات عرض الأسماء">
      <label class="asma-control asma-control--search">
        <span>بحث سريع</span>
        <input type="search" data-asma-search placeholder="مثال: الرحمن / Merciful" autocomplete="off">
      </label>
      <div class="asma-control">
        <span>طريقة العرض</span>
        <div class="asma-segment" role="group" aria-label="طريقة العرض">
          <button type="button" data-asma-view="grid" class="is-active" aria-pressed="true">شبكة</button>
          <button type="button" data-asma-view="list" aria-pressed="false">قائمة</button>
          <button type="button" data-asma-view="large" aria-pressed="false">كبير</button>
        </div>
      </div>
      <label class="asma-control">
        <span>اللغة</span>
        <select data-asma-lang>
          <option value="both">العربية + English</option>
          <option value="ar">العربية فقط</option>
          <option value="en">English only</option>
        </select>
      </label>
      <label class="asma-control">
        <span>الخط</span>
        <select data-asma-font>
          <option value="amiri">أميري — Amiri</option>
          <option value="naskh">نسخ — Noto Naskh</option>
          <option value="scheherazade">الشرح — Scheherazade</option>
          <option value="ruqaa">رقعة — Aref Ruqaa</option>
          <option value="tajawal">طجوال — Tajawal</option>
          <option value="cairo">القاهرة — Cairo</option>
        </select>
      </label>
      <label class="asma-control asma-control--size">
        <span>الحجم <output data-asma-size-output>24</output>px</span>
        <input type="range" data-asma-size min="18" max="36" step="1" value="24">
      </label>
      <label class="asma-check">
        <input type="checkbox" data-asma-mean checked>
        <span>إظهار المعاني</span>
      </label>
      <button type="button" class="asma-reset" data-asma-reset>إعادة الضبط</button>
    </div>

    <div class="asma-status" aria-live="polite">عرض <strong data-asma-count>${names.length}</strong> من ${names.length} اسمًا</div>
    <ol class="asma-app__list" data-asma-list>${cards}</ol>
    <p class="asma-app__empty" data-asma-empty hidden>لا توجد أسماء مطابقة. جرّب كلمة أخرى.</p>
    <footer class="asma-app__foot">
      <span>الأسماء الكاملة مضمّنة في الصفحة وتعمل بدون JavaScript؛ الأدوات أعلاه تُحسّن العرض فقط.</span>
      <a class="asma-app__builder-link" href="/أسماء-الله-الحسنى-api/">تخصيص المظهر ونسخ كود التضمين ↗</a>
    </footer>
  </section>`;
}

function renderAsmaLink() {
  const href = asma.meta?.targetPath || '/%d8%a3%d8%b3%d9%85%d8%a7%d8%a1-%d8%a7%d9%84%d9%84%d9%87-%d8%a7%d9%84%d8%ad%d8%b3%d9%86%d9%89/';
  return `<aside class="asma-widget asma-widget--link">
    <h2>أسماء الله الحسنى</h2>
    <p>الأسماء التسعة والتسعون مع المعنى بالإنجليزية، مضمّنة في صفحة مستقلة سريعة.</p>
    <a class="kb-button" href="${esc(href)}">عرض الأسماء</a>
  </aside>`;
}

function renderAsmaBuilder() {
  const names = asma.names || [];
  const targetPath = asma.meta?.targetPath || '/%d8%a3%d8%b3%d9%85%d8%a7%d8%a1-%d8%a7%d9%84%d9%84%d9%87-%d8%a7%d9%84%d8%ad%d8%b3%d9%86%d9%89/';
  const embedUrl = siteUrl + targetPath;
  const swatches = ['#0f766e', '#1d4ed8', '#d97706', '#be123c', '#7c3aed', '#047857', '#b45309', '#1e293b'];
  const items = names.map((n, i) => `<li class="builder-name" data-builder-name>
      <span class="builder-name__num" aria-hidden="true">${i + 1}</span>
      <span class="builder-name__ar" lang="ar" dir="rtl">${plain(n.ar)}</span>
      <span class="builder-name__en" lang="en" dir="ltr">${plain(n.en)}</span>
      <span class="builder-name__mean" lang="en" dir="ltr">${plain(n.mean)}</span>
    </li>`).join('');
  const swatchButtons = swatches.map((color, i) => `<button type="button" class="builder-swatch${i === 0 ? ' is-active' : ''}" data-builder-swatch="${color}" style="--swatch:${color}" aria-label="اللون ${color}" aria-pressed="${i === 0}"></button>`).join('');
  return `<section class="builder" data-builder data-builder-embed-url="${esc(embedUrl)}">
    <header class="builder__hero">
      <div>
        <span class="builder__eyebrow">أسماء الله الحسنى API · v1.1</span>
        <h2>منشئ ودجت أسماء الله الحسنى</h2>
        <p>خصص اللون والخط وطريقة العرض، شاهد النتيجة فوراً، ثم انسخ كود التضمين لموقعك على Blogger أو WordPress.</p>
      </div>
      <div class="builder__hero-badge" aria-hidden="true"><strong>99</strong><span>اسمًا</span></div>
    </header>

    <div class="builder__workspace">
      <aside class="builder__panel" aria-label="تخصيص المظهر">
        <button type="button" class="builder__panel-toggle" data-builder-toggle aria-expanded="true" aria-controls="builder-controls">
          <span><span aria-hidden="true">⚙️</span> تخصيص المظهر</span>
          <span class="builder__chevron" aria-hidden="true">⌃</span>
        </button>
        <div class="builder__controls" id="builder-controls" data-builder-controls>
          <fieldset class="builder-field">
            <legend>اللون الأساسي</legend>
            <div class="builder-swatches">${swatchButtons}
              <label class="builder-swatch builder-swatch--custom" title="اختر أي لون">
                <input type="color" value="#0f766e" data-builder-color aria-label="لون مخصص">
                <span aria-hidden="true">+</span>
              </label>
            </div>
            <p class="builder-field__hint">اختر لوناً جاهزاً أو اضغط <strong>+</strong> لاختيار أي لون تريده.</p>
          </fieldset>

          <fieldset class="builder-field">
            <legend>طريقة العرض</legend>
            <div class="builder-segment" role="group" aria-label="طريقة العرض">
              <button type="button" class="is-active" data-builder-layout="grid" aria-pressed="true">شبكة</button>
              <button type="button" data-builder-layout="list" aria-pressed="false">قائمة</button>
            </div>
          </fieldset>

          <label class="builder-field">
            <span class="builder-field__label">الخط</span>
            <select data-builder-font>
              <option value="amiri" selected>أميري — Amiri</option>
              <option value="naskh">نسخ — Noto Naskh</option>
              <option value="scheherazade">الشرح — Scheherazade</option>
              <option value="ruqaa">رقعة — Aref Ruqaa</option>
              <option value="tajawal">طجوال — Tajawal</option>
              <option value="cairo">القاهرة — Cairo</option>
            </select>
          </label>

          <label class="builder-field">
            <span class="builder-field__label">حجم الخط <output data-builder-size-output>100</output>%</span>
            <input type="range" min="80" max="150" step="5" value="100" data-builder-size>
          </label>

          <label class="builder-toggle">
            <input type="checkbox" data-builder-trans checked>
            <span>إظهار الترجمة (English)</span>
          </label>
          <label class="builder-toggle">
            <input type="checkbox" data-builder-mean checked>
            <span>إظهار المعنى</span>
          </label>

          <button type="button" class="builder-generate" data-builder-generate>توليد كود التضمين</button>
        </div>
      </aside>

      <div class="builder__preview-wrap">
        <div class="builder__preview-head">
          <h3>معاينة حية <span>Live Preview</span></h3>
          <span class="builder__preview-note">تتغير مباشرة مع كل خيار</span>
        </div>
        <div class="builder__preview" data-builder-preview data-layout="grid" style="--builder-color:#0f766e;--builder-size:1">
          <div class="builder__preview-heading">
            <strong>أسماء الله الحسنى</strong>
            <span>The 99 Names of Allah</span>
          </div>
          <ol class="builder__names" data-builder-list>${items}</ol>
        </div>
      </div>
    </div>

    <section class="builder__code" data-builder-code hidden aria-labelledby="builder-code-title">
      <div class="builder__code-head">
        <div>
          <h3 id="builder-code-title">كود التضمين</h3>
          <p>انسخ الكود التالي وضعه في موقعك (Blogger أو WordPress). يعمل بدون أي مكتبات خارجية.</p>
        </div>
        <button type="button" class="builder__code-close" data-builder-close aria-label="إغلاق">✕</button>
      </div>
      <textarea class="builder__code-area" data-builder-output readonly rows="5" aria-label="كود التضمين"></textarea>
      <div class="builder__code-actions">
        <button type="button" class="builder-generate" data-builder-copy>نسخ الكود</button>
        <span class="builder__copy-status" data-builder-copy-status aria-live="polite"></span>
      </div>
    </section>
  </section>`;
}

function buildJuzData() {
  if (buildJuzData._cache) return buildJuzData._cache;
  const pagesDir = path.join(dataDir, 'upstream-quran', 'pages');
  const map = new Map();
  for (let p = 1; p <= 604; p++) {
    let data;
    try { data = JSON.parse(fs.readFileSync(path.join(pagesDir, `${p}.json`), 'utf8')); } catch { continue; }
    for (const row of (data.ayahs || [])) {
      const j = Number(row[4]);
      if (!j || map.has(j)) continue;
      map.set(j, {
        j, page: p, surah: Number(row[2]), ayah: Number(row[3]),
        text: String(row[1] || '').replace(/^\uFEFF/, '').slice(0, 64)
      });
    }
  }
  buildJuzData._cache = [...map.values()].sort((a, b) => a.j - b.j);
  return buildJuzData._cache;
}

// Ayah global number -> mushaf page (1..604). Index = global ayah number.
function buildAyahPageMap() {
  if (buildAyahPageMap._cache) return buildAyahPageMap._cache;
  const pagesDir = path.join(dataDir, 'upstream-quran', 'pages');
  const map = new Array(6237).fill(0);
  for (let p = 1; p <= 604; p++) {
    let data;
    try { data = JSON.parse(fs.readFileSync(path.join(pagesDir, `${p}.json`), 'utf8')); } catch { continue; }
    for (const row of (data.ayahs || [])) {
      const g = Number(row[0]);
      if (g >= 1 && g <= 6236) map[g] = p;
    }
  }
  buildAyahPageMap._cache = map;
  return map;
}

// Mushaf reader — standalone Qaloon-style web app at /mushaf/:
// printed 604-page mushaf layout, slim top bar, index drawer, tap-ayah floating
// toolbar + bottom sheet, audio player with memorization tools (repeat, range,
// speed, auto-next, reciter).
function renderMushafReader() {
  let readerHtml = '';
  try {
    fs.accessSync(path.join(dataDir, 'upstream-quran', 'meta.json'));
    const juzJson = JSON.stringify(buildJuzData()).replace(/</g, '\\u003c');
    const pageMapJson = JSON.stringify(buildAyahPageMap()).replace(/</g, '\\u003c');
    readerHtml = `
  <div class="m-app" data-mushaf id="mushaf" aria-label="المصحف الشريف">
    <header class="m-topbar">
      <button type="button" class="m-icon-btn" data-m-drawer-open aria-label="الفهرس" title="الفهرس" aria-expanded="false">☰</button>
      <div class="m-topbar__title" data-m-title>المصحف الشريف</div>
      <div class="m-topbar__actions">
        <button type="button" class="m-icon-btn" data-m-play-surah aria-label="استماع من بداية الصفحة" title="استماع من بداية الصفحة">▶</button>
        <button type="button" class="m-icon-btn" data-m-settings-toggle aria-label="المزيد والإعدادات" title="المزيد والإعدادات" aria-expanded="false">⋮</button>
      </div>
    </header>

    <div class="m-panel" data-m-settings hidden role="dialog" aria-label="الإعدادات">
      <div class="m-panel__head">
        <strong>الإعدادات</strong>
        <button type="button" class="m-icon-btn m-icon-btn--plain" data-m-settings-close aria-label="إغلاق">✕</button>
      </div>
      <div class="m-panel__body">
        <div class="m-set-row m-set-row--reciter">
          <span class="m-set-label">القارئ</span>
          <select class="m-select" data-m-reciter aria-label="اختيار القارئ"></select>
        </div>
        <div class="m-set-row">
          <span class="m-set-label">المظهر</span>
          <div class="m-seg" role="group" aria-label="المظهر">
            <button type="button" class="m-seg__btn" data-m-theme-set="light">نهاري</button>
            <button type="button" class="m-seg__btn" data-m-theme-set="dark">ليلي</button>
          </div>
        </div>
        <div class="m-set-row">
          <span class="m-set-label">الخط</span>
          <select class="m-select" data-m-font-family aria-label="نوع الخط">
            <option value="amiriquran">Amiri Quran (تجويد ملوّن)</option>
            <option value="scheherazade">Scheherazade New (عثماني واضح)</option>
            <option value="naskh">Noto Naskh Arabic (نسخ حديث)</option>
          </select>
        </div>
        <div class="m-set-row">
          <span class="m-set-label">حجم الخط</span>
          <div class="m-fontctrl">
            <button type="button" class="m-font-btn" data-m-font-minus aria-label="تصغير الخط">أ−</button>
            <span class="m-fontctrl__val" data-m-font-val>28</span>
            <button type="button" class="m-font-btn" data-m-font-plus aria-label="تكبير الخط">أ+</button>
          </div>
        </div>
        <label class="m-toggle"><input type="checkbox" data-m-tajweed checked><span>التجويد الملوّن</span></label>
        <label class="m-toggle"><input type="checkbox" data-m-translation><span>إظهار الترجمة تحت الآيات</span></label>
        <select class="m-select" data-m-translation-lang hidden aria-label="لغة الترجمة"></select>
        <label class="m-toggle"><input type="checkbox" data-m-tafsir><span>إظهار التفسير تحت الآيات</span></label>
        <div class="m-set-row m-set-row--buttons">
          <button type="button" class="m-quick__btn" data-m-bookmark-page aria-pressed="false">⚑ حفظ علامة لهذه الصفحة</button>
          <button type="button" class="m-quick__btn" data-m-export>⬇ تنزيل نص الصفحة</button>
        </div>
        <details class="m-tech">
          <summary>معلومات المصادر والتراخيص</summary>
          <div class="m-tech__body" data-m-sources></div>
          <div class="m-tech__body" data-m-tajweed-guide></div>
        </details>
        <p class="m-set-note">الرواية: <strong>حفص عن عاصم</strong> · النص العثماني (Tanzil)</p>
      </div>
    </div>

    <main class="m-reader" data-m-body>
      <article class="m-page" data-m-page aria-label="صفحة المصحف">
        <div class="m-page__head" data-m-page-head></div>
        <div class="m-ayahs is-mushaf" data-m-ayahs></div>
        <div class="m-page__foot" data-m-page-foot></div>
      </article>
    </main>

    <footer class="m-pager" data-m-pager>
      <button type="button" class="m-pager__btn" data-m-prev aria-label="الصفحة السابقة" title="الصفحة السابقة">›</button>
      <span class="m-pager__pos" data-m-nav-pos>1 / 604</span>
      <button type="button" class="m-pager__btn" data-m-next aria-label="الصفحة التالية" title="الصفحة التالية">‹</button>
    </footer>

    <section class="m-player" data-m-player hidden aria-label="مشغل التلاوة">
      <div class="m-player__main">
        <button type="button" class="m-player__btn" data-m-audio-prev aria-label="الآية السابقة" title="الآية السابقة">⏮</button>
        <button type="button" class="m-player__btn m-player__btn--play" data-m-audio-toggle aria-label="تشغيل/إيقاف" title="تشغيل/إيقاف">▶</button>
        <button type="button" class="m-player__btn" data-m-audio-next aria-label="الآية التالية" title="الآية التالية">⏭</button>
        <div class="m-player__info">
          <strong data-m-player-ref>—</strong>
          <button type="button" class="m-player__reciter" data-m-reciter-open title="تغيير القارئ وخيارات التلاوة" aria-label="تغيير القارئ وخيارات التلاوة">
            <span class="m-player__reciter-name" data-m-player-reciter>—</span>
            <span class="m-player__reciter-change">تغيير القارئ ▾</span>
          </button>
        </div>
        <button type="button" class="m-player__more" data-m-player-options aria-label="خيارات الاستماع والحفظ" aria-expanded="false">
          <span class="m-player__more-ic" aria-hidden="true">↻</span>
          <span>خيارات الحفظ</span>
          <span class="m-player__more-ar" data-m-player-options-ar aria-hidden="true">▾</span>
        </button>
        <button type="button" class="m-player__btn m-player__close" data-m-player-close aria-label="إغلاق المشغل" title="إغلاق المشغل">✕</button>
      </div>
      <div class="m-player__opts" data-m-player-opts hidden>
        <label class="m-opt">القارئ
          <select data-m-reciter aria-label="اختيار القارئ من المشغل"></select>
        </label>
        <label class="m-opt">تكرار الآية
          <select data-m-repeat aria-label="تكرار الآية">
            <option value="0">بدون تكرار</option>
            <option value="1">مرتان</option>
            <option value="2">3 مرات</option>
            <option value="4">5 مرات</option>
            <option value="9">10 مرات</option>
            <option value="-1">تكرار مستمر</option>
          </select>
        </label>
        <label class="m-opt">سرعة القراءة
          <select data-m-speed aria-label="سرعة القراءة">
            <option value="0.75">0.75×</option>
            <option value="1">1×</option>
            <option value="1.25">1.25×</option>
            <option value="1.5">1.5×</option>
            <option value="1.75">1.75×</option>
            <option value="2">2×</option>
          </select>
        </label>
        <div class="m-opt m-opt--range">
          <span data-m-range-label>نطاق الحفظ (من آية إلى آية)</span>
          <div class="m-range">
            <input type="number" min="1" data-m-range-from placeholder="من" aria-label="من آية">
            <span>–</span>
            <input type="number" min="1" data-m-range-to placeholder="إلى" aria-label="إلى آية">
            <button type="button" class="m-quick__btn m-quick__btn--sm" data-m-range-apply>تشغيل النطاق</button>
            <button type="button" class="m-quick__btn m-quick__btn--sm" data-m-range-clear>إلغاء</button>
          </div>
        </div>
        <label class="m-toggle"><input type="checkbox" data-m-auto-next checked><span>الانتقال التلقائي للآية التالية</span></label>
        <label class="m-toggle"><input type="checkbox" data-m-repeat-range><span>تكرار النطاق المحدد</span></label>
      </div>
    </section>

    <div class="m-aybar" data-m-aybar hidden role="toolbar" aria-label="أدوات الآية">
      <span class="m-aybar__ref" data-m-aybar-ref></span>
      <button type="button" class="m-aybar__btn" data-m-aybar-play aria-label="استماع للآية" title="استماع للآية">▶</button>
      <button type="button" class="m-aybar__btn" data-m-aybar-trans aria-label="الترجمة والتفسير" title="الترجمة والتفسير">◎</button>
      <button type="button" class="m-aybar__btn" data-m-aybar-mark aria-label="حفظ علامة" title="حفظ علامة">⚑</button>
      <button type="button" class="m-aybar__btn" data-m-aybar-more aria-label="المزيد" title="المزيد">⋯</button>
    </div>

    <div class="m-chooser-backdrop" data-m-chooser-backdrop hidden></div>
    <div class="m-chooser" data-m-chooser hidden role="dialog" aria-modal="true" aria-label="اختيار نقطة بداية التشغيل">
      <div class="m-chooser__head">
        <strong>من أين يبدأ التشغيل؟</strong>
        <button type="button" class="m-icon-btn m-icon-btn--plain" data-m-chooser-close aria-label="إغلاق">✕</button>
      </div>
      <p class="m-chooser__sub" data-m-chooser-sub></p>
      <div class="m-chooser__list" data-m-chooser-list></div>
    </div>

    <div class="m-backdrop" data-m-backdrop hidden></div>
    <aside class="m-drawer" data-m-drawer hidden aria-label="الفهرس">
      <div class="m-drawer__head">
        <strong>الفهرس</strong>
        <button type="button" class="m-icon-btn m-icon-btn--plain" data-m-drawer-close aria-label="إغلاق الفهرس">✕</button>
      </div>
      <div class="m-drawer__tabs" role="tablist" aria-label="أقسام الفهرس">
        <button type="button" class="m-drawer__tab is-active" data-m-index-tab="surahs" role="tab" aria-selected="true">السور</button>
        <button type="button" class="m-drawer__tab" data-m-index-tab="juz" role="tab" aria-selected="false">الأجزاء</button>
        <button type="button" class="m-drawer__tab" data-m-index-tab="marks" role="tab" aria-selected="false">العلامات</button>
      </div>
      <div class="m-drawer__panel" data-m-index-panel="surahs">
        <input type="search" class="m-drawer__search" data-m-search placeholder="ابحث عن سورة…" aria-label="ابحث عن سورة">
        <details class="m-drawer__adv">
          <summary>بحث في آيات القرآن</summary>
          <input type="search" class="m-drawer__search" data-m-qsearch placeholder="اكتب كلمة أو جزء آية…" aria-label="بحث في نص القرآن">
        </details>
        <p class="m-drawer__qhead" data-m-qhead hidden aria-live="polite"></p>
        <div class="m-drawer__qresults" data-m-qresults hidden></div>
        <div class="m-drawer__list" data-m-list></div>
      </div>
      <div class="m-drawer__panel" data-m-index-panel="juz" hidden>
        <div class="m-drawer__jump">
          <label>صفحة <input type="number" min="1" max="604" data-m-page-input placeholder="1–604" aria-label="رقم الصفحة"></label>
          <button type="button" class="m-quick__btn m-quick__btn--sm" data-m-page-go>ذهاب</button>
        </div>
        <div class="m-drawer__list" data-m-juz-list></div>
      </div>
      <div class="m-drawer__panel" data-m-index-panel="marks" hidden>
        <div class="m-drawer__list" data-m-marks-list></div>
      </div>
      <a class="m-drawer__home" href="/">الموقع الرئيسي ←</a>
    </aside>

    <div class="m-sheet-backdrop" data-m-sheet-backdrop hidden></div>
    <section class="m-sheet" data-m-sheet hidden role="dialog" aria-modal="true" aria-label="تفاصيل الآية">
      <div class="m-sheet__grab" data-m-sheet-grab aria-hidden="true"><span></span></div>
      <div class="m-sheet__head">
        <div class="m-sheet__ref" data-m-sheet-ref>—</div>
        <button type="button" class="m-icon-btn m-icon-btn--plain" data-m-sheet-close aria-label="إغلاق">✕</button>
      </div>
      <div class="m-sheet__tabs" role="tablist" aria-label="تبويبات الآية">
        <button type="button" class="m-sheet__tab is-active" data-m-sheet-tab="tafsir" role="tab" aria-selected="true">التفسير</button>
        <button type="button" class="m-sheet__tab" data-m-sheet-tab="translation" role="tab" aria-selected="false">الترجمة</button>
        <button type="button" class="m-sheet__tab" data-m-sheet-tab="actions" role="tab" aria-selected="false">الإجراءات</button>
      </div>
      <div class="m-sheet__body">
        <div class="m-sheet__panel" data-m-sheet-panel="tafsir">
          <label class="m-sheet__lang">التفسير
            <select data-m-tafsir-edition aria-label="اختيار التفسير"></select>
          </label>
          <div class="m-tafsir-dl" data-m-tafsir-dl hidden>
            <span class="m-tafsir-dl__msg" data-m-tafsir-dl-msg></span>
            <span class="m-tafsir-dl__actions">
              <button type="button" class="m-quick__btn m-quick__btn--sm" data-m-tafsir-dl-btn>تنزيل التفسير</button>
              <button type="button" class="m-quick__btn m-quick__btn--sm" data-m-tafsir-rm hidden>حذف من الجهاز</button>
            </span>
          </div>
          <div class="m-sheet__ayah" data-m-sheet-ayah></div>
          <div class="m-sheet__text" data-m-sheet-tafsir></div>
        </div>
        <div class="m-sheet__panel" data-m-sheet-panel="translation" hidden>
          <label class="m-sheet__lang">لغة الترجمة <select data-m-sheet-lang aria-label="لغة الترجمة"></select></label>
          <div class="m-sheet__text" data-m-sheet-tr dir="auto"></div>
        </div>
        <div class="m-sheet__panel" data-m-sheet-panel="actions" hidden>
          <div class="m-sheet__actions">
            <button type="button" class="m-act" data-m-act="bookmark">⚑ حفظ علامة</button>
            <button type="button" class="m-act" data-m-act="play">▶ استماع</button>
            <button type="button" class="m-act" data-m-act="copy">⧉ نسخ الآية</button>
            <button type="button" class="m-act" data-m-act="share">↗ مشاركة</button>
          </div>
        </div>
      </div>
      <div class="m-sheet__foot">
        <button type="button" class="m-sheet__arrow" data-m-sheet-prev aria-label="الآية السابقة">›</button>
        <span class="m-sheet__pos" data-m-sheet-pos></span>
        <button type="button" class="m-sheet__arrow" data-m-sheet-next aria-label="الآية التالية">‹</button>
      </div>
    </section>
    <script type="application/json" data-m-juz-data>${juzJson}</script>
    <script type="application/json" data-m-page-map>${pageMapJson}</script>
    <audio data-m-audio preload="none"></audio>
  </div>`;
  } catch (e) { /* data missing */ }
  return readerHtml;
}

function generateMushafPage() {
  const content = renderMushafReader();
  if (!content) return;
  const canonical = siteUrl + '/mushaf/';
  const title = `المصحف الشريف | ${siteName}`;
  const description = 'المصحف الشريف برواية حفص عن عاصم في 604 صفحات: قراءة الصفحات كالمصحف المطبوع مع التجويد الملوّن، التفسير الميسّر، عشر ترجمات، تلاوة بعشرين قارئًا، وأدوات حفظ (تكرار الآية، نطاق الحفظ، سرعة القراءة).';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'المصحف الشريف',
    url: canonical,
    applicationCategory: 'EducationalApplication',
    operatingSystem: 'Any',
    inLanguage: 'ar',
    description,
    isPartOf: { '@type': 'WebSite', name: siteName, url: siteUrl }
  };
  const html = mushafTemplate
    .replaceAll('{{TITLE}}', esc(title))
    .replaceAll('{{DESCRIPTION}}', esc(description))
    .replaceAll('{{CANONICAL}}', esc(canonical))
    .replaceAll('{{SITE_NAME}}', esc(siteName))
    .replaceAll('{{JSON_LD}}', JSON.stringify(jsonLd).replace(/</g, '\\u003c'))
    .replaceAll('{{CONTENT}}', content);
  writePage('/mushaf/', html);
  allPages.push({ loc: canonical });
}

function renderQuranicLibrary() {
  return `<section class="lib" data-library>
  <p class="lib__intro">ابحث في السور والتفسير والترجمات وملفات PDF، أو <a href="/mushaf/">افتح المصحف للقراءة</a>.</p>
  <div class="lib__controls">
    <input class="lib__search" type="search" placeholder="ابحث عن سورة، تفسير، ترجمة، PDF…" aria-label="بحث في المكتبة" data-lib-search>
    <div class="lib__chips" role="group" aria-label="تصفية حسب النوع">
      <button type="button" class="lib-chip is-active" data-lib-type="mushaf">المصحف</button>
      <button type="button" class="lib-chip" data-lib-type="tafsir">التفسير</button>
      <button type="button" class="lib-chip" data-lib-type="translation">الترجمات</button>
      <button type="button" class="lib-chip" data-lib-type="pdf">ملفات PDF</button>
    </div>
    <label class="lib__lang">اللغة
      <select data-lib-lang>
        <option value="all">الكل</option>
        <option value="ar">العربية</option>
        <option value="en">English</option>
      </select>
    </label>
  </div>
  <div class="lib__browse" data-lib-browse>
    <p class="lib__count" data-lib-count aria-live="polite">جارٍ تحميل الفهرس…</p>
    <div class="lib__grid" data-lib-results></div>
    <button type="button" class="btn btn--ghost lib__more" data-lib-more hidden>عرض المزيد</button>
  </div>
  <noscript><p>البحث يحتاج JavaScript. يمكنك تصفح <a href="/quran-karim/">صفحات السور</a> مباشرة.</p></noscript>
</section>`;
}

function renderReciterHub() {
  if (!reciters.length) return '<p class="empty">قائمة القراء غير متاحة حالياً.</p>';
  const cards = reciters.map(r => {
    const src = `${r.base}/001001.mp3`;
    const initial = (r.ar || r.en || '?').trim().charAt(0);
    return `<article class="reciter-hub-card">
      <span class="reciter-hub-card__avatar" aria-hidden="true">${esc(initial)}</span>
      <div class="reciter-hub-card__info">
        <h3>${esc(r.ar)}</h3>
        <p>${esc(r.en)} · ${esc(String(r.bitrate))} kbps</p>
      </div>
      <div class="reciter-hub-card__actions">
        <button type="button" class="reciter-hub-card__play" data-hub-play data-src="${esc(src)}" data-name="${esc(r.ar)}">▶ استمع للفاتحة</button>
        <a class="reciter-hub-card__download" href="${esc(src)}" download rel="noopener">تحميل</a>
      </div>
    </article>`;
  }).join('');
  return `<section class="reciter-hub" data-reciter-hub>
    <div class="reciter-hub__head">
      <div>
        <span class="reciter-hub__eyebrow">أصوات قرآنية</span>
        <h2>اختر القارئ واستمع</h2>
        <p>${reciters.length} قارئاً. اضغط زر الاستماع لتشغيل سورة الفاتحة، أو حمّل التلاوة مباشرة.</p>
      </div>
      <span class="reciter-hub__badge"><strong>${reciters.length}</strong><span>قارئاً</span></span>
    </div>
    <div class="reciter-hub__player-bar">
      <audio class="reciter-hub__player" data-hub-player controls preload="none" aria-label="مشغل أصوات القراء"></audio>
      <span class="reciter-hub__now" data-hub-now>اختر قارئاً لبدء الاستماع</span>
    </div>
    <div class="reciter-hub__grid">${cards}</div>
  </section>`;
}

function renderQuranShortcodes(html) {
  let s = html;
  s = s.replace(/get_sorah\[(\d+)\s*,\s*(\d+)\]/gi, (_, n, lang) => renderSurah(n, lang));
  s = s.replace(/get_sorah\[(\d+)\]/gi, (_, n) => renderSurah(n, 1));
  s = s.replace(/get_all_sorah\[(\d+)\]/gi, (_, lang) => renderSurahList(lang));
  s = s.replace(/\[quran_reciters\]/gi, () => renderReciterHub());
  return s;
}

function renderReciterWidgets(html) {
  let s = String(html || '');
  const selectPattern = /(?:<form\b[^>]*>\s*)?<select\b[^>]*\bid\s*=\s*["']?reciter_ayates[^>]*>([\s\S]*?)<\/select>\s*(?:<\/form>)?/gi;
  if (!selectPattern.test(s)) return s;

  // The legacy scripts that used to wire these dropdowns were stripped with
  // the rest of the inline JavaScript. Remove their old players and labels;
  // the static widget below replaces them with one dependable player.
  s = s.replace(/<audio\b[^>]*\bid\s*=\s*["']?(?:player|audio-player|audio-player-s\d+)["']?[^>]*>[\s\S]*?<\/audio>/gi, '');
  s = s.replace(/<div\b[^>]*\bid\s*=\s*["']?current-reciter-name[^>]*>[\s\S]*?<\/div>/gi, '');
  s = s.replace(/<a\b[^>]*\bid\s*=\s*["']?download-link[^>]*>[\s\S]*?<\/a>/gi, '');

  let output = '';
  let lastIndex = 0;
  let index = 0;
  let match;
  const pattern = /(?:<form\b[^>]*>\s*)?<select\b[^>]*\bid\s*=\s*["']?reciter_ayates[^>]*>([\s\S]*?)<\/select>\s*(?:<\/form>)?/gi;
  while ((match = pattern.exec(s))) {
    const options = parseReciterOptions(match[1]);
    if (options.length < 2) continue;
    const selected = options.find(option => option.selected) || options[0];
    output += s.slice(lastIndex, match.index);
    output += renderReciterWidget(options, selected, index++);
    lastIndex = pattern.lastIndex;
  }
  output += s.slice(lastIndex);
  return output || s;
}

function parseReciterOptions(inner) {
  const options = [];
  const optionPattern = /<option\b([^>]*)>([\s\S]*?)<\/option>/gi;
  let match;
  while ((match = optionPattern.exec(inner))) {
    const attrs = match[1] || '';
    const valueMatch = attrs.match(/\bvalue\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const rawValue = valueMatch ? (valueMatch[1] ?? valueMatch[2] ?? valueMatch[3]) : '';
    const value = decodeHtmlEntities(rawValue).trim();
    const label = decodeHtmlEntities(stripHtml(match[2])).replace(/\s+/g, ' ').trim();
    if (!value || !label || !/^https?:\/\//i.test(value)) continue;
    options.push({ value, label, selected: /\bselected\b/i.test(attrs) });
  }
  return options;
}

function renderReciterWidget(options, selected, index) {
  const list = options.map(option => `<option value="${esc(option.value)}"${option === selected ? ' selected' : ''}>${esc(option.label)}</option>`).join('');
  return `<div class="reciter-player" data-reciter-player>
    <div class="reciter-player__head">
      <span class="reciter-player__icon" aria-hidden="true">🎧</span>
      <div class="reciter-player__intro">
        <span class="reciter-player__eyebrow">الاستماع والتلاوة</span>
        <h3 class="reciter-player__title">اختر القارئ واستمع</h3>
      </div>
      <span class="reciter-player__badge">${options.length} قارئاً</span>
    </div>
    <label class="reciter-player__field">
      <span>القارئ</span>
      <select class="reciter-player__select" id="reciter-widget-${index + 1}" data-reciter-select>${list}</select>
    </label>
    <audio class="reciter-player__audio" data-reciter-audio controls preload="none" src="${esc(selected.value)}"></audio>
    <div class="reciter-player__foot">
      <span class="reciter-player__now" data-reciter-name>الآن تستمع إلى: ${esc(selected.label)}</span>
      <a class="reciter-player__download" data-reciter-download href="${esc(selected.value)}" download target="_blank" rel="noopener">⬇️ تحميل السورة MP3</a>
    </div>
  </div>`;
}

function rewriteImages(html) {
  let s = String(html || '');
  // Replace whole URLs only. Prefix replacement used to turn *.jpg.webp into
  // /media/img/....webp.webp because the map contained only the *.jpg key.
  s = s.replace(/(?:https?:\/\/|\/)[\p{L}\p{N}\-._~:\/?#\[\]@!$&'()*+,;=%]+/gu, raw => imageTarget(raw) || raw);
  s = s.replace(/<img\b([^>]*)>/gi, (tag, attrs) => {
    const src = (attrs.match(/\bsrc="([^"]+)"/i) || [])[1];
    const info = src && imagePathLookup.get(src);
    const add = [];
    if (info?.width && info?.height && !/\bwidth\s*=/.test(attrs)) {
      add.push(` width="${info.width}" height="${info.height}"`);
    }
    if (!/\bloading\s*=/.test(attrs)) add.push(' loading="lazy"');
    if (!/\bdecoding\s*=/.test(attrs)) add.push(' decoding="async"');
    const clean = attrs.replace(/\s*\/\s*$/, '');
    return `<img${clean}${add.join('')}>`;
  });
  return s;
}

function imageTarget(raw) {
  const value = String(raw || '');
  const candidates = new Set([value, decodeHtmlEntities(value)]);
  for (const item of [...candidates]) {
    candidates.add(item.replace(/&/g, '&amp;'));
    candidates.add(decodeHtmlEntities(item));
    // WordPress occasionally stored a WebP copy with the original extension
    // still present: image.jpg.webp / image.png.webp. Map that to the same
    // optimized WebP as the original upload instead of leaving a double suffix.
    const stripped = item.replace(/\.(jpe?g|png|gif)\.webp$/i, '$1');
    if (stripped !== item) {
      candidates.add(stripped);
      candidates.add(stripped.replace(/&/g, '&amp;'));
    }
  }
  for (const key of candidates) {
    const info = imageLookup.get(key);
    if (info?.path) return info.path;
  }
  return null;
}

function decodeHtmlEntities(s) {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#039;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

// WordPress titles/excerpts sometimes contain HTML entities (and occasionally
// double-encoded ones like &amp;#8217;). Decode numeric + common named entities
// repeatedly so titles render as real characters before the single esc() pass.
function decodeEntitiesDeep(v) {
  const namedEntities = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
    laquo: '«', raquo: '»', hellip: '…', mdash: '—', ndash: '–',
    lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', copy: '©', reg: '®'
  };
  let s = String(v == null ? '' : v);
  for (let i = 0; i < 3 && /&(?:#x?[0-9a-f]+|[a-z][a-z0-9]+);/i.test(s); i++) {
    s = s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (m, code) => {
      if (code[0] === '#') {
        const cp = (code[1] === 'x' || code[1] === 'X') ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        if (Number.isFinite(cp)) { try { return String.fromCodePoint(cp); } catch {} }
        return m;
      }
      const named = namedEntities[code.toLowerCase()];
      return named !== undefined ? named : m;
    });
  }
  return s;
}
function normalizeText(v) {
  return decodeEntitiesDeep(v).replace(/\s+/g, ' ').trim();
}

// Archive.org temporary storage-node hosts (ia601201.us.archive.org,
// dn760001.eu.archive.org, .../<shard>/items/...) rotate and die. Rewrite them
// to the stable https://archive.org/download/<identifier>/<file> form.
function normalizeArchiveLinks(html) {
  let s = String(html || '');
  const deadRewrites = [
    [/https?:\/\/ia601201\.us\.archive\.org\/17\/items\/rabieaa243724372437247247247\/30\.pdf/gi,
      'https://archive.org/download/01_20191022_201910/30.pdf']
  ];
  for (const [re, to] of deadRewrites) s = s.replace(re, to);
  s = s.replace(
    /https?:\/\/(?:ia\d+|dn[\w-]+)(?:\.[a-z]{2,3})?\.archive\.org\/\d+\/items\/([^/"'?#\s]+)\/([^"'?#\s<>]+)/gi,
    (_m, id, file) => `https://archive.org/download/${id}/${file}`
  );
  return s;
}

function makeDesc(item) {
  let src = String(item.excerpt || item.content || '');
  src = src.replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/get_sorah\s*\[[^\]]*\]/gi, ' ')
    .replace(/get_all_sorah\s*\[[^\]]*\]/gi, ' ')
    .replace(/أسماء الله الحسنى Widget Loading[\s\S]*/i, ' ')
    .replace(/!function\s*\(d[\s\S]*/i, ' ')
    .replace(/@import\s+url[\s\S]*/i, ' ');
  src = stripHtml(src).replace(/https?:\/\/\S+/gi, ' ').replace(/\s+/g,' ').trim();
  const desc = src.slice(0, 160).trim();
  // Posts that only embedded a video have nothing but the provider URL left;
  // fall back to the title so the meta description stays meaningful.
  if (desc.length < 40) {
    return `${String(item.title || '').replace(/\s+/g, ' ').trim()} — استمع وشاهد على القرآن الكريم.`.slice(0, 160);
  }
  return desc;
}
function stripHtml(s) { return decodeEntitiesDeep(String(s||'').replace(/<[^>]+>/g,' ')); }
function esc(s) { return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
function fmtDate(d) { if(!d) return ''; const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : String(d).slice(0,10); }
function slugify(s) { return String(s||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,''); }

function writePage(pth, html) {
  // Final safety net for known-bad third-party media URLs across every page
  // (articles AND generated reciter hub track lists). Inlined to avoid TDZ.
  const mediaOverrides = [
    // TVQuran recitation 144 (عبد الرحمن العوسي) 086.mp3 actually serves the
    // wrong surah audio; use the verified mp3quran CDN file (reciter 225).
    ['https://download.tvquran.com/download/recitations/196/144/086.mp3', 'https://server6.mp3quran.net/aloosi/086.mp3'],
    ['//download.tvquran.com/download/recitations/196/144/086.mp3', 'https://server6.mp3quran.net/aloosi/086.mp3']
  ];
  let out = html;
  for (const [from, to] of mediaOverrides) out = out.split(from).join(to);
  const dir = path.join(dist, pth.replace(/^\/+|\/+$/g,''));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), out, 'utf8');
}
function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dest, e.name);
    if (e.isDirectory()) copyDir(s,d); else fs.copyFileSync(s,d);
  }
}
function readJson(name) { return JSON.parse(fs.readFileSync(path.join(dataDir, name), 'utf8')); }
function readTextOptional(name) {
  try { return fs.readFileSync(path.join(dataDir, name), 'utf8'); } catch { return ''; }
}
function customPagesFor(pathname) {
  const customPages = {
  '/about/': {
    title: 'من نحن',
    desc: 'تعرف على فريق موقع Quran Book ورؤيتنا ورسالتنا وقيمنا في تيسير الوصول إلى القرآن الكريم.',
    html: readTextOptional('quranbook/pages/about.html'),
  },
  '/contact/': {
    title: 'تواصل معنا',
    desc: 'بيانات التواصل مع فريق Quran Book: البريد الإلكتروني والهاتف والعنوان، مع أسئلة شائعة ونموذج مراسلة.',
    html: readTextOptional('quranbook/pages/contact.html'),
    faqLd: {
      '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: [
        { '@type': 'Question', name: 'ما رسالة موقع quranbook.org؟', acceptedAnswer: { '@type': 'Answer', text: 'يهدف موقع quranbook.org إلى تيسير الوصول إلى القرآن الكريم للمسلمين عبر صيغ تعليمية ومصادر متنوعة، بما يعزز التعلم والفهم.' } },
        { '@type': 'Question', name: 'كيف يجعل quranbook.org القرآن الكريم متاحًا؟', acceptedAnswer: { '@type': 'Answer', text: 'ننشر القرآن الكريم بصيغ رقمية ونسخ PDF، ونقدم مقالات تعليمية وأدوات للقراءة والاستماع تسهّل الوصول للمسلمين.' } },
        { '@type': 'Question', name: 'لماذا القرآن الكريم مهم للبشرية؟', acceptedAnswer: { '@type': 'Answer', text: 'يهدي القرآن الناس إلى عبادة الله وحده، ويدعوهم إلى الإيمان به وبكتابه، ويرشدهم إلى طريق النجاة والفوز بالجنة.' } },
      ],
    },
  },
};
  return customPages[pathname] || null;
}

function readJsonOptional(name) {
  const file = path.join(dataDir, name);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
}



