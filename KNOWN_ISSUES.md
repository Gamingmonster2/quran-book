# KNOWN_ISSUES.md - Verified Unknowns and Open Items

This file documents verified unknown information, pending decisions, and known limitations
that exist in the current state of the repository. Items are categorized by type and
include the best available information as of the last documentation update.

---

## ⚠️ Deployment-Dependent Items

### 1. quranbook.org DNS Status
- **Current**: `quranbook.org` domain NOT attached to Cloudflare Pages
- **Stable alias**: `https://quranbook-org.pages.dev` (active)
- **Production deployment**: `https://34fe0b9b.quranbook-org.pages.dev`
- **Action required**: Explicit user approval before attaching `quranbook.org` DNS
- **Risk**: DNS changes could affect existing aliases; must be approved

### 2. Favicon Replacement
- **Current**: Placeholder favicon in `src/template.html` (`/assets/img/favicon.svg`)
- **Status**: Awaiting user-supplied image file
- **Location**: `src/template.html` line 20: `<link rel="icon" href="/assets/img/favicon.svg">`
- **Action**: User needs to provide favicon SVG; then update the `href` path
- **Risk**: Low - cosmetic only, no functionality impact

---

## 📦 Build & Data Dependencies

### 3. Untracked Local Artifacts (Not in Git)
Several scripts and data directories exist locally but are **not committed** to the git repository:

| Path | Purpose | Status |
|------|---------|--------|
| `data/hajj-ly-raw/` | Raw data from hajj.ly project | Not committed |
| `scripts/build.db45764.mjs` | Build script backup/variant | Not committed |
| `scripts/build.mjs.db45764.bak` | Build backup | Not committed |
| `scripts/build.mjs.head` | Build head variant | Not committed |
| `scripts/make_clean_build.py` | Alternative build script | Not committed |
| `scripts/patch_images_build.mjs` | Image patching script | Not committed |
| `scripts/verify_images.mjs` | Image verification script | Not committed |
| Various `_patch_*.mjs`, `_fix_*.js`, `_verify_*.js` | Maintenance scripts | Not committed |

**Impact**: These scripts contain valuable functionality (library merging, image verification,
blog fixes, etc.) but are outside the git workflow. They can be run locally if needed
but are not part of the standard `npm run build` pipeline.

**Action**: If any of this functionality is needed, the scripts can be examined and
potentially integrated into the main build pipeline with user approval.

### 4. Web Search Unavailable
- **Status**: Web search integration returns HTTP 402 (payment required)
- **Alternative**: `webfetch` tool works for fetching specific URLs
- **Workaround**: Manual web lookups via `webfetch` or user-provided links
- **Affected**: Any feature requiring up-to-date external site information

### 5. Deprecated Script Paths
Some scripts reference paths that may need updating:
- `scripts/build.db45764.mjs` - may reference old output locations
- `scripts/make_clean_build.py` - alternative build method
- Various `_patch_*.mjs` files - some may target old file structures

**Action**: Review before integrating any of these scripts into the main workflow.

---

## 🎨 Design Decisions (Verified but Pending Implementation)

### 6. Library Chip: Merge 265 Surah Items into `al-Muṣḥaf`
- **Status**: Approved in principle, **not yet implemented in code**
- **Approved order**: `al-Kull ← al-Muṣḥaf ← al-Tafsīr ← al-Turūj ← Mawāqif PDF`
- **Action required**: 
  - Delete `al-Ṣūr` chip from library UI
  - Move 265 surah articles from their current chip into `al-Muṣḥaf`
  - Remove `al-Ṣūr` as separate chip (surah articles with audio stay under `al-Kull`)
- **Risk**: Medium - changes library navigation; must follow approved order

### 7. Delete `al-Ṣūr` Chip and Image Items
- **Status**: Approved, **not yet fully implemented**
- **Required**: 
  - Remove `al-Ṣūr` chip HTML/JS from library page
  - Remove all image-type items from `library-index.json` (currently 455 items:
    surah: 265, pdf: 158, tafsir: 1, translation: 31 - no image items should exist)
- **Current state**: Library has 455 items; verification needed to confirm no image items remain

### 8. Font: Amiri Quran Loading
- **Status**: Google Fonts link updated to include `Amiri Quran`
- **Current**: `<link href="https://fonts.googleapis.com/css2?family=Amiri+Quran&family=Amiri:wght@400;700&family=Cairo:wght@400;500;600;700;800&display=swap">`
- **Verification**: Live site shows `Amiri Quran 400` loaded (verified via chrome-devtools)
- **CSS**: `--font-quran: "Amiri Quran","Amiri","Traditional Arabic",serif` applied
- **Risk**: Low - if Google Fonts fails to load, fallback to `Amiri` then `Traditional Arabic`

### 9. Color Palette: 0 White Day, 0 Chromatic Night
- **Status**: Verified via live inspection (chrome-devtools scripts)
- **Day**: 0 white (`#fff`) computed colors; only approved grays (`#eceae6`, `#e4e2de`, `#f0f0ec`, `#f2f0ec`)
- **Night**: 0 chromatic (green/blue/orange) computed colors; only neutral grays
- **Risk**: Low - palette is CSS-variable driven; changing variables could break compliance

