# CHANGELOG.md - Version History

All notable changes to this project will be documented in this file.

Format follows Conventional Commits where applicable. See each entry for
what changed, why, and the associated deployment.

---

## [1.0.9] - December 31, 2026

تحسينات قراءة التفسير/الترجمة وإضافة قائمة تفاسير قابلة للتنزيل محليًا، بناءً على
ملاحظات المستخدم داخل المصحف. Build يبقى **2146 URLs**.

### Changed
- **حجم الترجمة والتفسير يتبع تكبير خط المصحف**: كانت نصوص الترجمة تحت الآيات
  والتفسير والترجمة في البطاقة بأحجام ثابتة صغيرة؛ صارت الآن بوحدات `em`/`calc`
  مرتبطة بـ `--m-font` (ملاحظات الآيات `.56em`، نص البطاقة `.57`×حجم المصحف،
  آية البطاقة `.82`×)، فتكبر وتصغر مع أزرار أ−/أ+.
- **قائمة تفاسير داخل تبويب التفسير في بطاقة الآية** (`data-m-tafsir-edition`):
  - التفسير الميسر (مدمج في بيانات السور، افتراضي).
  - الجلالين، تنوير المقباس (ابن عباس)، البغوي، الوسيط للطنطاوي، القرطبي.
  - التفاسير الإضافية تُنزَّل عند طلب المستخدم من `api.alquran.cloud` (المصدر
    المعتمد نفسه لبيانات المصحف؛ CORS مفتوح) وتُحفظ في **IndexedDB**
    (`qb-mushaf-db` / مخزن `tafsir`) فتعمل دون اتصال، مع زر حذف من الجهاز.
  - اختيار التفسير يؤثر على نص البطاقة **والملاحظات المضمنة تحت الآيات** معًا،
    ويُحفظ في `qb-mushaf-prefs.tafsirEdition`؛ عند فقدان النسخة المحلية يرجع
    تلقائيًا إلى الميسر.
- **Service worker** إلى `qb-static-v8`.

### Verified (متصفح فعلي على build محلي)
- ملاحظة الترجمة/التفسير: 15.68px عند خط 28 ← 20.16px عند 36 (نسبة 1.29 = 36/28).
- تنزيل الجلالين: حُفظ 114 سورة في IndexedDB، تغيّر نص البطاقة والملاحظات
  المضمنة، استمر الاختيار بعد إعادة التحميل، وزر الحذف أعاد الميسر — صفر أخطاء.

---

## [1.0.8] - December 31, 2026

حماية زيارات البحث الحالية وتوظيف المصحف الجديد في الصفحات الرابحة، بناءً على
أرقام Search Console لأخر 28 يومًا (749 نقرة / 30.1 ألف ظهور). Build now reports
**Built 2146 URLs, posts=1000, pages=11**.

### Fixed (traffic preservation before DNS cutover)
- **أعلى صفحة نقرات كانت ستضيع**: الرابط المتداخل
  `/category/القرآن-الكريم-مكتوب/سوره-البقرة-بخط-كبير-جدا/` (79 نقرة، ويقود
  مجموعة كلمات «سورة البقرة بخط كبير») كان محوّلًا `301 → /blog/` في البناء
  الثابت. أُعيد بناؤه **صفحة 200 على نفس الرابط** (`generateBaqaraLargeFontHub()`):
  H1 ومقدمة، زرّا «اقرأ البقرة في المصحف التفاعلي» (`/mushaf/?surah=2&font=44`)
  و«تحميل PDF»، بطاقات المزايا، 5 مقالات بقسم البقرة، وروابط سريعة +
  CollectionPage/Breadcrumb JSON-LD. حُذف تحويله من `redirects.json`
  (1080→1079) وحُدّث `url-contract.json` من `redirect` إلى `keep`.
- **روابط أرشيف ميتة**: روابط خوادم archive.org المؤقتة
  (`ia601201.us.archive.org/...`, `dn760001.eu.archive.org/...`,
  `ia800509.us.archive.org/...` بصيغة `/<shard>/items/...`) تُعاد كتابتها الآن
  تلقائيًا (`normalizeArchiveLinks()` في `cleanContent`) إلى الصيغة المستقرة
  `https://archive.org/download/<id>/<file>` (تدعم نطاقات المناطق `.us/.eu/.ca`).
  - رابط **جزء عم** الميت `rabieaa2437.../30.pdf` استُبدل بالملف الكويتي المحدّث
    من الموقع الأصلي: `archive.org/download/01_20191022_201910/30.pdf`
    (نفس الرابط الذي حدّثه المستخدم على quranbook.org قبل يومين)، وأُضيف زر
    تحميل سريع بمرآة `cdn.quran.ws` (KFGQPC) داخل بطاقة CTA جزء عم.
- **39 عنوانًا** في 2144 صفحة كانت تعرض كيانات HTML مزدوجة الترميز
  (`&amp;#39;`, `&amp;amp;#8211;`): أُضيفت `decodeEntitiesDeep()`/`normalizeText()`
  وطُبّقت على العناوين (المقالات والتصنيفات والوسوم والبطاقات وRSS ووصف meta)،
  مع إصلاح ازدواجية الهروب في `<title>` (كان يُهرب مرتين عبر `render()`).
