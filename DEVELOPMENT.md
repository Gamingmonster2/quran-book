# DEVELOPMENT.md - Local Development Guide

## Getting Started

### Prerequisites
- Node.js (v18+ recommended)
- npm (comes with Node)
- Cloudflare Wrangler CLI (for deployments)
- Git (for version control)

### Initial Setup

1. **Clone the repository**
   ```bash
   git clone <repo-url>
   cd quranbook.org
   ```

2. **Install dependencies**
   ```bash
   npm install
   # Installs: fast-xml-parser, undici (and their deps)
   ```

3. **Verify node version**
   ```bash
   node --version
   # Should be v18+ (some scripts use modern features)
   ```

## Available Scripts

### `npm run build` (Main Build)
```bash
npm run build
# Runs: node scripts/build.mjs
# Output: "Built 2144 URLs, posts=1000, pages=11"
# Produces: dist/ folder with all static files
```

**What it does:**
- Reads `data/quranbook/raw/wp/posts.json` (862 original posts)
- Reads `data/upstream-quran/` (Quran data from upstream repos)
- Reads `data/quranbook/inventory/url-contract.json` (route map)
- Generates 2144 static HTML pages
- Optimizes CSS/JS
- Generates sitemap, robots.txt, `/llms.txt`
- Writes `dist/local-preview.html` (self-contained offline preview)

**Verify build succeeded** by checking:
- `dist/` contains expected files
- No errors in console output
- `dist/local-preview.html` opens in browser

### `npx wrangler pages dev dist` (Local Preview)
```bash
npx wrangler pages dev dist --project-name quranbook-org
# Starts local development server
# Visited at: http://localhost:8787 (or similar)
# Deploys to: https://quranbook-org.pages.dev (preview URL)
```

**Note**: Requires Wrangler auth (`wrangler whoami` should show your email)

### `node scripts/pull-upstream-quran.mjs` (Fetch Quran Data)
```bash
node scripts/pull-upstream-quran.mjs
# Produces: data/upstream-quran/
# Files: meta.json, surahs/{1..114}.json, pages/{1..604}.json,
#        tajweed/{1..114}.json, uthmani/{1..114}.json
# Size: ~948 files, ~19.64MB
```

**Output location**: `data/upstream-quran/` (NOT committed to git originally,
but needed for build)

### `node scripts/make-local-preview.mjs` (Self-Contained Preview)
```bash
node scripts/make-local-preview.mjs
# Creates: dist/local-preview.html
# This is a fully self-contained HTML file with inlined CSS/JS
# Opens: file:///C:/httpsquranbook.org/dist/local-preview.html
```

**Use case**: Offline testing, no Cloudflare account needed, quick preview

## Local Workflow

### Typical Development Cycle

1. **Make changes** to source files:
   - `src/template.html` - HTML structure/templates
   - `assets/css/style.css` - Layout/colors
   - `assets/css/media.css` - Media embeds
   - `assets/js/mushaf.js` - Mushaf reader logic
   - `assets/js/enhancements.js` - Theme/controls
   - `scripts/build.mjs` - Build logic (rarely needed)
   - `data/quranbook/inventory/url-contract.json` - Routes (critical)

2. **Run build to verify**
   ```bash
   npm run build
   # Fix any errors before proceeding
   ```

3. **Test locally**
   ```bash
   npx wrangler pages dev dist --project-name quranbook-org
   # Or open dist/local-preview.html in any browser
   ```

4. **Verify key functionality**:
   - Theme switch (light/dark)
   - Font rendering (Cairo body, Amiri headings, Amiri Quran ayahs)
   - Library chip filtering
   - Surah page navigation
   - Audio players work
   - Mobile viewport (390px)

5. **Deploy with approval**
   ```bash
   # Only after user approval:
   npx wrangler pages deploy dist --project-name quranbook-org --branch main
   ```

## Adding New Features

### Adding a New Page Route
1. **Validate against URL contract**:
   - Check `data/quranbook/inventory/url-contract.json`
   - Ensure new route doesn't conflict with existing entries
   - Add entry if genuinely new (not replacing original)

2. **Update `src/template.html`** if needed:
   - Add page-specific meta tags
   - Add page-specific CSS/JS imports

