# AGENTS.md - Instructions for AI Coding Agents

## BEFORE MAKING ANY CHANGES

1. **Read this file first** - Understand the project scope, constraints, and approved workflows.
2. **Inspect existing implementations** before creating new ones - this project has established patterns.
3. **Preserve existing functionality** - do not break working features; the URL contract (`data/quranbook/inventory/url-contract.json`) is authoritative.
4. **Never expose secrets or credentials** - no .env files, no hardcoded API keys in commits.
5. **Never invent API endpoints, database schemas or configuration values** - if something is missing, ask the user.
6. **Test changes before declaring completion** - run `npm run build` and verify the dist output.
7. **Update relevant documentation after significant changes** - keep AGENTS.md, PROJECT_CONTEXT.md, and CHANGELOG.md current.
8. **Never deploy to production without explicit authorization** - the wrangler CLI handles deployments; do not run `npx wrangler pages deploy` without approval.
9. **Explain all important changes and potential risks** in your response before committing.

## PROJECT OVERVIEW

This is **quranbook.org** - a static Cloudflare Pages site that rebuilds the original Quran platform as a modern static site preserving original URLs/links/redirects.

### Core Philosophy
- **URL contract is authoritative**: `data/quranbook/inventory/url-contract.json` defines all URLs and redirects
- **Static-first**: Cloudflare Pages `dist` + Pages Functions; no database at runtime
- **Quran data**: pulled directly from upstream repos that `hajj.ly` uses, NOT from `https://hajj.ly/`
- **Design constraints**: approved day/night palette (graded grays only, no white day, no green/blue/orange night)

### Authoritative Sources
- **URL/redirect inventory**: `data/quranbook/inventory/url-contract.json`
- **WordPress REST/Yoast migration**: original content source for migration
- **Quran data**: upstream repos used by `hajj.ly` (api.alquran.cloud, everyayah.com, github.com/cpfair/quran-tajweed)
- **11 editions**: ar.muyassar, en.sahih, bn.bengali, hi.hindi, it.piccardo, de.aburida, zh.jian, ur.jalandhry, tr.diyanet, fr.hamidullah, es.cortes
- **20 reciters** (single source of truth: `RECITERS` in `scripts/pull-upstream-quran.mjs` → `data/upstream-quran/reciters.json` + `meta.json`; sync with `node scripts/sync-reciters.mjs`)

## FILE STRUCTURE (Key Directories Only)

```
src/                          # Source templates
  template.html               # HTML template with Google Fonts links
  mushaf.html                 # Standalone app shell for /mushaf/ (no site chrome)

assets/
  css/                        # Stylesheets
    style.css                 # Main layout/colors (day/night palettes)
    media.css                 # Media embed styles + standalone Mushaf app styles
  js/                         # Client-side scripts
    mushaf.js                 # Standalone Qaloon-style reader (/mushaf/): 604-page view, topbar, drawer, ayah bar/sheet, audio player, search, marks
    enhancements.js           # Theme/accent controls, library filters
  sw.js                       # Keep identical to public/sw.js (cache version qb-static-v8)
public/
  sw.js                       # Service worker source (copied to dist/ and assets/)
  manifest.webmanifest        # PWA manifest (standalone, start_url /mushaf/?source=pwa)

scripts/                      # Build / maintenance scripts (MJS)
  build.mjs                   # Main static build (2146 URLs, posts=1000, pages=11)
  pull-upstream-quran.mjs     # Pull Quran data from upstream repos
  make-local-preview.mjs      # Self-contained offline preview of /mushaf/

functions/                    # Cloudflare Pages Functions
  api/
    contact.js                # Contact form API endpoint

data/                         # Static data files
  quranbook/
    inventory/
      url-contract.json       # Authoritative URL/redirect contract
    raw/
      wp/
        posts.json            # Original WordPress content (862 posts)
        pages.json            # Original WordPress pages (11 pages)
  upstream-quran/
    meta.json                 # Tajweed rule colors + surah metadata
    surahs/                   # {1..114}.json
    pages/                    # {1..604}.json
    tajweed/                  # {1..114}.json
    uthmani/                  # {1..114}.json

dist/                         # Built output (deployed to Cloudflare Pages)
```