- **إصلاح خطأ صوتي في مقالة**: ملف TVQuran `recitations/196/144/086.mp3` الخاص
  بسورة الطارق بصوت عبد الرحمن العوسي كان يحتوي تلاوة سورة القلم فعليًا (تأكيد
  المستخدم بالاستماع + تطابق حجم الملف مع 068). استُبدل بـ
  `https://server6.mp3quran.net/aloosi/086.mp3` من CDN mp3quran الرسمي
  (معرّف القارئ 225، حفص، 114 سورة) في `generated-reciter-surah-posts.json`
  (المقال 94036) مع تثبيت نفس الاستبدال في `generate-reciter-surah-posts.mjs`.
  فحص آلي لروابط المقالات الـ46: أرقام ملفات السور مطابقة للعناوين جميعها؛
  4 ملفات قصيرة مرتفعة الحجم نسبيًا بسبب اختلاف جودة/سرعة التلاوة وتحتاج
  مراجعة سمعية فقط.

### Added (leverage the new Mushaf)
- **روابط عميقة للمصحف**: يقبل `/mushaf/` الآن
  `?surah=2` (أو `?page=293`, `?g=2141`, `?juz=30`) مع تمرير وتحديد الآية الأولى،
  و`?font=18..52` (أو `large/xl`), و`?tafsir=1`, و`?translation=1`؛ ويحدّث
  `history.replaceState` رابط الصفحة أثناء التقليب (`syncPageUrl()`).
- **بطاقات CTA في الصفحات الرابحة** (`buildReaderCta()`): صفحات تنزيل المصحف
  بخط كبير (`?font=42`)، جزء عم (`?juz=30&font=40`)، المصحف الكامل، التفسير
  الميسر (`?tafsir=1`)، وخمس مقالات للبقرة (`?surah=2` بأحجام خط كبيرة) —
  بنمط `.reader-cta` متجاوب.

### Verified
- البناء 2146 رابطًا؛ صفحة الوصلة 200 وفي sitemap؛ التحويل القديم مختفٍ من
  `_redirects` و`redirect-map.js`؛ كل أهداف المقالات الخمسة موجودة.
- صفر عناوين متبقية بكيانات مزدوجة؛ صفحة جزء عم بلا أي رابط خادم archive مؤقت
  وتحوي الرابط الكويتي الجديد وCTA جزء عم.
- اختبار متصفح: `?surah=18&font=44` → صفحة 293 وتحديد الآية 2141 وحجم 44px؛
  `?juz=30` → صفحة 582 (النبأ/جزء 30)؛ صفحة الوصلة وCTA المقال يعملان؛
  صفر أخطاء console.

---

## [1.0.7] - December 31, 2026

تجربة الاستماع والقارئ ونقاط بداية السور في المصحف المستقل، بناءً على ملاحظات
المستخدم بعد تجربة 1.0.6 الحية. Build ما زال **2145 URLs**.

### Changed
- **القارئ لم يعد مخفيًا**:
  - أُضيف اختيار القارئ (20 قارئًا) إلى لوحة الإعدادات نفسها (صف مبرز في أعلى اللوحة)،
    متزامن مع اختيار المشغّل.
  - اسم القارئ في شريط المشغّل صار زرًا واضحًا **«تغيير القارئ ▾»** يفتح خيارات الحفظ
    ويركّز على قائمة القراء.
  - زر **«خيارات الحفظ»** كُبّر (ارتفاع 40px، خط أعرض، أيقونة ↻، حدود واضحة) بعد أن كان
    صغيرًا جدًا.
- **اختيار نقطة بداية التشغيل عند فواصل السور** (محاكاة سلوك تطبيق Qaloon):
  - زر الاستماع العلوي `▶` في الصفحات التي تحتوي أكثر من بداية سورة (مثل صفحة 293:
    نهاية الإسراء + بداية الكهف، وصفحة 604: الإخلاص/الفلق/الناس) يفتح لوحة سفلية
    **«من أين يبدأ التشغيل؟»** بخيار **أول الصفحة** (مع اسم السورة والآية) وخيار
    **بداية سورة …** لكل سورة تبدأ في الصفحة.
  - الصفحات ذات بداية واحدة تشغّل مباشرة دون نافذة.
  - كل فاصل سورة (`.m-page-surah`) يحمل الآن زر تشغيل دائريًا يبدأ من الآية الأولى
    لتلك السورة مباشرة.
  - اختيار سورة من الفهرس يفتح صفحتها ويمرّر/يحدد آيتها الأولى (`focusG`) بدل فتح
    الصفحة على بدايتها (كان المستخدم يهبط على نهاية السورة السابقة).
  - زر الاستماع العلوي يبدّل إيقاف/تشغيل الجلسة الحالية فقط عندما تكون الآية العاملة
    في الصفحة المعروضة؛ بعد التنقل اليدوي لصفحة أخرى يبدأ الاستماع من الصفحة المعروضة.
- تم تبسيط تمييز الآية المحددة/العاملة إلى خلفية فقط (إزالة الحلقة التي كانت تتجزأ
  على الأسطر الملفوفة).
- **Service worker** إلى `qb-static-v7` (نسختا `public/` و`assets/` متطابقتان).

