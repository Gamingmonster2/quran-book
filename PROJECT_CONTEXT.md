# PROJECT_CONTEXT.md - Repository Overview

## Project Purpose

**quranbook.org** - A static Cloudflare Pages reconstruction of the original Quran platform, preserving original URLs/links/redirects while improving surah pages, legacy media, AEO (Answer Engine Optimization), and derived articles.

The site serves as a complete Quran platform with:
- Standalone Qaloon-style Mushaf reader at `/mushaf/` (604-page Uthmani view + colored Tajweed, audio/memorization tools, search, marks)
- Homepage presentation block linking to the reader (no embedded reader)
- 114 surahs with audio players
- Bilingual library (Arabic/English translations, Tafsir)
- Blog with pagination, sort, and filter
- About/Contact pages with AR/EN toggle
- Reciter posts for lesser-known reciters

## Core Directives (From Earlier Conversation)

### URL Contract is Authoritative
- File: `data/quranbook/inventory/url-contract.json`
- `/blog/` is authoritative for blog section
- All URLs, redirects, and route mappings must respect this contract
- Original WP content URLs must be preserved or redirected

### Static Cloudflare Pages
- `dist/` folder is the build output
- Deployed to: `quranbook-org.pages.dev` (account `a9509f6a5546f386be2fd780ba517efb`)
- Domain `quranbook.org` NOT attached without explicit approval
- Uses Pages Functions for API (currently only `functions/api/contact.js`)

### Quran Data Sources (NOT hajj.ly website)
- **api.alquran.cloud**: `/v1/surah/{n}/editions`, `/v1/page/{n}/quran-uthmani`
- **everyayah.com**: `https://everyayah.com/data/{ReciterFolder}/{SSSAAA}.mp3`
  - 4 reciters: Alafasy_128kbps, Husary_128kbps, Abdul_Basit_Murattal_192kbps, Ghamadi_40kbps
- **github.com/cpfair/quran-tajweed**:
  - `output/tajweed.hafs.uthmani-pause-sajdah.json` (CC BY 4.0)
  - Missed 2017 Tanzil text: `quran-uthmani.txt` (Tanzil CC BY 3.0)
  - 18 Tajweed rules, 6,173/6,236 ayahs annotated

### 11 Editions Available
| Code | Language |
|------|----------|
| ar.muyassar | Arabic/Muyassar |
| en.sahih | English/Sahih International |
| bn.bengali | Bengali |
| hi.hindi | Hindi |
| it.piccardo | Italian |
| de.aburida | German |
| zh.jian | Chinese |
| ur.jalandhry | Urdu |
| tr.diyanet | Turkish |
| fr.hamidullah | French |
| es.cortes | Spanish |

### 4 Reciters
| Reciter Folder | Quality |
|----------------|---------|
| Alafasy_128kbps | 128kbps |
| Husary_128kbps | 128kbps |
| Abdul_Basit_Murattal_192kbps | 192kbps (Murattal style) |
| Ghamadi_40kbps | 40kbps (compressed) |

### Approved Day/Night Palette
**Day**: graded grays only, no white surfaces
**Night**: black/off-white monochrome, no green/blue/orange

### Library Chip Order
`الكل ← المصحف ← التفسير ← الترجمات ← ملفات PDF`
- **حذف `الصور` chip** and all image items
- `السور` ليس Chipًا منفصلًا (سور مع audio bleiben تحت `الكل` وتندمج في `المصحف`)

### Bilingual About/Contact
- Arabic/English with `AR | EN` toggle
- Dedication text stays **off public page**
- Contact: replace `qurancomplex.gov.sa` with `https://www.qurancomplex.ly/`

### Blog
- Compact pagination + sort/filter
- Target: 950–1000 derived articles
- New reciter posts for less-famous Libya/Maghreb reciters with circular avatar, native audio player

### Font Stack (Recently Upgraded)
- `--font-ui`: `"Cairo","Segoe UI",Tahoma,Arial,sans-serif` (body/UI)
- `--font-head`: `"Amiri","Scheherazade New",serif` (headings)
- `--font-quran`: `"Amiri Quran","Amiri","Traditional Arabic",serif` (Mushaf ayah text)
- Previously: Tajawal was used but replaced by Cairo for better legibility

### Breadcrumb Approval
- Approved: `الرئيسية > المقالات > المصحف مكتوب كامل > ...`
- Must appear on surah pages

### Legacy Media Restore
- Missing media restored under original paths
- Thin legacy fixes use author: `فريق عمل الموقع - كتاب القرآن الكريم`
- Original publish date kept, modified date: random 2026

### AEO/GEO Metadata
- `FAQPage`, `BreadcrumbList`, `Article` meta
- Robots directives
- `/llms.txt`

### Mushaf UX Approved (standalone `/mushaf/`, v1.0.6)
- Standalone app page `/mushaf/` with no site header/footer chrome; homepage only
  presents the verse `﴿ ٱقْرَأْ بِٱسْمِ رَبِّكَ ٱلَّذِى خَلَقَ ﴾` + **افتح المصحف** button
- Opens on the real 604-page mushaf (`pages/1..604.json`), page-only navigation,
  surah/juz header + folio, Hafs Uthmani + colored Tajweed, no translations by default
- Slim topbar: `☰` index | title | `▶` page listening | `⋮` settings
- Hidden until requested: ayah tap → floating toolbar (listen/translation/bookmark/more)
  + bottom sheet (tafsir, 10 translations, actions, prev/next); audio player in flow
  above pager with repeat, listening range, repeat range, speed, auto-next, 20 reciters
