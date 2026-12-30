# ARCHITECTURE.md - System Architecture

## Overall Architecture

**Static Site Generation** - The entire site is generated as static HTML/CSS/JS at build time, then deployed to Cloudflare Pages. There is no database, no runtime code, and no server-side processing after deployment.

### Layers

```
1. Build Script (scripts/build.mjs)  →  Static Dist
2. Dist/                           →  Cloudflare Pages
3. Pages Functions/                →  API endpoints (currently: contact form)
4. CDN                             →  Global edge network (Cloudflare)
```

## Frontend Architecture

### HTML Structure (`src/template.html`)
- Standard HTML5 with `lang="ar"` and `dir="rtl"`
- Dynamic title/description via Mustache-like placeholders: `{{TITLE}}`, `{{DESCRIPTION}}`, `{{CANONICAL}}`
- Google Fonts preconnect + stylesheet load
- Open Graph and Twitter Card meta tags
- `data-theme="light"` attribute on `<html>` for theme switching
- `<script>` for localStorage theme persistence
- `{{EXTRA_HEAD}}` for page-specific head additions
- `{{JSON_LD}}` for structured data (Schema.org)
- `{{OG_IMAGE}}` and `{{TW_IMAGE}}` for social sharing images

### CSS Architecture (`assets/css/style.css` + `media.css`)

#### `style.css` (Main Layout/Theme)
- **CSS Variables** for day/night palette, fonts, colors
- Two theme roots: `:root` (light) and `html[data-theme="dark"]` (night)
- **Accent choices**: neutral gray tones only (graphite/steel/charcoal)
- **No JavaScript-dependent colors** - all colors via CSS variables
- Mobile-first media queries at 520px, 640px, 720px, 980px, 800px

#### `media.css` (Media Embeds)
- Video, TVQuran audio, YouTube galleries
- Neutral gray day / black-and-white night
- Mobile-responsive embeds
- Works with the same palette variables

### JavaScript Architecture (`assets/js/mushaf.js` + `enhancements.js`)

#### `mushaf.js` - Mushaf Reader Core
- **State management**: font size, Tajweed on/off, tafsir, translation, reciter
- **Font size**: configurable 22-54px (default 34px for Al-Fatiha)
- **Tajweed CSS**: neutral luminance ramp (no hues in night mode)
- **Ayah rendering**: each ayah as flex item with bordered container
- **Font controls**: `أ−`/`أ+` buttons adjust `--m-font` CSS variable
- **Page jump**: navigate to pages 1-604
- **Surah list**: 114 surahs in side drawer with search
- **Audio**: native HTML5 audio player with everyayah.com URLs
- **Search**: diacritic-insensitive (search "الناس" → matches 114 surahs)
- **Settings drawer**: Tajweed/tafsir/translation/reciter controls

#### `enhancements.js` - Theme & Controls
- **Theme toggle**: light ↔ dark via button + localStorage
- **Accent dots**: graphite/steel/charcoal (CSS variable `data-accent`)
- **Library filters**: search, language toggle, chip filtering
- **Font scale**: responsive adjustment via `--q-ar-size`
- **Font alt toggle**: switch between Amiri and Noto Naskh Arabic

### Page Types

1. **Homepage** (`/`) - Hero section, quick stats, featured content, ecosystem links
2. **Surah Pages** (`/sorah/{n}` or `/%D8%B3%D9%88%D8%B1-%D8%A7%D9%84%D8%A8%D9%82%D8%B1%D8%A9/` individual surah)
3. **Mushaf Reader** - Fullscreen Quran reader with Uthmani text
4. **Library** (`/the-quranic-library/`) - Chip-filtered collection of PDFs, tafsir, translations, surahs
5. **Blog** (`/blog/`) - Compact pagination, sort/filter, derived articles
6. **About** - Bilingual (AR/EN), team, values
7. **Contact** - Bilingual form, location info
8. **404 Page** - Custom error page

### Cloudflare Pages Functions (`functions/api/`)

Currently only one function:
- `functions/api/contact.js` - Contact form submission handler
- POST endpoint that returns success/error JSON
- Uses Cloudflare's form-friendly API (no CAPTCHA)
- Bilingual support (AR/EN)

## Data Flow

### Build Time (`npm run build`)
1. `scripts/build.mjs` reads:
   - `data/quranbook/raw/wp/posts.json` (original WP content)
   - `data/upstream-quran/` (Quran data from upstream repos)
   - `data/quranbook/inventory/url-contract.json` (route map)
2. Generates `dist/` with:
   - Static HTML for all 2144 URLs
   - Inlined critical CSS
   - Asset hashing for cache busting
   - Sitemap generation
   - robots.txt
   - `/llms.txt`

### Runtime (Browser)
1. User navigates to any URL
2. Cloudflare Pages serves pre-built HTML from CDN
3. Client-side JS hydrates the page
4. Theme switching toggles `data-theme` attribute
5. Font loading via Google Fonts preloaded

### API Calls (Runtime)
- Only `POST /api/contact` for form submissions
- All Quran data is pre-built into static pages at deploy time
- No runtime API calls for ayah/audio lookup

## Key Design Decisions

