// Pull Quran data directly from the upstream repositories used by hajj.ly
// (no requests to hajj.ly itself). Sources:
//   - api.alquran.cloud v1 (Uthmani text, tafsir, translations, page/juz/hizb metadata)
//   - github.com/cpfair/quran-tajweed (CC BY 4.0 Tajweed annotations + 2017 Tanzil Uthmani text)
//   - everyayah.com (per-ayah recitation CDN, URL pattern verified)
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'data', 'upstream-quran');
const dirs = ['surahs', 'pages', 'tajweed', 'uthmani'];
for (const d of dirs) fs.mkdirSync(path.join(outDir, d), { recursive: true });

const API = 'https://api.alquran.cloud/v1';
const TRANSLATIONS = [
  { id: 'ar.muyassar', code: 'ar', name: 'التفسير الميسر', native: 'العربية', translator: 'مجمع الملك فهد لطباعة المصحف الشريف' },
  { id: 'en.sahih', code: 'en', name: 'Saheeh International', native: 'English', translator: 'Saheeh International' },
  { id: 'bn.bengali', code: 'bn', name: 'Muhiuddin Khan', native: 'বাংলা', translator: 'Muhiuddin Khan' },
  { id: 'hi.hindi', code: 'hi', name: 'Muhammad Farooq Khan', native: 'हिन्दी', translator: 'Muhammad Farooq Khan' },
  { id: 'it.piccardo', code: 'it', name: 'Hamza Roberto Piccardo', native: 'Italiano', translator: 'Hamza Roberto Piccardo' },
  { id: 'de.aburida', code: 'de', name: 'Abu Rida Muhammad ibn Ahmad', native: 'Deutsch', translator: 'Abu Rida Muhammad ibn Ahmad' },
  { id: 'zh.jian', code: 'zh', name: 'Muhammad Makin', native: '简体中文', translator: 'Muhammad Makin (马坚)' },
  { id: 'ur.jalandhry', code: 'ur', name: 'Fateh Muhammad Jalandhry', native: 'اردو', translator: 'Fateh Muhammad Jalandhry' },
  { id: 'tr.diyanet', code: 'tr', name: 'Diyanet İşleri', native: 'Türkçe', translator: 'Diyanet İşleri Başkanlığı' },
  { id: 'fr.hamidullah', code: 'fr', name: 'Muhammad Hamidullah', native: 'Français', translator: 'Muhammad Hamidullah' },
  { id: 'es.cortes', code: 'es', name: 'Julio Cortés', native: 'Español', translator: 'Julio Cortés' }
];
const EDITIONS = ['quran-uthmani', ...TRANSLATIONS.map(t => t.id)];
const RECITERS = [
  { id: 'alafasy', name: 'مشاري راشد العفاسي', style: 'مرتل ومتقن', cdnPrefix: 'https://everyayah.com/data/Alafasy_128kbps/' },
  { id: 'husary', name: 'محمود خليل الحصري', style: 'شيخ عموم المقارئ المصرية (معلم)', cdnPrefix: 'https://everyayah.com/data/Husary_128kbps/' },
  { id: 'abdulbasit', name: 'عبد الباسط عبد الصمد', style: 'مرتل بالرواية المعتمدة', cdnPrefix: 'https://everyayah.com/data/Abdul_Basit_Murattal_192kbps/' },
  { id: 'ghamadi', name: 'سعد الغامدي', style: 'تلاوة ندية خاشعة', cdnPrefix: 'https://everyayah.com/data/Ghamadi_40kbps/' },
  { id: 'sudais', name: 'عبد الرحمن السديس', style: 'إمام الحرم المكي', cdnPrefix: 'https://everyayah.com/data/Abdurrahmaan_As-Sudais_192kbps/' },
  { id: 'shuraym', name: 'سعود الشريم', style: 'إمام الحرم المكي', cdnPrefix: 'https://everyayah.com/data/Saood_ash-Shuraym_128kbps/' },
  { id: 'hudhaify', name: 'علي الحذيفي', style: 'إمام المسجد النبوي (معلم)', cdnPrefix: 'https://everyayah.com/data/Hudhaify_128kbps/' },
  { id: 'maher', name: 'ماهر المعيقلي', style: 'إمام الحرم المكي', cdnPrefix: 'https://everyayah.com/data/MaherAlMuaiqly128kbps/' },
  { id: 'minshawi', name: 'محمد صديق المنشاوي', style: 'مرتل واضح', cdnPrefix: 'https://everyayah.com/data/Minshawy_Murattal_128kbps/' },
  { id: 'minshawi_mujawwad', name: 'محمد صديق المنشاوي (مجوّد)', style: 'مجوّد مرنّم', cdnPrefix: 'https://everyayah.com/data/Minshawy_Mujawwad_192kbps/' },
  { id: 'jibreel', name: 'محمد جبريل', style: 'مقرئ مصري متمكن', cdnPrefix: 'https://everyayah.com/data/Muhammad_Jibreel_128kbps/' },
  { id: 'shaatree', name: 'أبو بكر الشاطري', style: 'إمام قارئ دار الإفتاء اليمنية', cdnPrefix: 'https://everyayah.com/data/Abu_Bakr_Ash-Shaatree_128kbps/' },
  { id: 'ajamy', name: 'أحمد بن علي العجمي', style: 'ترتيل خفيّ', cdnPrefix: 'https://everyayah.com/data/ahmed_ibn_ali_al_ajamy_128kbps/' },
  { id: 'budair', name: 'صلاح البدير', style: 'إمام الحرم النبوي', cdnPrefix: 'https://everyayah.com/data/Salah_Al_Budair_128kbps/' },
  { id: 'abdulbasit_mujawwad', name: 'عبد الباسط عبد الصمد (مجوّد)', style: 'مجوّد مرنّم', cdnPrefix: 'https://everyayah.com/data/Abdul_Basit_Mujawwad_128kbps/' },
  { id: 'husary_mujawwad', name: 'محمود خليل الحصري (مجوّد)', style: 'مجوّد بصوت معبّر', cdnPrefix: 'https://everyayah.com/data/Husary_128kbps_Mujawwad/' },
  { id: 'ayoub', name: 'محمد أيوب', style: 'مقرئ تلاوة قديمة', cdnPrefix: 'https://everyayah.com/data/Muhammad_Ayyoub_64kbps/' },
  { id: 'ali_jaber', name: 'علي جابر', style: 'إمام مسجد الملك فهد', cdnPrefix: 'https://everyayah.com/data/Ali_Jaber_64kbps/' },
  { id: 'qatami', name: 'ناصر القحطاني', style: 'ترتيل هادئ', cdnPrefix: 'https://everyayah.com/data/Nasser_Alqatami_128kbps/' },
  { id: 'dussary', name: 'ياسر الدوسري', style: 'إمام الحرم المكي', cdnPrefix: 'https://everyayah.com/data/Yasser_Ad-Dussary_128kbps/' }
];
// Tajweed rules: upstream cpfair/quran-tajweed rule names mapped to Quran Book's palette
const TAJWEED_RULES = [
  { id: 'madd_6', group: 'madd', label: 'المد اللازم (6 حركات)', color: '#c0392b', darkColor: '#f87171', desc: 'مد لازم كلمي أو حرفي بمقدار 6 حركات.' },
  { id: 'madd_muttasil', group: 'madd', label: 'المد المتصل (4–5 حركات)', color: '#d35400', darkColor: '#fb923c', desc: 'حرف مد تله همزة في الكلمة نفسها.' },
  { id: 'madd_munfasil', group: 'madd', label: 'المد المنفصل (4–5 حركات)', color: '#e67e22', darkColor: '#fdba74', desc: 'حرف مد تله همزة في الكلمة التالية.' },
  { id: 'madd_2', group: 'madd', label: 'المد الطبيعي (حركتان)', color: '#b9770e', darkColor: '#fbbf24', desc: 'حرف مد خالٍ من الهمز والتشديد.' },
  { id: 'madd_246', group: 'madd', label: 'المد العارض للسكون (2–4–6)', color: '#ca6f1e', darkColor: '#f59e0b', desc: 'مد عارض عند الوقف على السكون.' },
  { id: 'ghunnah', group: 'ghunnah', label: 'الغنة المشددة (حركتان)', color: '#a16207', darkColor: '#facc15', desc: 'صوت رخيم من الخيشوم مع النون أو الميم المشددة.' },
  { id: 'idghaam_ghunnah', group: 'idgham', label: 'الإدغام بغنة (يرملون)', color: '#1e7a5f', darkColor: '#34d399', desc: 'إدخال النون الساكنة أو التنوين في يرملون بغنة.' },
  { id: 'idghaam_no_ghunnah', group: 'idgham', label: 'الإدغام بلا غنة (لر)', color: '#247a72', darkColor: '#2dd4bf', desc: 'إدخال النون الساكنة أو التنوين في لام أو راء بلا غنة.' },
  { id: 'idghaam_mutajaanisain', group: 'idgham', label: 'الإدغام المتجانسين', color: '#2a7f6f', darkColor: '#5eead4', desc: 'إدغام حرفين من مخرج واحد.' },
  { id: 'idghaam_mutaqaribain', group: 'idgham', label: 'الإدغام المتقاربين', color: '#2f7f60', darkColor: '#6ee7b7', desc: 'إدغام حرفين متقاربي المخرج.' },
  { id: 'idghaam_shafawi', group: 'idgham', label: 'الإدغام الشفوي', color: '#357a5b', darkColor: '#86efac', desc: 'إدغام الميم الساكنة في ميم مثالية.' },
  { id: 'ikhfa', group: 'ikhfa', label: 'الإخفاء الحقيقي', color: '#1d4ed8', darkColor: '#60a5fa', desc: 'إخفاء النون الساكنة أو التنوين قبل 15 حرفاً بغنة.' },
  { id: 'ikhfa_shafawi', group: 'ikhfa', label: 'الإخفاء الشفوي', color: '#2563eb', darkColor: '#93c5fd', desc: 'إخفاء الميم الساكنة قبل الباء.' },
  { id: 'iqlab', group: 'iqlab', label: 'الإقلاب', color: '#7c3aed', darkColor: '#c084fc', desc: 'قلب النون الساكنة أو التنوين ميماً مخفاة قبل الباء.' },
  { id: 'qalqalah', group: 'qalqalah', label: 'القلقلة (قطب جد)', color: '#0369a1', darkColor: '#38bdf8', desc: 'اهتزاز حروف ق ط ب ج د عند السكون.' },
  { id: 'hamzat_wasl', group: 'silent', label: 'همزة الوصل (لا تلفظ)', color: '#6b7280', darkColor: '#9ca3af', desc: 'همزة تُحذف لفظاً في الوصل.' },
  { id: 'lam_shamsiyyah', group: 'silent', label: 'اللام الشمسية (لا تلفظ)', color: '#6b7280', darkColor: '#9ca3af', desc: 'لام مدغمة في الحرف الشمسي بعدها.' },
  { id: 'silent', group: 'silent', label: 'ما لا يلفظ', color: '#6b7280', darkColor: '#9ca3af', desc: 'حرف مرسوم ولا يُنطق.' }
];
const RULE_INDEX = Object.fromEntries(TAJWEED_RULES.map((r, i) => [r.id, i]));