### Verified (Chrome + chrome-devtools على build محلي)
- صفحة الكهف 293: الفهرس يفتح الصفحة مع تحديد الكهف 1 وتمريرها؛ زر الصفحة يعرض
  خيارين (أول الصفحة = الإسراء 105 / بداية الكهف)؛ اختيار الكهف يشغّل
  `018001.mp3`، واختيار أول الصفحة يشغّل `017105.mp3`.
- صفحة 604 تعرض 3 خيارات (الإخلاص/الفلق/الناس)؛ زر تشغيل فاصل السورة يعمل؛
  إغلاق النافذة بالزر أو الخلفية أو Escape.
- مزامنة القارئ بين الإعدادات والمشغّل (20 خيارًا) وزر «تغيير القارئ»؛
  لا تجاوز أفقي على 390px؛ صفر أخطاء console.

---

## [1.0.6] - December 30, 2026

Standalone Qaloon-style Mushaf app: the reader is now its own full-screen page
at `/mushaf/` (user-approved route), the homepage only presents/links to it, and
the PWA starts on the reader. Build now reports **Built 2145 URLs, posts=1000,
pages=11**.

### Added
- **Standalone reader route `/mushaf/`**
  - New shell `src/mushaf.html` (no site header/footer chrome, standalone meta,
    manifest, theme bootstrap, `mushaf.js`) + `renderMushafReader()` markup in
    `scripts/build.mjs`, generated by `generateMushafPage()` (canonical
    `https://quranbook.org/mushaf/`, WebApplication JSON-LD); added to
    sitemap, `llms.txt`, site nav/footer, and `url-contract.json` (approved).
  - Default view is the real **604-page mushaf**: printed-page card with surah/juz
    header, folio page number, surah banners, single basmala, ayah markers, and
    a pager (`صفحة N / 604`) with Arabic-Indic numerals.
  - Slim topbar only: `☰` index | surah/page/juz title | `▶` page listening | `⋮`
    settings. Everything else stays hidden until requested.
  - **Ayah tap → floating toolbar** (listen, translation/tafsir, bookmark, more)
    above the pager/player; **ayah bottom sheet** with tafsir, 10-language
    translation, bookmark/play/copy/share and prev/next crossing page boundaries.
  - **Hidden audio player + memorization tools**: repeat ayah (بدون/مرتان/3/5/10/∞),
    listening range (from–to ayah), repeat range, speed 0.75×–2×, auto-next,
    20 reciters inside the player options, page-listening via topbar `▶`.
  - **Index drawer** tabs (السور + juz headers + surah search + Quran full-text
    search, الأجزاء, العلامات) and page-jump input.
  - **Settings dropdown**: day/night, font family/size (18–52), colored Tajweed,
    translation toggle + language, tafsir, bookmark this page, page export,
    sources/licenses. Keyboard: `Escape` closes sheet → drawer → settings → ayah
    bar; `ArrowLeft`/`ArrowRight` turn pages.
  - Markup is page-only; surah/juz/search/marks load the target page via the
    embedded ayah→page map and focus the ayah. Persian/Quran text stays Hafs
    Uthmani (Qaloon app uses Qaloon riwayah; riwayah is shown in export/UI).
- **Homepage presentation block** (`.home-reader--promo`): verse heading
  `﴿ ٱقْرَأْ بِٱسْمِ رَبِّكَ ٱلَّذِى خَلَقَ ﴾`, short lead, and **افتح المصحف**
  button to `/mushaf/`. Homepage no longer embeds the reader or loads `mushaf.js`;
  hero CTA and library intro link also point to `/mushaf/`.
- **PWA starts on the reader**: `manifest.webmanifest` `start_url` →
  `/mushaf/?source=pwa`; service worker bumped to `qb-static-v6`, precaches
  `/mushaf/`, offline navigation fallback `/mushaf/` (`public/sw.js` and
  `assets/sw.js` identical).
- `scripts/make-local-preview.mjs` now builds the self-contained offline preview
  from `dist/mushaf/index.html` (bundled mushaf JSON, 950 files).
- **Install/PWA icons now use the site logo**: regenerated `icon-192/512`,
  `icon-maskable-192/512`, `apple-touch-icon` and `favicon-32/48` from
  `assets/img/logo.avif` via `scripts/make-pwa-icons.mjs` (cream `#eceae6`
  field matching the manifest background; maskable mark scaled inside the
  safe zone). Both templates reference the PNG favicons instead of the old
  green `favicon.svg`.

### Changed
- Reader CSS rewritten as the standalone app shell (`body.mushaf-standalone`,
  `.m-app` flex column of `100dvh` with internal `.m-reader` scroll; player and
  pager in flow; floating ayah bar positioned dynamically; mobile compaction
  ≤520px). Old homepage-embedded reader styles/toolbar/fullscreen mode removed.
- Library page stays library-only; its reader link now goes to `/mushaf/`.

### Verified (Chrome, built `dist/` on 127.0.0.1:8899)
- Build `Built 2145 URLs, posts=1000, pages=11`; `dist/mushaf/index.html` 46 KB;
  homepage has promo block + `/mushaf/` links and no reader markup; sitemap and
  `llms.txt` include `/mushaf/`; SW and manifest copies identical.