### 1. Static-First (No Runtime DB)
- All 2144 pages generated at `npm run build` time
- Zero database queries at runtime
- Faster CDN delivery, lower costs, better security
- Trade-off: Content updates require rebuild

### 2. URL Contract as Authority
- `data/quranbook/inventory/url-contract.json` defines every route
- Prevents URL drift from original WordPress site
- All redirects preserved exactly as original
- New routes must be validated against this contract

### 3. Palette as CSS Variables
- Day/night colors defined as `:root` variables
- Switching themes = toggling `data-html` attribute
- Zero layout shift on theme change
- Enables dark mode without JavaScript color calculations

### 4. Font Pairing Rationale
- **Cairo** for body: heavier strokes than Tajawal, matches kitab.ly/qurancomplex.ly
- **Amiri** for headings: classic Quranic serif, high legibility
- **Amiri Quran** for ayat: dedicated Quranic subset with Tajweed coloring
- All from Google Fonts, preloaded for best performance
- Subsets loaded: only Arabic characters needed

### 5. Library Chip Architecture
- 5 chips: `الكل`, `المصحف`, `التفسير`, `الترجمات`, `ملفات PDF`
- `الصور` chip deleted + all image items removed
- `السور` not separate chip - surah articles with audio stay under `الคล`
- 265 surah items merge into `المصحف` chip
- Library index: 455 total items (surah: 265, pdf: 158, tafsir: 1, translation: 31)

### 6. Mushaf UX Direct Opening
- Opens on Al-Fatiha immediately (no splash/intro)
- Large clear Uthmani (~34px) with colored Tajweed
- Side drawer for navigation, not prominent by default
- Settings (`⚙`) accessible but collapsed by default
- No long intro or developer tabs

### 7. AEO/GEO Structured Data
- Every page has: `Article`, `BreadcrumbList`, `FAQPage` (where applicable)
- `roboots.txt` with directives
- `/llms.txt` for LLM metadata
- Optimized for answer engines and geographic targeting

### 8. Bilingual Architecture (AR/EN)
- `data-theme` can be `ar` or `en` independent of light/dark
- `AR | EN` toggle in About/Contact pages
- All content duplicated in both languages
- Direction: RTL for Arabic, LTR for English

## Integration Points

### External Services (Pre-Build Only)
| Service | Usage |
|---------|-------|
| `api.alquran.cloud` | Quran data pulled during build (`scripts/pull-upstream-quran.mjs`) |
| `everyayah.com` | MP3 URLs generated during build |
| `github.com/cpfair/quran-tajweed` | Tajweed rules + annotated text |
| `quran-articles-audio-generator.ai.studio/` | Watermarked images for featured content |
| `cloudflare.com` | Pages hosting + Pages Functions |

### No Runtime Dependencies
- No external API calls in browser
- No third-party widgets (except Google Fonts)
- No social media embeds that require JS
- No chat/widgets/live chat

## Caching Strategy

### Cloudflare CDN
- All assets cached at edge globally
- HTML: short TTL (rebuild on content changes)
- CSS/JS: long TTL (hash-based filenames)
- Images: medium TTL
- `/llms.txt`: cached permanently (static)

### Local Storage
- User theme preference (`localStorage.getItem('qb-theme')`)
- Font size preference (`localStorage.getItem('qb-q-font-scale')`)
- Font selection (`localStorage.getItem('qb-q-font')`)

## Error Handling

### 404 Pages
- Custom 404 page in `dist/`
- Maintains site theme/color palette
- Navigation links to homepage/library

### Build Failures
- `npm run build` outputs error details
- Check `scripts/build.mjs` for logic errors
- Verify `data/quranbook/inventory/url-contract.json` consistency

### Runtime JS Errors
- All scripts wrapped in try-catch where possible
- Critical paths (mushaf reader) have fallback states
- Console errors monitored during QA (currently 0)

## Security Model

### No Secrets in Code
- No API keys, tokens, or credentials in source
- Contact form uses Cloudflare's native form handling
- Google Fonts loaded from default domain (no custom domain needed)

### Content Security
- CSP-friendly: no inline scripts beyond what's needed
- All meta tags controlled via build output
- No user-generated content displayed without sanitization

### Data Privacy
- No analytics by default (privacy-first)
- No tracking pixels
- Contact form only stores submissions temporarily (for spam filtering)

## Performance Targets

### Core Web Vitals (Estimated)
- **LCP**: < 2.5s (hero image + initial text)
- **FID**: < 100ms (static site, minimal JS)
- **CLS**: < 0.1 (no dynamic content insertion)
- **TTI**: < 3s (fully hydrated)

### Asset Sizes (Post-Upgrade)
- CSS: ~26KB (style.css) + ~34KB (media.css) - optimized
- Fonts: Amiri ~106KB (400+700), Amiri Quran ~44.6KB, Cairo ~30.2KB (400+700)
- Total HTML per page: ~15-40KB (compressed)
- Total dist/: ~130MB (all 2144 pages + assets)

### Mobile Performance
- 390px width tested, no overflow
- 0 console errors on mobile viewports
- Touch-friendly targets (min 44px tap areas)
- Native audio players (no Flash, no third-party)

---

*Last architectural review: December 2026*
*Architecture committed with font/palette upgrade (Cairo + Amiri + Amiri Quran)*