// Generate short listening articles: a Juz-Amna surah recited by a selected
// reciter, using TVQuran track data. Output:
//   data/quranbook/generated-reciter-surah-posts.json
// Usage: node scripts/generate-reciter-surah-posts.mjs [count]

import fs from 'node:fs';

const TARGET = Number(process.argv[2] || 46);
const tvq = JSON.parse(fs.readFileSync('data/quranbook/inventory/tvquran.json', 'utf8'));
const names = JSON.parse(fs.readFileSync('data/quran/index.json', 'utf8')).names;

const getSurah = (n) => {
  try { return JSON.parse(fs.readFileSync(`data/quran/surahs/${String(n).padStart(3, '0')}.json`, 'utf8')); } catch { return null; }
};

// reciter -> Map(surahName -> mp3)
const reciters = new Map();
for (const entry of Object.values(tvq)) {
  const reciter = String(entry.reciter || '').trim();
  if (!reciter || !(entry.tracks || []).length) continue;
  if (!reciters.has(reciter)) reciters.set(reciter, new Map());
  const map = reciters.get(reciter);
  for (const track of entry.tracks) {
    const title = String(track.title || '').trim();
    if (title && track.src && !map.has(title)) map.set(title, track.src);
  }
}

// Prefer less-famous reciters and Maghreb/Libya voices first.
const PREFERRED = [
  'أحمد خضر الطرابلسي', 'عمر القزابري', 'رشيد بلعالية', 'عبد الرحمن بنموسى',
  'أحمد سعود', 'ماجد الزامل', 'خالد الغامدي', 'مالك شيبة الحمد', 'سامي الدوسري',
  'عبد المجيد الأركاني', 'وليد الدليمي', 'ياسر الفيلكاوي', 'رعد الكردي',
  'بندر بليله', 'لافي العوني', 'الحسيني العزازي', 'رمضان شكور',
  'عبد الله البريمي', 'خالد الشريمي', 'أحمد النفيس', 'سعيد القاضي',
];

// Short, low-competition surahs (Juz Amma and short Makki surahs).
const SHORT = [112, 114, 113, 108, 103, 110, 111, 97, 95, 94, 93, 99, 100, 101, 102, 104, 105, 106, 107, 109, 98, 96, 92, 91, 90, 89, 88, 87, 86, 85, 84, 83, 82, 81, 80, 79, 78];

const slugify = (v) => String(v || '').trim().replace(/\s+/g, '-').replace(/[\\/:*?"<>|#%]+/g, '');
const usedSlugs = new Set();
const posts = [];
let id = 94000;

// Spread the target across Juz Amma: every short surah gets one article, and
// nine evenly spaced surahs get a second one, so no single surah dominates.
const extras = new Set([0, 4, 8, 12, 16, 20, 24, 28, 32]);
const reciterUse = new Map();
const plan = SHORT.map((num, i) => ({ num, count: extras.has(i) ? 2 : 1 }));

outer:
for (const { num, count } of plan) {
  const name = names[num - 1];
  const withTrack = [...reciters.keys()].filter((r) => reciters.get(r).has(name));
  const ordered = [
    ...PREFERRED.filter((r) => withTrack.includes(r)),
    ...withTrack.filter((r) => !PREFERRED.includes(r)),
  ].sort((a, b) => (reciterUse.get(a) || 0) - (reciterUse.get(b) || 0));
  for (const reciter of ordered.slice(0, count)) {
    const map = reciters.get(reciter);
    if (!map || !map.has(name)) continue;
    const slug = `/سورة-${slugify(name)}-بصوت-${slugify(reciter)}/`;
    if (usedSlugs.has(slug)) continue;
    usedSlugs.add(slug);
    reciterUse.set(reciter, (reciterUse.get(reciter) || 0) + 1);
    id += 1;

    const surah = getSurah(num);
    const ayahCount = surah?.numberOfAyahs || (surah?.ayahs ? surah.ayahs.length : '');
    const typeLabel = surah?.revelationType === 'Meccan' ? 'مكية' : surah?.revelationType === 'Medinan' ? 'مدنية' : '';
    const initial = reciter.trim().charAt(0);
    let src = map.get(name);
    // TVQuran recitation 144 (عبد الرحمن العوسي) ships a mislabeled 086.mp3
    // whose audio is actually Surah Al-Qalam; use the verified mp3quran CDN.
    if (reciter === 'عبد الرحمن العوسي' && num === 86) {
      src = 'https://server6.mp3quran.net/aloosi/086.mp3';
    }
    const title = `سورة ${name} بصوت الشيخ ${reciter}`;
    const date = new Date(Date.UTC(2026, 11, 1 + (posts.length % 23), 8 + (posts.length % 10), (posts.length * 7) % 60)).toISOString().replace('.000Z', '');
    const content = `<p class="reciter-line"><span class="reciter-avatar" aria-hidden="true">${initial}</span>استمع إلى <strong>سورة ${name}</strong> كاملة بصوت الشيخ <strong>${reciter}</strong>، من أرشيف التلاوات الصوتية لموقع قرآن تي في.</p>
<div class="reciter-audio"><audio controls preload="none" src="${src}"></audio></div>
<h2>نبذة عن سورة ${name}</h2>
<p>سورة ${name} ${typeLabel}${ayahCount ? `، وعدد آياتها ${ayahCount} آية` : ''}. يمكنك متابعة القراءة بالخط العثماني والاستماع بقراء آخرين من <a href="/quran-karim/">صفحات المصحف الشريف</a>.</p>
<p>ولمزيد من التلاوات والموضوعات، تصفّح <a href="/blog/">مدونة Quran Book</a>.</p>`;

    posts.push({
      id,
      slug,
      status: 'publish',
      type: 'post',
      date,
      modified: date,
      title: { rendered: title },
      excerpt: { rendered: `<p>استمع إلى سورة ${name} كاملة بصوت الشيخ ${reciter}${ayahCount ? ` — ${ayahCount} آية` : ''}، مع نبذة عن السورة وروابط للقراءة.</p>` },
      content: { rendered: content },
      categories: [1041],
      tags: [],
    });
    if (posts.length >= TARGET) break outer;
  }
}

fs.writeFileSync('data/quranbook/generated-reciter-surah-posts.json', JSON.stringify(posts, null, 1), 'utf8');
console.log('generated', posts.length, 'posts');
const byReciter = {};
for (const p of posts) {
  const r = (p.title.rendered.match(/بصوت الشيخ (.+)$/) || [])[1] || '?';
  byReciter[r] = (byReciter[r] || 0) + 1;
}
console.log(byReciter);