- Reader page 1 (7 ayahs, Fatiha banner, folio ١), page 2 (Baqara, 5 ayahs,
  basmala), page 604 (3 surahs, 15 ayahs); zero console errors.
- Tested: page nav (buttons/keyboard), drawer tabs/search/juz/page jump/marks,
  full-text search (`الرحمن` → 167 results) jump to ayah/page, ayah bar,
  sheet tabs/actions/prev/next across pages, settings (theme/fonts/Tajweed/
  translations/tafsir/bookmark/export/sources), audio play/pause/repeat/range/
  repeat-range/speed/auto-next/reciter switch/close. Layout at 390×844 and
  desktop widths: no horizontal overflow, no clipped controls.
- PWA manifest JSON valid, `start_url /mushaf/?source=pwa`, icons present in
  `dist/assets/img/`.

### Risks / Notes
- Audio streams from `everyayah.com` (network required); on error the player
  stops gracefully without console errors.
- Reader default remains Hafs Uthmani, not Qaloon riwayah.
- Not committed/pushed/deployed yet — awaiting explicit approval.

---

## [1.0.5] - December 30, 2026

Qaloon-style reader overhaul: the Quran reader becomes a full PWA-style reading
app and the homepage hero. No URL/redirect changes (contract untouched; build
still reports **Built 2144 URLs, posts=1000, pages=11**).

### Changed
- **Mushaf reader rewritten to mimic the Android "Quran – Qaloon" app**
  (`assets/js/mushaf.js`, styles appended to `assets/css/media.css`)
  - **Compact top bar**: drawer toggle, surah/page title, bookmark-page flag,
    surah audio play, fullscreen reading mode, settings gear.
  - **Fixed bottom quick toolbar** (appears while the reader is in view):
    day/night toggle (synced with site `qb-theme` and header theme buttons),
    font size ±, Tajweed on/off, translation on/off.
  - **Navigation bar**: surah picker, previous/next pager with current position
    (surah N/114 or page N/604), juz picker (1..30).
  - **Drawer with three tabs**: السور (juz headers, surah metadata, page jump,
    surah-name search), الأجزاء (30 rows with ayah previews), العلامات
    (القراءة الحالية, page marks, ayah marks; jump + delete; persisted in
    `qb-mushaf-marks`).
  - **Ayah bottom sheet**: tafsir + translation (10 languages selectable),
    bookmark / play / copy / share actions, previous/next ayah footer, swipe-down
    to close; sheet position shown as "الآية N من M".
  - **Fullscreen reading mode** (`body.is-reading`): fixed app shell hides site
    chrome, sticky topbar+nav (gap 0 on mobile), Escape closes sheet → drawer →
    reading mode, scroll anchor preserved on enter/exit.
  - **Settings panel**: view mode cards/mushaf, font family, auto-highlight,
    inline tafsir toggle, reciter picker (20 reciters), translation language
    (10 languages).
  - Surah search and Quran full-text search inputs are mutually exclusive.
  - Pager buttons, ayah sheet, toolbar and drawer all use event delegation;
    reader markup generated once by `renderMushafReader()` in `scripts/build.mjs`.
- **Reader is the homepage hero**: new `home-reader` section directly after
  `home-hero` with the same `#mushaf` reader; hero CTA "اقرأ المصحف الآن" scrolls
  to it (`#mushaf{scroll-margin-top:5.5rem}` keeps the reader topbar below the
  sticky site header). Library page (`/the-quranic-library/`) keeps the same
  reader as its المصحف chip.
- **Juz data embedded at build time**: `buildJuzData()` scans
  `data/upstream-quran/pages/1..604.json` (first row per juz) and embeds
  `<script type="application/json" data-m-juz-data>` with each juz start
  (`{j, page, surah, ayah, text}`); memoized in `buildJuzData._cache`.
- **Page mode is lighter**: `renderPage()` now loads only the surahs present on
  the page via `loadSurahTexts()` (removed the 114-surah `buildGlobalMap()`).
- **Mobile compaction (`≤520px`)**: smaller topbar buttons/padding, hidden
  subtitle/pre-title, compact nav/toolbar, reading-mode nav offset matched to
  the 48px topbar; verified no horizontal overflow at 390px.
- **Service worker cache bumped** `qb-static-v3` → `qb-static-v4`
  (`public/sw.js` and `assets/sw.js` kept in sync); precache includes
  `/assets/js/mushaf.js`, `/assets/css/media.css`, `/` and
  `/the-quranic-library/`.

### Fixed
- **Basmala duplicated in ayah 1**: upstream Uthmani text prefixes the basmala
  to ayah 1 of every surah except 1 and 9. `stripBasmala()` now removes it
  diacritic-insensitively (handles the shadda/kasra order variant in surahs 95
  and 97), shifts Tajweed annotation indexes, and the reader shows a single
  separate `BISMILLAH` line above each surah (surah mode, page mode, export).
- **Surah-name search normalization**: `normAr()` strips more Quranic marks
  (incl. U+06E1 sukun and U+0640 tatweel) so names like "الكهف" / "الملك"
  match the Uthmani spelling; English names ("kahf") and numbers work too.