let lastRequest = 0;
async function throttle() {
  const wait = Math.max(0, lastRequest + 220 - Date.now());
  lastRequest = Date.now() + wait;
  if (wait) await new Promise(res => setTimeout(res, wait));
}
async function getJson(url, retries = 8) {
  let lastErr;
  for (let k = 0; k < retries; k++) {
    await throttle();
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (r.status === 429) {
        const ra = Number(r.headers.get('retry-after') || 0);
        const backoff = Math.max(1500 * (k + 1), ra * 1000, 1500);
        console.log(`  429 throttled (${url.slice(-45)}) waiting ${backoff}ms`);
        await new Promise(res => setTimeout(res, backoff));
        continue;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) { lastErr = e; await new Promise(res => setTimeout(res, 600 * (k + 1))); }
  }
  throw lastErr;
}
async function getText(url, retries = 6) {
  let lastErr;
  for (let k = 0; k < retries; k++) {
    await throttle();
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) { lastErr = e; await new Promise(res => setTimeout(res, 600 * (k + 1))); }
  }
  throw lastErr;
}
async function pool(items, limit, fn) {
  let i = 0, done = 0;
  const workers = Array.from({ length: limit }, async () => {
    while (i < items.length) {
      const item = items[i++];
      await fn(item);
      done++;
      if (done % 25 === 0 || done === items.length) console.log(`  ${done}/${items.length}`);
    }
  });
  await Promise.all(workers);
}