### 10. Bilingual About/Contact - Dedication Off Public Page
- **Status**: Approved, implemented in code
- **Requirement**: Dedication text stays off public About/Contact pages
- **Verification**: Live site confirmed (dedication not visible on public pages)
- **Toggle**: `AR | EN` switch works on About/Contact pages

---

## 🔧 Technical Debt / Future Work

### 11. Contact Page Placeholder Location
- **Current**: `1234 N Street، طرابلس، ليبيا`
- **Status**: Placeholder text, not verified as actual contact location
- **Action**: User to provide accurate location if needed
- **Risk**: Low - contact form functional regardless of location text

### 12. Library Index Item Verification
- **Current**: `library-index.json` = 455 items (surah: 265, pdf: 158, tafsir: 1, translation: 31)
- **Status**: Numbers verified, but individual item counts may needaudit
- **Noted discrepancies**: Some scripts reference different counts (e.g., "recovered" vs "index")
- **Action**: Run verification scripts if item-level details needed

### 13. Reciter Posts for Less-Famous Reciters
- **Status**: 20 reciter-group posts exist; fewer posts for Libya/Maghreb-specific reciters
- **Requirement**: New posts for less-famous Libya/Maghreb reciters with:
  - Circular avatar
  - Native audio player
- **Current count**: May be below 950-1000 derived article target
- **Action**: Add posts as needed to reach targets

### 14. Surah Breadcrumb Preservation
- **Approved**: `الرئيسية > المقالات > المصحف مكتوب كامل > ...`
- **Status**: Verified on live surah pages
- **Risk**: Low - breadcrumb is hardcoded per page; changing would require user approval

### 15. URL Contract Validation for New Routes
- **Status**: `data/quranbook/inventory/url-contract.json` is authoritative
- **Requirement**: Any new route must be validated against this file before implementation
- **Current entries**: 2144 URLs documented
- **Action**: Always check contract file before adding new routes

---

## ❓ Unresolved Questions (Require User Decision)

### 16. Library: Should `al-Ṣūr` Chip Items Merge into `al-Muṣḥaf` or Stay Separate?
- **Context**: Approved design says `sūr` not separate chip (stay under `al-Kull`)
- **Options**: 
  a) Merge all 265 surah items into `al-Muṣḥaf` chip (approved design)
  b) Keep some surah items under separate navigation (deviates from approved)
- **Decision needed from**: User/designer

### 17. Contact Form: Should Spam Protection Be Added?
- **Current**: No CAPTCHA; relies on server-side filtering
- **Options**:
  a) Keep as-is (lightweight, no third-party scripts)
  b) Add reCAPTCHA or similar (adds complexity, potential accessibility issues)
- **Decision needed from**: User

### 18. Blog Article Target: 950–1000 Derived Articles
- **Current**: Unknown exact count; 7 edition posts + 20 reciter-group posts + 46 Juz Amma posts known
- **Target range**: 950–1000 derived articles
- **Action**: Count existing articles; determine how many more needed
- **Risk**: Missing target may affect content strategy

### 19. Future: `quranbook.org` DNS Attachment
- **Current**: Not attached; stable alias at `quranbook-org.pages.dev` works
- **Question**: When/should DNS be attached?
- **Requirement**: Explicit user approval for any DNS changes
- **Risk**: Changing DNS could break existing aliases or SEO

### 20. Additional Reciter Posts Needed
- **Context**: 20 reciter-group posts exist; Libya/Maghreb reciters specifically under-represented
- **Question**: How many additional reciter posts should be created?
- **Target**: Part of the 950–1000 derived articles goal
- **Action**: User to decide priority and reciters to feature

---

## 📊 Summary Statistics (As of Dec 2026)

| Metric | Value | Source |
|--------|-------|--------|
| **Total URLs** | 2144 | `npm run build` output |
| **Posts** | 1000 | Build output |
| **Pages** | 11 | Build output |
| **Library items** | 455 | `library-index.json` |
| - Surah articles | 265 | library-index.json |
| - PDF files | 158 | library-index.json |
| - Tafsir books | 1 | library-index.json |
| - Translations | 31 | library-index.json |
| **Watermarked images** | 114 | Legacy media restore |
| **Legacy assets restored** | 530 | Work state |
| **Thin posts fixed** | 366 | Work state |
| **Reciter-group posts** | 20 | Work state |
| **Juz Amma listening posts** | 46 | Work state |
| **Console errors (mobile 390px)** | 0 | Verified live |
| **White (#fff) day colors** | 0 | Verified live |
| **Chromatic night colors** | 0 | Verified live |

---

*Last verified: December 2026*
*Documentation suite: AGENTS.md + PROJECT_CONTEXT.md + ARCHITECTURE.md + DEVELOPMENT.md + CHANGELOG.md + KNOWN_ISSUES.md*