3. **Update `scripts/build.mjs`**:
   - Add route rendering logic in `renderQuranicLibrary()` or relevant section
   - Ensure `url-contract.json` entry matches

4. **Run `npm run build`** and verify

### Adding a New Edition (Quran Translation)
1. **Add edition data** to upstream Quran pull:
   - `scripts/pull-upstream-quran.mjs` handles 11 editions
   - If new edition, add to the fetch logic

2. **Update library index** if needed:
   - `library-index.json` structure: `{type, items...}`
   - Translation edition would add to `translation` count (currently 31)

3. **Test build** (`npm run build`)

### Adding a New Reciter
1. **Audio files** from `everyayah.com`:
   - Folder structure: `https://everyayah.com/data/{ReciterFolder}/{SSSAAA}.mp3`
   - 4 reciters already configured (Alafasy, Husary, Abdul_Basit, Ghamadi)

2. **Add reciter post** in blog section:
   - Follow existing pattern for reciter-group posts (20 already exist)
   - Circular avatar + native audio player

3. **Update any reference lists** in the codebase

## Code Patterns to Follow

### CSS Pattern (Variables + Theme)
```css
:root{
  --bg:#f0f0f0;    /* Day */
  --text:#1a1a19;  /* Dark gray on light */
}
html[data-theme="dark"]{
  --bg:#161616;    /* Night */
  --text:#dcdcd9;  /* Light gray on dark */
}
```

### JS Pattern (State Management)
```javascript
// State object stored in mushaf.js
const state = {
  font: 34,           // font size in px
  tajweed: true,      // Tajweed on/off
  tafsir: false,      // Tafsir show/hide
  translation: false, // Translation show/hide
  trLang: 0,          // Translation language index
  reciter: 'alafasy'  // Current reciter
};
```

### Theme Toggle Pattern
```html
<button class="theme-btn" data-set-theme="light" aria-pressed="false">☀︎</button>
<button class="theme-btn" data-set-theme="dark" aria-pressed="false">☾</button>

<script>
// Simple theme toggle
document.querySelectorAll('.theme-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const theme = btn.dataset.setTheme;
    document.documentElement.setAttribute('data-theme', theme);
    // Update ARIA state
    btn.setAttribute('aria-pressed', btn === document.querySelector(`[data-set-theme="${theme}"]`));
    // Save to localStorage
    localStorage.setItem('qb-theme', theme);
  });
});
// On load:
const saved = localStorage.getItem('qb-theme');
if (saved) document.documentElement.setAttribute('data-theme', saved);
</script>
```

### Library Chip Pattern
```html
<!-- Chip in library -->
<button class="lib-chip" data-filter="mushaf">المصحف</button>

<script>
// Chip filtering
document.querySelectorAll('.lib-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    const filter = chip.dataset.filter;
    // Update active state
    document.querySelectorAll('.lib-chip').forEach(c => c.classList.remove('is-active'));
    chip.classList.add('is-active');
    // Filter library items
    filterLibraryItems(filter);
  });
});
</script>
```

## Testing checklist Before Commit