console.log('1/4 Pulling surah metadata...');
const metaJson = await getJson(`${API}/surah`);
const surahMeta = metaJson.data;
fs.writeFileSync(path.join(outDir, 'surahs.json'), JSON.stringify(surahMeta), 'utf8');

console.log('2/4 Pulling 114 surahs with Uthmani + tafsir + 10 translations...');
await pool(surahMeta, 3, async (m) => {
  const file = path.join(outDir, 'surahs', `${m.number}.json`);
  if (fs.existsSync(file)) return;
  const j = await getJson(`${API}/surah/${m.number}/editions/${EDITIONS.join(',')}`);
  const eds = j.data;
  if (!Array.isArray(eds) || eds.length !== EDITIONS.length) throw new Error(`bad editions for ${m.number}`);
  const base = eds[0].ayahs;
  const rows = base.map((a, idx) => [
    a.number, a.text, a.page, a.juz, a.hizbQuarter, a.sajda ? 1 : 0,
    ...eds.slice(1).map(e => e.ayahs[idx]?.text || '')
  ]);
  fs.writeFileSync(file, JSON.stringify({ n: m.number, ayahs: rows }), 'utf8');
});

console.log('3/4 Pulling 604 Mushaf pages (quran-uthmani)...');
await pool(Array.from({ length: 604 }, (_, i) => i + 1), 3, async (p) => {
  const file = path.join(outDir, 'pages', `${p}.json`);
  if (fs.existsSync(file)) return;
  const j = await getJson(`${API}/page/${p}/quran-uthmani`);
  const rows = (j.data?.ayahs || []).map(a => [a.number, a.text, a.surah.number, a.numberInSurah, a.juz, a.hizbQuarter, a.sajda ? 1 : 0]);
  fs.writeFileSync(file, JSON.stringify({ p, ayahs: rows }), 'utf8');
});