## KEY WORKFLOWS

### Building the Project
```bash
npm run build     # Runs scripts/build.mjs → produces dist/
# Output: "Built 2146 URLs, posts=1000, pages=11"
```

### Running Local Preview
```bash
npx wrangler pages dev dist --project-name quranbook-org
# Or: node scripts/make-local-preview.mjs   (based on dist/mushaf/index.html)
# Opens: file:///C:/httpsquranbook.org/dist/local-preview.html
# Reader route: http://127.0.0.1:8899/mushaf/
```

### Deploying to Cloudflare Pages
```bash
# Only with explicit approval:
npx wrangler pages deploy dist --project-name quranbook-org --branch main
# Latest deployment: https://34fe0b9b.quranbook-org.pages.dev
```

### Pulling Quran Upstream Data
```bash
node scripts/pull-upstream-quran.mjs
# Produces: data/upstream-quran/ (948 files, ~19.64MB)
# Includes: meta.json, surahs/{1..114}.json, pages/{1..604}.json, tajweed/{1..114}.json, uthmani/{1..114}.json
# NOTE: RECITERS lives in this script; after editing it run:
node scripts/sync-reciters.mjs   # rewrites data/upstream-quran/reciters.json + meta.json
```

### Compressing Legacy WordPress Media
```bash
node scripts/compress-images.mjs           # dry run (report only)
node scripts/compress-images.mjs --apply   # rewrite public/wp-content in place
# Same paths/extensions, so every /wp-content/uploads/... URL keeps working.
# Public/wp-content: 103.3 MB -> 60.3 MB. Re-run after adding new large images.
```

### Build-Time Generated Data (do not edit by hand)
- `dist/rss.xml` — RSS 2.0, 50 newest posts (`generateRss()` in build.mjs)
- `dist/assets/data/mushaf/search.json` — full-text index, 6,236 ayahs, Arabic + English
  (`generateQuranSearchIndex()` in build.mjs; loaded lazily by the reader's search box)
- Inline `<script type="application/json" data-m-juz-data>` inside the reader markup —
  30 juz start records `{j,page,surah,ayah,text}` built by `buildJuzData()` in build.mjs
  from `data/upstream-quran/pages/1..604.json` (memoized on `buildJuzData._cache`).
- Inline `<script type="application/json" data-m-page-map>` — global ayah number → mushaf
  page (1..604) map built by `buildAyahPageMap()` in build.mjs (memoized on
  `buildAyahPageMap._cache`), used to jump from surah/juz/search/marks to the right page.

### Mushaf Reader (Qaloon-style, standalone `/mushaf/`)
- **Standalone route `/mushaf/`** (user-approved): shell `src/mushaf.html` + markup from
  `renderMushafReader()` in `scripts/build.mjs`, written by `generateMushafPage()`.
  It has no site header/footer chrome; canonical `https://quranbook.org/mushaf/`;
  included in sitemap, `llms.txt`, main nav/footer, and `url-contract.json`.
- The **homepage no longer embeds the reader**. It has a presentation-only block
  (`home-reader--promo`) with the verse `﴿ ٱقْرَأْ بِٱسْمِ رَبِّكَ ٱلَّذِى خَلَقَ ﴾`, a short
  lead, and the **افتح المصحف** button → `/mushaf/`; hero CTA and library intro link go to
  `/mushaf/`. The `/the-quranic-library/` page is library-only (search/chips over
  `library-index.json`; no reader, no `mushaf.js`).
- Default view is the real 604-page mushaf (`data/upstream-quran/pages/1..604.json`):
  printed-page card with surah/juz head, folio number, surah banners, single basmala,
  ayah markers and pager (`صفحة N / 604`, Arabic-Indic digits). Page-only rendering;
  surahs are opened by `startPage`, juz/search/marks via the ayah→page map.
- Slim topbar: `☰` index | title (surah + `صفحة p · الجزء j`) | `▶` page listening | `⋮`
  settings. Hidden until requested: ayah tap → floating toolbar (listen, translation,
  bookmark, more) above pager/player; ayah bottom sheet (tafsir, 10-language translation,
  bookmark/play/copy/share, prev/next crossing pages); audio player + memorization tools
  (repeat ayah, listening range, repeat range, speed 0.75×–2×, auto-next, reciter 20);
  settings dropdown (reciter 20 at top, theme, font family/size, Tajweed, translation,
  tafsir, bookmark page, export, sources).
- Reciter is reachable three ways: the highlighted reciter row in settings, the reciter
  `<select>` inside player options, and the player's **«تغيير القارئ»** button (opens
  options + focuses the select). The **«خيارات الحفظ»** toggle is a large bordered pill.