- Drawer: السور (+ search + full-text Quran search), الأجزاء, العلامات
- Settings: theme, font family/size, Tajweed, translation, tafsir, bookmark page, export,
  sources/licenses
- PWA `start_url`: `/mushaf/?source=pwa`; SW cache `qb-static-v6`

## Repository Structure Summary

### Top-Level Directories
| Directory | Purpose |
|-----------|---------|
| `src/` | Source HTML template and entry points |
| `assets/` | CSS, JS, images used in templates |
| `scripts/` | Build and maintenance scripts (MJS) |
| `functions/` | Cloudflare Pages API functions |
| `data/` | Static data (Quran, inventory, WP raw content) |
| `dist/` | **Built output** - deployed to Cloudflare Pages |
| `node_modules/` | Dependencies (fast-xml-parser, undici) |
| `.git/` | Git repository |

### Key Files (Non-Source, Non-Dist)
| File | Purpose |
|------|---------|
| `data/quranbook/inventory/url-contract.json` | Authoritative URL/redirect contract |
| `data/quranbook/raw/wp/posts.json` | Original WP content (862 posts) |
| `data/quranbook/raw/wp/pages.json` | Original WP pages (11 pages) |
| `data/upstream-quran/meta.json` | Tajweed rule colors + surah metadata |
| `src/template.html` | HTML template with Google Fonts links |
| `src/mushaf.html` | Standalone `/mushaf/` app shell template |
| `public/sw.js` + `assets/sw.js` | Service worker (`qb-static-v6`), kept identical |
| `public/manifest.webmanifest` + `assets/manifest.webmanifest` | PWA manifest (`start_url /mushaf/?source=pwa`), kept identical |
| `package.json` | Build script: `npm run build` |
| `dist/` | Generated on `npm run build` → 2145 URLs, posts=1000, pages=11 |

### Build Process
1. `npm run build` → executes `scripts/build.mjs`
2. Produces `dist/` with static HTML, CSS, JS
3. `dist/local-preview.html` = self-contained offline preview
4. Deploy via `npx wrangler pages deploy dist --project-name quranbook-org`

### Known Local Artifacts (Not Committed to Git)
- `data/hajj-ly-raw/`
- `scripts/build.db45764.mjs`, `scripts/build.mjs.db45764.bak`, `scripts/build.mjs.head`
- `scripts/make_clean_build.py`, `scripts/patch_images_build.mjs`, `scripts/verify_images.mjs`
- Various `_patch_*.mjs`, `_fix_*.js`, `_verify_*.js` scripts

### Current Deployment Status
- **Live**: `https://34fe0b9b.quranbook-org.pages.dev` (Production)
- **Stable alias**: `https://quranbook-org.pages.dev`
- **DNS**: `quranbook.org` NOT attached
- **Last build**: `Built 2145 URLs, posts=1000, pages=11`

## Data Integrity Notes

### URL Contract Verification
The file `data/quranbook/inventory/url-contract.json` must be treated as the source of truth for:
- All page routes
- Redirect mappings (old WP URLs → new static URLs)
- Blog post URLs
- Any new route must be validated against this contract before implementation

### Quran Data Independence
- **Do not depend on `https://hajj.ly/`** for Quran data
- Data comes directly from upstream repos that `hajj.ly` uses
- This site's Quran Book design only

### Font Loading
- Google Fonts link in `src/template.html`:
  ```
  <link href="https://fonts.googleapis.com/css2?family=Amiri+Quran&family=Amiri:wght@400;700&family=Cairo:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  ```
- `Amiri Quran` is a special subset for Quranic text with Tajweed coloring
- `Cairo` replaces `Tajawal` for body text (heavier strokes, more legible)

### Contact Form
- Single API function: `functions/api/contact.js`
- Uses Cloudflare Forms friendly endpoint
- No CAPTCHA; spam is handled via server-side filtering
- Arabic/English bilingual form with `AR | EN` toggle

## Completion Markers (From Work State)

### Completed (as of Dec 2026)
✅ Clean static build preserving URL contract (2144 URLs, posts=1000, pages=11)
✅ 65 missing surah posts restored
✅ 114 watermarked WebP images generated from `https://quran-articles-audio-generator.ai.studio/`
✅ 530 legacy assets restored with original paths/author/date
✅ 366 thin posts fixed with native players
✅ AEO/GEO: FAQPage, BreadcrumbList, Article meta, robots directives, `/llms.txt`
✅ Bilingual About/Contact with `AR | EN` toggle
✅ Blog compact pagination + sort/filter
✅ 7 edition posts, 20 reciter-group posts, 46 Juz Amma listening posts
✅ Library chips/search/lang + `[data-lib-mushaf]` toggle
✅ `library-index.json` = 455 items (surah: 265, pdf: 158, tafsir: 1, translation: 31)
✅ No `image`/`article`/`page` items in library
✅ Light/dark palette verified (0 white day, 0 chromatic night)
✅ Palette overhaul committed and deployed
✅ Font audit and upgrade: Cairo + Amiri + Amiri Quran
✅ Mushaf viewer built and verified (search, font +/-, translation/tafsir toggles, page 604 jump)
✅ 0 console errors on mobile 390px

### Active (Pending)
- Library chip: merge 265 `surah` items into `المصフォ chip, delete `الصور` chip
- Additional library cleanups per approved design

### Blocked (None Currently)