- [ ] `npm run build` completes successfully
- [ ] `dist/local-preview.html` opens without errors
- [ ] Theme toggles light/dark correctly
- [ ] Cairo font renders for body text (not Tajawal)
- [ ] Amiri Quran renders for ayah text
- [ ] No white (#fff) surfaces in day mode
- [ ] No green/blue/orange in night mode
- [ ] Library chips work: `الكل`, `المصحف`, `التفسير`, `الترجمات`, `ملفات PDF`
- [ ] `الصور` chip is ABSENT (deleted)
- [ ] Surah pages have approved breadcrumb: `الرئيسية > المقالات > المصحف مكتوب كامل > ...`
- [ ] Mobile viewport (390px) has no overflow
- [ ] 0 console errors in browser devtools
- [ ] Audio players work on surah pages
- [ ] Bilingual toggle (AR/EN) works on About/Contact
- [ ] Contact form submits without errors
- [ ] All links resolve (check URL contract)

## Common Pitfalls

### 1. Introducing White (#fff) in Day Palette
- **Symptom**: Page looks bright white, breaks the "no white" constraint
- **Fix**: Check all `--bg`, `--card`, `--bg-elev` variables are from approved gray palette
- **Approved day colors**: `#eceae6`, `#e4e2de`, `#f0f0ec`, `#f2f0ec` (light grays only)

### 2. Using Tajawal Instead of Cairo
- **Symptom**: Text appears lighter/weaker, line-height feels too open
- **Fix**: Ensure `--font-ui: "Cairo",...` not `"Tajawal",...`
- **Why Cairo**: Heavier strokes, more legible at small sizes, matches kitab.ly/qurancomplex.ly

### 3. Forgetting to Reduce Line-Height
- **Symptom**: Text feels airy/less readable than original design
- **Fix**: Ensure `line-height: 1.7` (not 1.9) in body and most textual elements
- **Changed from**: 1.9 → 1.7 as part of the font upgrade

### 4. Missing URL Contract Entry
- **Symptom**: New page 404s or redirects to wrong place
- **Fix**: Always add entry to `data/quranbook/inventory/url-contract.json` first
- **Authoritative**: That file is the source of truth for all routes

### 5. Deploying Without Approval
- **Symptom**: Changes go live without user confirmation
- **Fix**: Always ask user before `npx wrangler pages deploy`
- **Current live**: `https://34fe0b9b.quranbook-org.pages.dev`

### 6. Library Chip Order Violation
- **Symptom**: Chips in wrong order, `الصور` still present, `السور` as separate chip
- **Fix**: Review library chips against approved order:
  `الكل ← المصحف ← التفسير ← الترجمات ← ملفات PDF`
- **Deletions**: `al-Ṣūr` not separate chip (surah+audio under `al-Kull`)

### 7. Breaking the Breadcrumb on Surah Pages
- **Symptom**: Breadcrumb doesn't match: `الرئيسية > المقالات > المصحف مكتوب كامل > ...`
- **Fix**: Verify surah page breadcrumb structure matches approved pattern
- **This is user-approved UX, do not change without asking**

### 8. Contact Form Breaking
- **Symptom**: Form submission returns error or doesn't submit
- **Fix**: Check `functions/api/contact.js` - must remain Cloudflare form-friendly
- **Do not change endpoint or auth pattern without asking**

## Git Workflow

### Standard Commit Pattern
```bash
# 1. Make changes to files
# 2. Stage all modified files
git add assets/css/style.css assets/css/media.css functions/api/contact.js src/template.html

# 3. Commit with descriptive message
git commit -m "chore: font upgrade Cairo + Amiri + Amiri Quran, palette adjustments, line-height 1.7"

# 4. Push to origin
git push origin main

# 5. Deploy (with approval):
# npx wrangler pages deploy dist --project-name quranbook-org --branch main
```

### Commit Message Conventional Format
- `feat:` new feature
- `fix:` bug fix
- `chore:` cleanup, font/palette changes, build improvements
- `doc:` documentation updates
- `style:` formatting changes (no functional impact)
- `refactor:` internal restructuring without behavior change
- `test:` adding tests

### Branching
- `main` = production-ready (deployed to Cloudflare Pages)
- Feature branches created from `main`, merged back via PR
- No direct commits to `main` without review + approval

## Environment Variables

### Required (for build/deploy)
None hardcoded in source. The project uses:

1. **Google Fonts** - loaded from public CDN, no env var needed
2. **Cloudflare Wrangler** - authenticated via `wrangler whoami`, no token env var needed in this repo
3. **Wrangler CLI** - `CLOUDFLARE_API_TOKEN` may be set system-wide, not in repo

### Never Commit
- `.env` files
- API keys
- Database credentials
- Personal tokens

## Deployment Checklist (Requires User Approval)

- [ ] `npm run build` succeeded (no errors)
- [ ] All tested locally (see testing checklist above)
- [ ] Changes are minimal and well-understood
- [ ] No secrets or credentials exposed
- [ ] User explicitly approves deployment
- [ ] Run: `npx wrangler pages deploy dist --project-name quranbook-org --branch main`
- [ ] Verify live URL: `https://<subdomain>.quranbook-org.pages.dev`
- [ ] Post-deployment: verify key pages (home, surah, library, contact)

---

*Last updated: December 2026*
*Development workflow follows approved design decisions from Dec 2026 font/palette upgrade*