- **Surah-boundary play chooser** (`[data-m-chooser]`): topbar `▶` on a page containing
  multiple surah starts opens a bottom sheet with `أول الصفحة` + one
  `بداية سورة …` choice per surah starting on that page (`buildPageStartChoices()` from
  `currentRows`); a single start plays directly. Every `.m-page-surah` banner also has a
  `[data-m-play-surah-start]` circular play button. Drawer surah clicks pass
  `{ focusG: globalOf(s,1), showBar:false }` so the page opens at that surah's first ayah.
- Topbar `▶` toggles pause/resume only when `play.g` is on `state.page`; after manual
  navigation it starts listening from the viewed page.
- The player is in flow above the pager (no overlay); the ayah bar is positioned from the
  pager + player heights. No bottom toolbar/fullscreen `.is-reading` any more.
- Persistence keys: `qb-mushaf-prefs`, `qb-mushaf-last`, `qb-mushaf-marks`, `qb-theme`; downloaded tafsir packs live in IndexedDB (`qb-mushaf-db` / `tafsir`).
- Tafsir editions: الميسر bundled (surah row index 6); الجلالين/ابن عباس (Miqbas)/البغوي/الوسيط/القرطبي are fetched on demand from `api.alquran.cloud/v1/quran/{id}` (CORS open) and cached in IndexedDB via the `TAFSIR_EDITIONS` + `tafsirFor()` module in mushaf.js. Sheet/inline tafsir text scales with `--m-font`.
- Basmala: upstream Uthmani text prefixes the basmala to ayah 1 of every surah except 1 and 9;
  `stripBasmala()` strips it diacritic-insensitively and shifts Tajweed indexes; reader shows
  a single `BISMILLAH` line above each surah (page view and export).
- Page loading uses only the surahs present on the page (`loadSurahTexts()`), no full
  114-surah map. Tajweed CSS is injected from `meta.json` (night uses a gray ramp).
- Audio streams per-ayah from `everyayah.com` according to `meta.reciters` (20 reciters;
  single source of truth `scripts/pull-upstream-quran.mjs` → `scripts/sync-reciters.mjs`).
- PWA: `manifest.webmanifest` `start_url` is `/mushaf/?source=pwa` (`public/` and `assets/`
  copies keep identical). Install/maskable/apple-touch/favicon icons are generated from the
  site logo `assets/img/logo.avif` by `node scripts/make-pwa-icons.mjs` (do not hand-replace
  the PNGs; cream field `#eceae6`). When changing `public/sw.js` or assets it precaches, bump
  the cache name (`qb-static-v8`) and keep `assets/sw.js` identical.

## COLORS & PALETTE (CRITICAL)

### Day (graded neutral warm-grays, NO white)
```
--palette1:#3a3a38  --palette2:#1a1a19  --palette3:#2c2c2a  --palette4:#353533
--palette5:#3f3f3c  --palette6:#4f4f4c  --palette7:#c4c1bb  --palette8:#eceae6
--palette9:#eceae6  --bg:var(--palette9)  --bg-elev:#f0eeea  --card:#f2f0ec
--ink:#1a1a19  --text:var(--palette2)  --muted:var(--palette6)  --line:#c4c1bb
--brand:var(--palette1)  --on-brand:#f2f0ec
```