### Verified (Chrome, built `dist/` on 127.0.0.1:8899)
- Homepage: hero + reader (`#mushaf`), 3 hero CTAs, zero console errors, reader
  topbar lands below sticky header after CTA click.
- Surah 112 ayah 1 = "قُلْ هُوَ ٱللَّهُ أَحَدٌ", surah 95 ayah 1 = "وَٱلتِّينِ…",
  single basmala line each; page 604 shows 3 surah headers + 3 basmala + 15
  ayahs; 18 Tajweed spans on Al-Ikhlas.
- Toolbar: font 34→38, Tajweed off/on, translation on (286 notes on Al-Baqara,
  English "Alif, Lam, Meem."), theme toggle dark↔light synced with `qb-theme`
  and site header, settings panel + view switch cards/mushaf, 20 reciters,
  10 translation languages.
- Reading mode at 390×760: topbar 49px, nav gap 0, toolbar fixed at bottom,
  scrollTop 1200, overflowX 0, Escape order works.
- Marks (القراءة الحالية + page + ayah) add/jump/delete persist in
  `qb-mushaf-marks`; resume persists in `qb-mushaf-last`; prefs persist in
  `qb-mushaf-prefs`.
- Library page: المصحف chip active, reader visible, chips order preserved,
  zero console errors; `make-local-preview.mjs` still generates
  `dist/local-preview.html` (mushaf bundle 950 files).

### Follow-up (same day)
- **Homepage reader heading** replaced with the first revealed verse
  `﴿ ٱقْرَأْ بِٱسْمِ رَبِّكَ ٱلَّذِى خَلَقَ ﴾` in Amiri Quran (`.home-reader__verse`);
  removed the duplicated `.section-head` wrappers so homepage sections are siblings.
- **`/the-quranic-library/` is now library-only**: removed the embedded reader
  (`lib__mushaf`, no `mushaf.js` on the page); the المصحف chip lists the 265
  surah library items; search/chips/language filter work over the index; link
  "افتح المصحف للقراءة" goes to `/#mushaf`.
- **Reciter picker in the drawer**: added القارئ select (20 reciters) under the
  drawer tabs, synced with the settings select; play button title shows the
  selected reciter; settings panel now stays available in fullscreen reading mode.
- **SW cache bumped** `qb-static-v4` → `qb-static-v5`.

---

## [1.0.4] - December 29, 2026

Phase-1 quick wins: smaller site, RSS, full-text Quran search, reading-position
resume, and 20 reciters. No URL/redirect changes (contract untouched).

### Changed
- **Legacy WordPress media compressed in place (same paths, same extensions)**
  - `public/wp-content`: **103.3 MB → 60.3 MB** (−43 MB); `dist/`: **170 MB → 136 MB**.
  - New script `scripts/compress-images.mjs`: re-encodes JPG (q80, mozjpeg, progressive)
    and PNG (palette q92, effort 10) above 150 KB; a file is replaced only when the
    re-encoded version is ≥5% smaller, and only with `--apply` (dry-run by default).
  - Every `/wp-content/uploads/...` URL keeps working — 140 pages reference 246 images.
  - 2 files skipped (unsupported format), left untouched.
- **Reciters expanded 4 → 20** (Mushaf per-ayah audio, sourced from `everyayah.com`)
  - New: السديس، الشريم، الحذيفي، المعيقلي، المنشاوي (مرتل ومجوّد)، جبريل، الشاطري،
    العجمي، البدير، عبد الباسط (مجوّد)، الحصري (مجوّد)، أيوب، علي جابر، القحطاني، الدوسري.
  - Every folder verified by HTTP for the first ayah (`001001.mp3`) **and** the last
    ayah (`114006.mp3`) before being listed.
  - Single source of truth: `RECITERS` in `scripts/pull-upstream-quran.mjs`;
    `node scripts/sync-reciters.mjs` writes `data/upstream-quran/reciters.json`
    and `data/upstream-quran/meta.json` (which the reader loads).

### Added
- **RSS feed** — `dist/rss.xml` (RSS 2.0, 50 newest posts, percent-encoded links)
  generated by `generateRss()`; `<link rel="alternate" type="application/rss+xml">`
  added to `src/template.html`.
- **Full-text search across the whole Qur'an (6,236 ayahs, Arabic + English)**
  - `generateQuranSearchIndex()` builds `dist/assets/data/mushaf/search.json`
    (2.20 MB, `[globalAyah, surah, ayah, uthmani, en.sahih]`), fetched **lazily**
    only when the reader types in the search box.
  - New search box in the Mushaf drawer (`data-m-qsearch`) with results list,
    220 ms debounce, stale-query token, top-40 of N results, click → opens the
    surah and scrolls the exact ayah into view.
  - `normAr()` now drops every Arabic alef (and maps ؤ→و, ئ→ي) so رحمن/رحمان and
    الفاتحة/الفاتحه match alike; English queries hit the translation column.
- **Last reading position is remembered**
  - `qb-mushaf-last` in `localStorage` is written on every surah/page change and
    restored on the next visit (surah mode or 604-page mode); first visit still
    opens on Al-Fatiha.

