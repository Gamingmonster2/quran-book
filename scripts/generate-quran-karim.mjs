// Generate Quran Karim page: a grid of surah cards with full data from JSON files.
// Output: dist/quran-karim/ pages (5 pages: 1 main + 4 pagination)
// Uses template.html placeholders: {{TITLE}}, {{DESCRIPTION}}, {{CANONICAL}}, {{JSON_LD}}, {{CONTENT}}

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, 'data');
const SURAH_DIR = path.join(DATA_DIR, 'quran', 'surahs');
const DIST = path.join(ROOT, 'dist');
const TEMPLATE = fs.readFileSync(path.join(ROOT, 'src', 'template.html'), 'utf8');

// 1. Load all surah data
const surahFiles = fs.readdirSync(SURAH_DIR).filter(f => f.endsWith('.json')).sort();
const surahs = [];
for (const f of surahFiles) {
  const d = JSON.parse(fs.readFileSync(path.join(SURAH_DIR, f), 'utf8'));
  surahs.push({
    number: d.number,
    nameAr: d.arabicName || d.name || '',
    nameEn: d.englishName || '',
    englishTranslation: d.englishNameTranslation || '',
    revelationType: d.revelationType || '', // Meccan or Medinan
    numberOfAyahs: d.numberOfAyahs || (d.ayahs ? d.ayahs.length : 0),
    ayahs: d.ayahs || [],
    // derive display helpers
    surahKey: `surah-${d.number}`,
    displayTitle: `${d.arabicName || d.name || 'سورة ${d.number}'}`,
  });
}

// 2. Sort by surah number
surahs.sort((a, b) => a.number - b.number);

// 3. Paginate (24 per page like blog)
const perPage = 24;
const totalPages = Math.max(1, Math.ceil(surahs.length / perPage));

// Helper: render a single surah card
function cardHTML(s) {
  const typeLabel = s.revelationType === 'Meccan' ? 'مكية' : s.revelationType === 'Medinan' ? 'مدنية' : '';
  const ayahNote = s.numberOfAyahs ? `، ${s.numberOfAyahs} آية` : '';
  return `<article class="card" data-surah="${s.number}">
    <div class="card__eyebrow">${s.number}</div>
    <h2>${s.displayTitle}</h2>
    <div class="card__meta">
      <span>${typeLabel}</span>
      <span>${ayahNote}</span>
    </div>
    <p class="card__preview">بوصلة التلاوة...</p>
    <a href="/quran-karim/?surah=${s.number}" class="card__more">فتح السورة</a>
  </article>`;
}

// 4. Generate each page
for (let p = 0; p < totalPages; p++) {
  const pageSurahs = surahs.slice(p * perPage, (p + 1) * perPage);
    const pageNum = p + 1;
    const pth = p === 0 ? '/quran-karim/' : `/quran-karim/page/${p}/`;
    const canonical = 'https://quranbook-org.pages.dev' + pth;

    // Build cards for this page
    const cardsHTML = pageSurahs.map(cardHTML).join('\n');

    // Navigation links
    const prevPage = p > 0 ? p : null;
    const nextPage = p < totalPages - 1 ? p + 2 : null;

    // Top bar: sort/filter (similar to blog style)
    const sortOpts = ['الأحدث', 'الأقدم', 'الاسم أ→ي', 'الاسم ي→أ'];
    const sortSelect = `<div class="topbar__field"><label class="topbar__label">الترتيب</label><select data-quran-sort class="topbar__select">${sortOpts.map(o => `<option value="${o}">${o}</option>`).join('')}</select></div>`;
    const filterInput = `<div class="topbar__field"><label class="topbar__label">البحث</label><input type="search" placeholder="ابحث عن سورة..." data-quran-filter class="topbar__input"></div>`;
    const topbarHTML = `<div class="topbar">${sortSelect}${filterInput}</div>`;

    // Page title & description
    const pageTitle = p === 0 ? 'سور القرآن الكريم' : `سور القرآن الكريم - الصفحة ${pageNum}`;
    const description = p === 0 ? 'قائمة شاملة لجميع سور القرآن الكريم مع التفاصيل والمعلومات' : `صفحة ${pageNum} من ${totalPages}`;

    // JSON-LD schema
    const jsonLd = `{
  "@context": "https://schema.org",
  "@type": ${p === 0 ? "'Website'" : "'Article'"},
  "name": ${p === 0 ? "'سور القرآن الكريم'" : `'سور القرآن الكريم صفحة ${pageNum}'`},
  "description": "${description.replace(/"/g, '\\"')}",
  "url": "${canonical}",
  "publisher": {
    "@type": "Organization",
    "name": "Quran Book",
    "url": "https://quranbook-org.pages.dev"
  }
}`;

    // Main content: hero + grid + topbar + pagination
    const content = `
      <section class="hero--page">
        <h1>${pageTitle}</h1>
        <p>${description}</p>
      </section>
      <section class="grid">${cardsHTML || '<div class="empty">لا توجد سور.</div>'}</section>
      ${topbarHTML}
      <nav class="pagination" aria-label="التنقل بين الصفحات">
        ${prevPage ? `<a href="/quran-karim/page/${prevPage - 1}/" class="pagination__nav" title="الصفقة السابقة">← سابق</a>` : ''}
        ${nextPage ? `<a href="/quran-karim/page/${nextPage - 1}/" class="pagination__nav" title="الصفحة التالية">التالي →</a>` : ''}
        <span class="pagination__info">الصفحة ${pageNum} من ${totalPages}</span>
      </nav>
    `;

    // Replace template placeholders
    let html = TEMPLATE
      .replace('{{TITLE}}', pageTitle)
      .replace('{{DESCRIPTION}}', description)
      .replace('{{CANONICAL}}', canonical)
      .replace('{{JSON_LD}}', jsonLd)
      .replace('{{CONTENT}}', content);

    // Write page
    const outDir = path.join(DIST, p === 0 ? 'quran-karim' : `quran-karim/page/${p}`);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'index.html'), html);
    console.log(`Generated: ${pth} (${pageSurahs.length} surahs)`);
}

// Summary
console.log(`\nDone. Generated ${totalPages} page(s) with total ${surahs.length} surah cards.`);
const byType = {};
for (const s of surahs) {
  const t = s.revelationType || 'غير معروف';
  byType[t] = (byType[t] || 0) + 1;
}
console.log('By revelation type:', byType);
console.log('Surah 1 (Al-Fatihah):', surahs.find(s => s.number === 1)?.displayTitle);
console.log('Surah 2 (Al-Baqarah):', surahs.find(s => s.number === 2)?.displayTitle, '->', surahs.find(s => s.number === 2)?.numberOfAyahs, 'ayas');
console.log('Surah 114 (An-Nas):', surahs.find(s => s.number === 114)?.displayTitle);