### Night (traditional black & off-white, NO green/blue/orange)
```
--bg:#161616  --bg-elev:#1b1b1b  --card:#1f1f1f  --bg-card:#1f1f1f
--ink:#dcdcd9  --text:#dcdcd9  --muted:#a6a6a3  --line:#333332
--palette1:#d4d4d1  --palette2:#dcdcd9  --palette3:#cfcfcc  --palette4:#bcbcb9
--palette5:#bdbdba  --palette6:#a6a6a3  --palette7:#2a2a29  --palette8:#1b1b1b
--palette9:#161616  --brand:#d4d4d1  --on-brand:#161616
```

**Accent dots**: graphite `#3a3a38`, steel `#565653`, charcoal `#232322` - neutral gray tones only

**Critical**: 0 white surfaces day or night, 0 chromatic colors nightly

## FONTS (Recently Upgraded)

### Current Font Stack (approved)
- **`--font-ui`**: `"Cairo","Segoe UI",Tahoma,Arial,sans-serif` - body text, UI elements
- **`--font-head`**: `"Amiri","Scheherazade New",serif` - headings, bismillah, verses
- **`--font-quran`**: `"Amiri Quran","Amiri","Traditional Arabic",serif` - Mushaf Ayah text

### Font Weights
- Cairo: 400, 500, 600, 700, 800 (500 for body text, the rest as needed)
- Amiri: 400, 700
- Amiri Quran: 400 (specifically for Quranic text with Tajweed)

### Why this pairing
- **Cairo** (vs Tajawal): heavier strokes, more legible at small sizes, used by kitab.ly and qurancomplex.ly
- **Amiri Quran** (loaded from Google Fonts): dedicated Quranic Uthmani with colored Tajweed
- Previously: Tajawal was used but found too light/weak for body text (line-height reduced from 1.9 to 1.7)

## IMPORTANT CONSTRAINTS

### URL/Redirect Contract
- `data/quranbook/inventory/url-contract.json` is **authoritative**
- Every new route or redirect must be validated against this file
- `/blog/` is authoritative for blog section
- Preserve original URLs/links/redirects exactly

### Color Palette
- **Day**: graded grays only, **no #fff** (white)
- **Night**: black/off-white monochrome, **no green/blue/orange**
- Any PR that introduces non-gray colors or white must be approved

### Library Chip Order
- `الكل ← المصحف ← التفسير ← الترجمات ← ملفات PDF`
- **حذف `الصور` chip** and all image items
- `السور` ليس Chipًا منفصلًا (سور مع audio تبقى تحت `الكل` وتندمج في `المصحف`)

### Bilingual About/Contact
- Arabic/English with `AR | EN` toggle
- Dedication text stays **off public page**
- Contact: replace `qurancomplex.gov.sa` with `https://www.qurancomplex.ly/`

### Blog
- Compact pagination + sort/filter
- Target: 950–1000 derived articles
- New reciter posts for less-famous Libya/Maghreb reciters with circular avatar, native audio player

## KNOWN LIMITATIONS

1. **quranbook.org DNS not attached** - stable alias at `https://quranbook-org.pages.dev` only
2. **Favicon replacement awaits user-supplied image**
3. **Contact page has placeholder**: `1234 N Street، طرابلس، ليبيا`
4. **Several scripts are untracked local artifacts** (not committed):
   - `data/hajj-ly-raw/`, `scripts/build.db45764.mjs`, `scripts/build.mjs.db45764.bak`, etc.
5. **Web search is currently unavailable** (HTTP 402) - use `webfetch` for external lookups
6. **Some build scripts reference deprecated paths** that may need updating

## RECENT CHANGES (SEO preservation + Listening UX - Dec 31, 2026)