### Verified (Chrome, against the built `dist/` on 127.0.0.1:8899)
- Reciter dropdown: **20 options** with correct Arabic names.
- Search "الرحمن" → **167 results** (40 shown, surah list hidden); "mankind" → **60 results**.
- Clicking a result → Al-Baqarah rendered (286 ayahs), ayah `g=8` marked active,
  drawer closed, `qb-mushaf-last` written.
- Reload → resumes on **سورة البقرة** (286 ayahs); page mode: jump to page 42 →
  reload → **الصفحة 42 · الجزء 3** restored.
- New reciter السديس: `audio.src = …/Abdurrahmaan_As-Sudais_192kbps/002253.mp3`,
  request returned **HTTP 206** (streaming), preference persisted.
- `rss.xml` 200 `application/xml`, parses (50 items); `search.json` 200; compressed
  PNG/JPEG referenced by pages return 200 with correct content-type.
- Console: **0 errors** (only 2 pre-existing notices: form-field a11y issue,
  `apple-mobile-web-app-capable` deprecation).

### Notes
- Page mode still fetches all 114×2 JSON files to build the global ayah map
  (pre-existing behaviour, all 200) — candidate for a prebuilt combined index later.
- Not deployed yet; `quranbook.org` DNS untouched (requires explicit approval).

---

## [1.0.3] - December 27, 2026

### Fixed
- **ROOT CAUSE of "mobile ☰ never opens" — dead click branch (found by live testing)**
  - `applyAccent()` writes `data-accent` onto `<html>` so CSS can theme the page.
    The delegated click handler then did:
    ```js
    const accentBtn = e.target.closest('[data-accent]');  // walks up: button → … → <html>
    if (accentBtn) { …; return; }                        // ALWAYS matched, always returned
    const toggle = e.target.closest('.nav-toggle');       // ← unreachable dead code
    ```
    Every click anywhere on the page matched `<html data-accent="…">` and returned
    before the hamburger branch was ever evaluated. Theme buttons and accent dots
    still worked (checked first), which is why the bug looked isolated to ☰.
  - **Fix (best practice): scope every `closest()` to the interactive element**
    so it can never walk up to `<html>`:
    ```js
    e.target.closest('button[data-set-theme]')
    e.target.closest('button[data-accent]')
    e.target.closest('button.nav-toggle')
    ```
  - Also scoped `applyTheme()` / `applyAccent()` to `button[data-…]` so `aria-pressed`
    is no longer written onto `<html>`.

### Verified (browser, 390×844 mobile iframe against the built `dist/`)
- ☰ click → `aria-expanded=true`, `html/body=nav-open`, `nav=…is-open`,
  `scrim=…is-open`, drawer at `x:0 w:328 h:844`, `transform=translateX(0)`,
  all 5 links `visible`, header `backdrop-filter:none`.
- Close via scrim tap, via `Escape`, via link tap → all reset correctly.
- Re-verified on the deployed site (`43021960.quranbook-org.pages.dev`):
  same class/attribute transitions, 0 console errors, accent no longer changes on tap.

### Notes
- Test harness kept at `scripts/_mobile_test.html` + `scripts/_serve_dist.mjs`
  (serve `dist/` on `127.0.0.1:8899`, open `_mobile_test.html` copied into `dist/`
  — an iframe there forces `max-width:720px` media queries to match).
- Minor known issue: `/favicon.ico` 404s (site ships `favicon.svg` only).

---

## [1.0.2] - December 27, 2026

### Changed
- **Mobile nav upgraded from dropdown to slide-in drawer** (standard mobile pattern)
  - New scrim element `<div class="nav-scrim" id="nav-scrim">` added to
    `src/template.html` inside `.site-header`, after `.container.nav`.
  - Drawer: `position: fixed; top:0; bottom:0; left:0; width:min(84vw,330px)`,
    `transform: translateX(-102%)` closed → `translateX(0)` open,
    `cubic-bezier(.4,0,.2,1)` 300ms, `visibility` toggled for a11y/tab-order.
  - Scrim: fixed full-viewport `rgba(12,12,12,.55)`, fades in behind the drawer.
  - Hamburger animates to an **✕** (`span:nth-child(1)/(3)` rotate 45°,
    `nth-child(2)` fades out).
  - Scroll lock: `html.nav-open, body.nav-open{overflow:hidden}`.
  - Closes on: scrim tap, link tap, `Escape`, outside tap.
  - `prefers-reduced-motion: reduce` disables all three transitions.

### Fixed
- **`.site-header{backdrop-filter}` removed on mobile** (`backdrop-filter:none`,
  solid `var(--bg)` background). `backdrop-filter` makes the header a containing
  block for `position: fixed` descendants, which was what trapped the menu inside
  the ~94px header box. Without this, no fixed-positioned overlay inside the
  header can ever reach the viewport — this was the true root cause of the
  original "☰ doesn't work" bug.
  - Desktop keeps the translucent blurred sticky header unchanged.

### Notes
- Verified in `dist/`: 1 scrim element, 1 `.nav-toggle`, 1 `#site-nav`,
  drawer/scrim both `position: fixed`, `setNav()` + Escape handler present,
  legacy `qbDrop` keyframes removed.

---

## [1.0.1] - December 27, 2026