console.log('4/4 Pulling cpfair/quran-tajweed annotations + 2017 Tanzil Uthmani text...');
const tajJson = await getJson('https://raw.githubusercontent.com/cpfair/quran-tajweed/master/output/tajweed.hafs.uthmani-pause-sajdah.json');
const tanzilText = await getText('https://github.com/cpfair/quran-tajweed/files/7281388/quran-uthmani.txt');
const lines = tanzilText.split(/\r?\n/).filter(Boolean);
const uthmaniBySurah = {};
for (const line of lines) {
  const [s, a, text] = line.split('|');
  if (!s || !a || text === undefined) continue;
  (uthmaniBySurah[s] ||= {})[a] = text;
}
const annBySurah = {};
for (const rec of tajJson) {
  (annBySurah[rec.surah] ||= {})[rec.ayah] = rec.annotations || [];
}
for (const m of surahMeta) {
  const n = m.number;
  const uth = [];
  const taj = [];
  for (let a = 1; a <= m.numberOfAyahs; a++) {
    const text = uthmaniBySurah[n]?.[a] || '';
    uth.push(text);
    const anns = annBySurah[n]?.[a] || [];
    // keep annotations with known rule ids, sorted by start, drop overlapping ranges
    const clean = [];
    let lastEnd = 0;
    for (const an of anns.slice().sort((x, y) => x.start - y.start || y.end - x.end)) {
      const ri = RULE_INDEX[an.rule];
      if (ri === undefined || an.start >= an.end || an.start < lastEnd || an.end > text.length) continue;
      clean.push([an.start, an.end, ri]);
      lastEnd = an.end;
    }
    taj.push(clean);
  }
  fs.writeFileSync(path.join(outDir, 'uthmani', `${n}.json`), JSON.stringify({ n, ayahs: uth }), 'utf8');
  fs.writeFileSync(path.join(outDir, 'tajweed', `${n}.json`), JSON.stringify({ n, ayahs: taj }), 'utf8');
}

// Verify reciter CDN pattern against all 4 folders
console.log('Verifying everyayah.com reciter folders...');
for (const r of RECITERS) {
  try {
    const res = await fetch(`${r.cdnPrefix}001001.mp3`, { method: 'HEAD', signal: AbortSignal.timeout(15000) });
    r.verified = res.ok;
  } catch { r.verified = false; }
  console.log(`  ${r.id}: ${r.verified ? 'OK' : 'FAILED'}`);
}

for (const m of surahMeta) {
  const s = JSON.parse(fs.readFileSync(path.join(outDir, 'surahs', `${m.number}.json`), 'utf8'));
  m.startPage = s.ayahs[0][2];
  m.startJuz = s.ayahs[0][3];
}

const sources = {
  pulledAt: new Date().toISOString(),
  pulledDirectlyFrom: [
    'https://api.alquran.cloud/v1',
    'https://raw.githubusercontent.com/cpfair/quran-tajweed/master/output/tajweed.hafs.uthmani-pause-sajdah.json',
    'https://github.com/cpfair/quran-tajweed/files/7281388/quran-uthmani.txt',
    'https://everyayah.com/data/'
  ],
  notPulledFrom: 'https://hajj.ly/',
  licenses: [
    { source: 'Tanzil.net (Uthmani text, 2017 copy via cpfair)', license: 'Tanzil.net terms of use / CC BY 3.0 (as stated by upstream)', url: 'https://tanzil.net/download/' },
    { source: 'cpfair/quran-tajweed annotations (CC BY 4.0)', license: 'CC BY 4.0', url: 'https://github.com/cpfair/quran-tajweed' },
    { source: 'AlQuran Cloud API', license: 'Open Quran data API', url: 'https://api.alquran.cloud/' },
    { source: 'EveryAyah.com recitation CDN', license: 'Recitation source of reciters', url: 'https://everyayah.com/' }
  ],
  rowFields: ['globalAyah', 'uthmani', 'page', 'juz', 'hizbQuarter', 'sajda', ...TRANSLATIONS.map(t => t.id)],
  pageRowFields: ['globalAyah', 'uthmani', 'surah', 'numberInSurah', 'juz', 'hizbQuarter', 'sajda'],
  surahs: surahMeta,
  translations: TRANSLATIONS,
  reciters: RECITERS,
  tajweedRules: TAJWEED_RULES
};
fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(sources, null, 2), 'utf8');
console.log('DONE. Output:', outDir);