- **v1.0.8 SEO/traffic preservation** (GSC top pages):
  - Top-click nested category `/category/القرآن-الكريم-مكتوب/سوره-البقرة-بخط-كبير-جدا/`
    rebuilt as a real 200 curated hub (`generateBaqaraLargeFontHub()`, same URL; was 301→/blog/);
    its redirect was removed from `redirects.json` and the contract entry is now `keep`.
  - Reader deep links: `/mushaf/?surah=2|page=293|g=2141|juz=30&font=44&tafsir=1`
    (`readDeepLink()` + `syncPageUrl()`); article CTA map `buildReaderCta()` injects
    `.reader-cta` banners on the winning PDF/Juz/Baqara pages.
  - `normalizeArchiveLinks()` rewrites temporary `ia*/dn*.<region>.archive.org/<shard>/items/...`
    hosts to stable `archive.org/download/<id>/<file>` (incl. the dead Juz Amma file →
    `01_20191022_201910/30.pdf`); `decodeEntitiesDeep()`/`normalizeText()` fix double-encoded
    title entities and double `<title>` escaping. Build now **2146 URLs**.
- **v1.0.7 follow-up** (user feedback after live test): reciter select added to settings +
  player reciter name became a clear «تغيير القارئ» button; «خيارات الحفظ» enlarged; new
  surah-boundary play chooser (`أول الصفحة` vs `بداية سورة …`) + per-surah banner play
  button; drawer surah jumps to the surah's first ayah; topbar play respects the viewed
  page; SW cache `qb-static-v8`. See CHANGELOG 1.0.7.
- **Standalone `/mushaf/` app** (v1.0.6): full page-only reader app in `assets/js/mushaf.js` + `assets/css/media.css`, shell `src/mushaf.html`, generated by `renderMushafReader()` / `generateMushafPage()` in `scripts/build.mjs`; see Mushaf Reader above. Homepage now only presents/links to it (`.home-reader--promo`, **افتح المصحف**); hero CTA and library link → `/mushaf/`.
- **Hidden memorization tools**: repeat ayah, listening range + repeat range, speed 0.75×–2×, auto-next, 20-reciter select inside the player options; player in flow above the pager; ayah floating bar shown only on ayah tap.
- **PWA**: `start_url` → `/mushaf/?source=pwa`; SW cache `qb-static-v6`, precaches `/mushaf/`, fallback `/mushaf/`; manifests and SW copies kept identical.
- **Build**: `Built 2145 URLs, posts=1000, pages=11`; `/mushaf/` added to sitemap, `llms.txt`, nav/footer, and `url-contract.json` (user-approved route).
- **Fixes**: basmala de-duplicated; `normAr()` strips U+06E1/U+0640; mobile compaction ≤520px; sheet prev/next crosses page boundaries.
- **Docs**: `CHANGELOG.md` 1.0.6 entry; `PROJECT_CONTEXT.md` updated; AGENTS.md reader section rewritten.
- **Not yet committed/deployed** (awaiting approval).

## EARLIER CHANGES (Font Upgrade - Dec 2026)

- **Fonts**: Changed from `Tajawal` to `Cairo` for body text; added `Amiri Quran` as `--font-quran`
- **Colors**: Full palette overhaul to eye-comfort neutral grays (day) and black/off-white monochrome (night)
- **Line heights**: Reduced from 1.9 to 1.7 across most textual elements for heavier, more legible rendering
- **Weights**: Body text at 500 (Cairo), headings at 700, Quranic verses at 400 (Amiri Quran)
- **Deployed**: `https://34fe0b9b.quranbook-org.pages.dev` (Production)

## ASK BEFORE

Before making any of the following, **stop and ask the user**:
1. Any change to the color palette beyond the approved grays
2. Any new font family addition beyond Cairo/Amiri/Amiri Quran
3. Any new Chip or filter in the Library section
4. Any change to the URL contract or redirect map
5. Any deployment to quranbook.org DNS
6. Any change to the approved reciter list or blog article count targets
7. Any feature that would expose API keys or credentials

## AFTER CHANGES

After any significant change:
1. Run `npm run build` to verify build succeeds
2. Verify `dist/` contains expected files
3. Update `CHANGELOG.md` with description of changes
4. Update `AGENTS.md` if workflow patterns shift
5. Notify the user of what was changed and any risks

---

*Last updated: December 2026*
*Project: quranbook.org - Static Cloudflare Pages Quran platform*