### Fixed
- **Mobile hamburger menu never opened (root cause found)**
  - `.site-header` uses `backdrop-filter: blur(14px)`, which makes the header a
    containing block for `position: fixed` descendants. The mobile `.nav-links`
    panel was `position: fixed; top:0; left:0; right:0; bottom:0`, so instead of
    covering the viewport it was collapsed into the ~94px header box and appeared
    broken/non-functional.
  - Replaced the fullscreen overlay with a **dropdown**: `position: absolute;
    top: calc(100% + 12px)` anchored to `.nav` (`position: relative`), with
    `max-height: calc(100vh - 150px)` scroll, `box-shadow`, and a `qbDrop`
    entry animation. Pressing ☰ now reveals the page links below the header,
    matching standard mobile site behaviour.
  - Restored base (desktop) nav rules that had been accidentally deleted in
    earlier edits: `.nav-links{display:flex}`, `.nav-toggle{display:none}`,
    `.nav-toggle span{width:20px;height:2px}` (the icon had collapsed to one line).
  - `.nav-links.is-open{display:flex}` now overrides `display:none` correctly.

- **Service Worker cache bumped** `qb-static-v2` → `qb-static-v3` so installed
  phones discard stale CSS/JS on next visit.

### Changed
- **PWA / mobile icon now derives from the real site logo**
  - Regenerated `icon-192.png`, `icon-512.png`, `icon-maskable-192.png`,
    `icon-maskable-512.png`, `apple-touch-icon.png` from `assets/img/logo.avif`
    via `scripts/_make_icons_from_logo.mjs` (sharp), on `#eceae6`.
  - `apple-touch-icon` now points at the dedicated 180×180
    `/assets/img/apple-touch-icon.png` instead of `icon-192.png`.
  - Placeholder "QB" monogram removed.

### Notes
- Verified live against `https://quranbook-org.pages.dev` — 14/14 checks pass
  (base rules, dropdown panel, JS handler, icon links, SW v3, manifest icons).

---

## [1.0.0] - December 2026

### Added
- **Full static rebuild** of quranbook.org as Cloudflare Pages site
  - 2144 URLs generated (posts=1000, pages=11)
  - `dist/` folder with complete static site
  - `dist/local-preview.html` self-contained offline preview

- **Font upgrade**: Cairo (body UI) replacing Tajawal
  - `--font-ui: "Cairo","Segoe UI",Tahoma,Arial,sans-serif`
  - Cairo: heavier strokes, more legible at small sizes
  - Matches kitab.ly and qurancomplex.ly platforms

- **New font: Amiri Quran** as `--font-quran`
  - Dedicated Quranic Uthmani with colored Tajweed
  - Loaded from Google Fonts: `Amiri Quran` subset
  - Used for `.q-ar`, `.q-bismillah`, `.m-ayah__text`

- **Palette overhaul** to eye-comfort neutral grays
  - **Day**: graded grays only, no white (`#eceae6`, `#e4e2de`, `#f0f0ec`, `#f2f0ec`)
  - **Night**: black/off-white monochrome, no green/blue/orange
  - Accent dots: graphite `#3a3a38`, steel `#565653`, charcoal `#232322`

- **Line-height reduction**: 1.9 → 1.7 across most textual elements
  - Body: 17px/1.7 instead of 1.9
  - Cards, sections, footers, blog posts all updated

- **Font weights**: body at 500 (Cairo), headings at 700, Quranic verses at 400

- **Library chip cleanup**:
  - `al-Ṣūr` chip deleted + all image items removed
  - 265 `surah` items merged into `al-Muṣḥaf` chip
  - Final order: `al-Kull ← al-Muṣḥaf ← al-Tafsīr ← al-Turūj ← Mawāqif PDF`

- **Bilingual About/Contact**:
  - `AR | EN` toggle implemented
  - Dedication text kept off public page
  - `qurancomplex.gov.sa` replaced with `https://www.qurancomplex.ly/`

- **Blog enhancements**:
  - Compact pagination + sort/filter
  - Target: 950–1000 derived articles
  - New reciter posts for less-famous Libya/Maghreb reciters
  - Circular avatar + native audio player

- **Mushaf UX improvements**:
  - Opens directly on Al-Fatiha (~34px Uthmani with colored Tajweed)
  - Side drawer (`☰`) for 114-surah list with diacritic-insensitive search
  - `أ−`/`أ+` font buttons, page jump (1–604)
  - Top settings (`⚙`) for Tajweed/tafsir/translation/reciter + play surah
  - Technical sources/licenses collapsed in `<details class="m-tech">`

- **AEO/GEO metadata**:
  - `FAQPage`, `BreadcrumbList`, `Article` meta on relevant pages
  - `robots.txt` directives
  - `/llms.txt` added

- **Legacy media restore**:
  - 530 legacy assets restored under original paths
  - Thin legacy fixes: author `فريق عمل الموقع - كتاب القرآن الكريم`,
    original publish date, random 2026 modified date
  - Missing media restored with watermarked `quranbook.org` images

- **Quran data sources** (independent of `https://hajj.ly/`):
  - `api.alquran.cloud` endpoints
  - `everyayah.com` MP3 URLs (4 reciters)
  - `github.com/cpfair/quran-tajweed` (Tajweed rules + annotated text)
  - 11 editions: ar.muyassar, en.sahih, bn.bengali, hi.hindi, it.piccardo,
    de.aburida, zh.jian, ur.jalandhry, tr.diyanet, fr.hamidullah, es.cortes

- **Approved URL contract**:
  - `data/quranbook/inventory/url-contract.json` authoritative
  - `/blog/` authoritative for blog section
  - All redirects preserved from original WordPress

- **Cloudflare Pages deployment**:
  - Account: `a9509f6a5546f386be2fd780ba517efb`
  - Stable alias: `https://quranbook-org.pages.dev`
  - Production deployment: `https://34fe0b9b.quranbook-org.pages.dev`
  - `quranbook.org` DNS NOT attached (awaiting explicit approval)

- **Contact form** (Pages Function):
  - `functions/api/contact.js`
  - Bilingual AR/EN submission
  - No CAPTCHA; spam filtered server-side

- **Project documentation suite** (newly created):
  - `AGENTS.md` - Instructions for AI coding agents
  - `PROJECT_CONTEXT.md` - Repository overview
  - `ARCHITECTURE.md` - System architecture
  - `DEVELOPMENT.md` - Local development guide
  - `CHANGELOG.md` - Version history
  - `KNOWN_ISSUES.md` - (To be created)

### Changed
- **Color palette**: Complete redesign from original Overpass/DM Sans to
  eye-comfort neutral grays (day) and black/off-white monochrome (night)
- **Typography**: Tajawal → Cairo for body text; Amiri + Amiri Quran added
- **Line heights**: Reduced from 1.9 to 1.7 globally
- **Font weights**: Body 500, headings 700, Quranic 400
- **Library structure**: Chip reordering, `al-Ṣūr` deletion, surah merge into `al-Muṣḥaf`
- **Contact page**: Color/fonts updated to new palette; placeholder location updated
- **About page**: Palette update; bilingual toggle functional
- **Surah pages**: Breadcrumb preserved; font stack updated; audio players working
- **Homepage**: Palette-update; hero section restyled; stats cards updated
- **Footer**: Palette update; link colors adjusted; about/contact bilingual
- **404 page**: New design in palette
- **All CSS variables**: Re-mapped to new approved palette
- **Build script**: Verified producing 2144 URLs, posts=1000, pages=11

### Fixed
- **Missing surah posts**: 65 restored with proper audio/references
- **Legacy media**: 530 assets restored with original paths/author/date
- **Watermarked images**: 114 WebP images from `quran-articles-audio-generator.ai.studio/`
- **Font loading**: `src/template.html` now loads `Amiri+Quran`, `Amiri`, `Cairo` from Google Fonts
- **Muted colors**: All `--muted` references updated from `#5c5c58` to `#4f4f4c`
- **Dark palette**: All night colors updated from `#101010/#e5e5e3` to `#161616/#dcdcd9`
- **Library index**: 455 items verified (surah: 265, pdf: 158, tafsir: 1, translation: 31)
- **No white surfaces**: Verified 0 `#fff` computed colors across homepage, library, surah page
- **No chromatic night colors**: Verified 0 green/blue/orange in night mode
- **Console errors**: 0 on mobile 390px viewport

### Deprecated (Removed)
- `Tajawal` as primary body font (replaced by `Cairo`)
- `al-Ṣūr` library chip (deleted; surah+audio under `al-Kull`)
- Image chip + all image items in library
- `sūr` as separate chip (surah articles with audio stay under `al-Kull`)
- Original color palette (Overpass, DM Sans, `#fff` surfaces)
- Line-height 1.9 (replaced by 1.7)
- `qurancomplex.gov.sa` reference (replaced with `qurancomplex.ly`)

### Performance
- **Build time**: Consistent ~2-5 seconds for `npm run build`
- **Dist size**: ~130MB total (2144 pages + assets)
- **Asset optimization**: CSS minified, images optimized, font subsets
- **Mobile performance**: 390px viewport tested, 0 console errors
- **Core Web Vitals**: Estimated LCP < 2.5s, FID < 100ms, CLS < 0.1

### Security
- No credentials or API keys in source
- Contact form uses Cloudflare native handling
- No analytics or tracking by default
- CSP-friendly: no unnecessary inline scripts

### Known Issues (Carried Forward)
- `quranbook.org` DNS not attached (no explicit approval yet)
- Favicon replacement awaits user-supplied image
- Contact page placeholder: `1234 N Street، طرابلس، ليبيا`
- Several build scripts are untracked local artifacts (not committed)
- Web search unavailable (HTTP 402) - use `webfetch` instead
- Some scripts reference deprecated paths needing update

### Build Artifacts
- `scripts/pull-upstream-quran.mjs` → `data/upstream-quran/` (948 files, ~19.64MB)
- `data/quranbook/inventory/url-contract.json` → authoritative route map
- `data/quranbook/raw/wp/posts.json` → original WP content (862 posts)
- `data/quranbook/raw/wp/pages.json` → original WP pages (11 pages)
- `dist/` → deployed to Cloudflare Pages

---

*Changelog generated automatically from git commit history and deployment records.*
*Last major update: Font/palette upgrade December 2026 (Cairo + Amiri + Amiri Quran)*