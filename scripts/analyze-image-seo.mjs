#!/usr/bin/env node
/**
 * analyze-image-seo.mjs
 *
 * READ-ONLY image-SEO analysis for the quranbook.org rebuild.
 *
 * Inputs (all local):
 *   data/quranbook/raw/post-sitemap.xml        Yoast post sitemap (contains <image:image>)
 *   data/quranbook/raw/wp/media.json           WordPress media library (alt_text, source_url)
 *   data/quranbook/raw/wp/posts.json           WordPress posts (title, content, featured_media)
 *   data/quranbook/raw/wp/pages.json           WordPress pages (fallback for non-post URLs)
 *   data/quranbook/inventory/url-contract.json old -> new URL mapping
 *   public/wp-content/uploads/                downloaded legacy image files
 *   dist/                                     current static build (optional evidence)
 *
 * Outputs (the only files this script writes):
 *   data/quranbook/inventory/image-seo-report.json
 *   data/quranbook/inventory/image-seo-report.md
 *
 * Usage: node scripts/analyze-image-seo.mjs
 *
 * Image dimensions are read with Python + Pillow (already available); if that
 * fails the report is still produced with width/height = null.
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = (...parts) => path.join(ROOT, ...parts);

const SITEMAP = P('data/quranbook/raw/post-sitemap.xml');
const MEDIA = P('data/quranbook/raw/wp/media.json');
const POSTS = P('data/quranbook/raw/wp/posts.json');
const PAGES = P('data/quranbook/raw/wp/pages.json');
const CONTRACT = P('data/quranbook/inventory/url-contract.json');
const UPLOADS = P('public/wp-content/uploads');
const DIST = P('dist');

const OUT_JSON = P('data/quranbook/inventory/image-seo-report.json');
const OUT_MD = P('data/quranbook/inventory/image-seo-report.md');

const THIN_TEXT_CHARS = 200; // below this the article counts as thin
const RICH_TEXT_CHARS = 800;

// ---------------------------------------------------------------------------
// small helpers
// ---------------------------------------------------------------------------

const readText = (file) => fs.readFileSync(file, 'utf8');

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function decodeXml(value) {
  return String(value ?? '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

const NAMED_ENTITIES = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  hellip: '…', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘',
  ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', copy: '©',
};

function decodeEntities(value) {
  return String(value ?? '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, name) => NAMED_ENTITIES[name.toLowerCase()] ?? m);
}

/** HTML -> plain text (drops <script>/<style> bodies). */
function htmlToText(html) {
  const noCode = String(html ?? '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ');
  return decodeEntities(noCode.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value; // malformed % sequence - keep raw
  }
}

/** Canonical key for comparing URLs: host + decoded pathname (no trailing-slash fiddling). */
function urlKey(value) {
  const raw = String(value ?? '').trim();
  try {
    const u = new URL(raw);
    return `${u.host.toLowerCase()}${safeDecode(u.pathname).replace(/\/{2,}/g, '/')}`;
  } catch {
    return safeDecode(raw);
  }
}

/** Canonical key for page paths ("/foo/" style). */
function pathKey(value) {
  const raw = String(value ?? '').trim();
  try {
    return safeDecode(new URL(raw, 'https://quranbook.org').pathname).replace(/\/{2,}/g, '/');
  } catch {
    return safeDecode(raw);
  }
}

function uploadsRelativePath(imageUrl) {
  const u = new URL(imageUrl);
  const decoded = safeDecode(u.pathname);
  const marker = '/wp-content/uploads/';
  const at = decoded.indexOf(marker);
  return at === -1 ? null : decoded.slice(at + marker.length);
}

const pad = (n) => String(n).padStart(2, '0');

// ---------------------------------------------------------------------------
// 1. parse the Yoast image sitemap
// ---------------------------------------------------------------------------

function parseSitemap(xml) {
  const pages = [];
  for (const match of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const block = match[1];
    const loc = decodeXml((block.match(/<loc>([\s\S]*?)<\/loc>/) || [])[1]).trim();
    if (!loc) continue;
    const lastmod = decodeXml((block.match(/<lastmod>([\s\S]*?)<\/lastmod>/) || [])[1]).trim() || null;
    const images = [];
    for (const img of block.matchAll(/<image:image>([\s\S]*?)<\/image:image>/g)) {
      const body = img[1];
      const url = decodeXml((body.match(/<image:loc>([\s\S]*?)<\/image:loc>/) || [])[1]).trim();
      if (!url) continue;
      images.push({
        url,
        title: decodeXml((body.match(/<image:title>([\s\S]*?)<\/image:title>/) || [])[1]).trim() || null,
        caption: decodeXml((body.match(/<image:caption>([\s\S]*?)<\/image:caption>/) || [])[1]).trim() || null,
      });
    }
    pages.push({ pageUrl: loc, lastmod, images });
  }
  return pages;
}

// ---------------------------------------------------------------------------
// 2. WordPress exports
// ---------------------------------------------------------------------------

function indexMedia(mediaList) {
  const byUrl = new Map();
  const byId = new Map();
  for (const item of mediaList) {
    byId.set(item.id, item);
    if (!item.source_url) continue;
    const key = urlKey(item.source_url);
    if (!byUrl.has(key)) byUrl.set(key, []);
    byUrl.get(key).push(item);
  }
  return { byUrl, byId };
}

/** Pull <img> src/alt pairs out of rendered WordPress content. */
function extractContentImages(html) {
  const list = [];
  for (const tag of String(html ?? '').matchAll(/<img\b[^>]*>/gi)) {
    const src = (tag[0].match(/\bsrc\s*=\s*["']([^"']+)["']/i) || [])[1];
    if (!src) continue;
    const alt = (tag[0].match(/\balt\s*=\s*["']([^"']*)["']/i) || [])[1];
    list.push({ src: decodeEntities(src), alt: alt == null ? null : decodeEntities(alt).trim() });
  }
  return list;
}

const stem = (url) => {
  const base = safeDecode(String(url).split('?')[0].split('#')[0].split('/').pop() || '');
  return base
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/-\d+x\d+$/, '')
    .replace(/-scaled$/, '')
    .toLowerCase();
};

function indexArticles(posts, pages, mediaIndex) {
  const byPath = new Map();
  for (const item of [...posts, ...pages]) {
    if (!item?.link) continue;
    const key = pathKey(item.link);
    const content = item.content?.rendered ?? '';
    const contentImages = extractContentImages(content);
    const firstImg = contentImages.find((img) => img.src) ?? null;
    const featured = item.featured_media ? mediaIndex.byId.get(item.featured_media) : null;
    byPath.set(key, {
      id: item.id,
      type: item.type,
      link: item.link,
      title: decodeEntities(item.title?.rendered ?? '').trim(),
      textLength: htmlToText(content).length,
      contentImages,
      firstImageUrl: firstImg?.src ?? null,
      featuredMediaUrl: featured?.source_url ?? null,
    });
  }
  return byPath;
}

// ---------------------------------------------------------------------------
// 3. dimensions via Python + Pillow (single process, UTF-8 over stdin/stdout)
// ---------------------------------------------------------------------------

const PY_DIMS = [
  'import sys, json',
  'from PIL import Image',
  'paths = json.loads(sys.stdin.buffer.read().decode("utf-8"))',
  'out = {}',
  'for p in paths:',
  '    try:',
  '        with Image.open(p) as im:',
  '            out[p] = [int(im.width), int(im.height)]',
  '    except Exception:',
  '        out[p] = None',
  'sys.stdout.buffer.write(json.dumps(out, ensure_ascii=True).encode("ascii"))',
].join('\n');

function measureDimensions(relativePaths) {
  if (!relativePaths.length) return {};
  for (const cmd of ['python', 'py']) {
    const res = spawnSync(cmd, ['-c', PY_DIMS], {
      cwd: ROOT,
      input: JSON.stringify(relativePaths),
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true,
    });
    if (res.error || res.status !== 0 || !res.stdout) continue;
    try {
      return JSON.parse(res.stdout);
    } catch {
      /* try the next launcher */
    }
  }
  return {};
}

// ---------------------------------------------------------------------------
// 4. quality signals
// ---------------------------------------------------------------------------

function altQuality(alt) {
  const value = String(alt ?? '').trim();
  if (!value) return 'missing';
  if (/\.[a-z0-9]{2,4}$/i.test(value)) return 'weak'; // looks like a filename
  if (value.length < 8) return 'weak';
  if (/^(image|img|photo|picture|download|unnamed)\b/i.test(value)) return 'weak';
  if (/[\u0600-\u06FF]/.test(value) && value.length >= 10) return 'good';
  return 'ok';
}

function titleQuality(title) {
  const value = String(title ?? '').trim();
  if (!value) return 'missing';
  if (value.length < 3 || !/[\p{L}]/u.test(value)) return 'weak';
  return 'ok';
}

function priorityLevel(score, isThin) {
  let level = score >= 11 ? 'high' : score >= 7 ? 'medium' : 'low';
  // A thin article cannot be "high": the page needs content work first.
  if (isThin && level === 'high') level = 'medium';
  return level;
}

// ---------------------------------------------------------------------------
// 5. main
// ---------------------------------------------------------------------------

function main() {
  const sitemapPages = parseSitemap(readText(SITEMAP));
  const mediaList = readJson(MEDIA);
  const posts = readJson(POSTS);
  const pages = fs.existsSync(PAGES) ? readJson(PAGES) : [];
  const contract = readJson(CONTRACT);

  const mediaIndex = indexMedia(mediaList);
  const articles = indexArticles(posts, pages, mediaIndex);

  const contractByPath = new Map();
  for (const entry of contract) contractByPath.set(pathKey(entry.old_path || entry.old_url), entry);

  // --- flatten sitemap into distinct (page, image) pairs -------------------
  const pairs = [];
  const pairIndex = new Map(); // pageKey|imageKey -> pair object
  const imageUsage = new Map(); // imageKey -> number of distinct pages
  let imageBlocks = 0;
  let duplicateBlocks = 0;

  for (const page of sitemapPages) {
    const seenOnPage = new Set();
    let position = 0;
    for (const image of page.images) {
      imageBlocks++;
      const imgKey = urlKey(image.url);
      if (seenOnPage.has(imgKey)) {
        duplicateBlocks++;
        const existing = pairIndex.get(`${urlKey(page.pageUrl)}|${imgKey}`);
        if (existing) existing.occurrences++;
        continue;
      }
      seenOnPage.add(imgKey);
      position++;
      const pair = {
        pageUrl: page.pageUrl,
        pageKey: urlKey(page.pageUrl),
        pathKey: pathKey(page.pageUrl),
        imageUrl: image.url,
        imageKey: imgKey,
        sitemapTitle: image.title,
        sitemapCaption: image.caption,
        positionOnPage: position,
        occurrences: 1,
      };
      pairs.push(pair);
      pairIndex.set(`${pair.pageKey}|${imgKey}`, pair);
      imageUsage.set(imgKey, (imageUsage.get(imgKey) || 0) + 1);
    }
  }

  // --- local files ---------------------------------------------------------
  const uniqueImageUrls = new Map(); // imageKey -> first URL seen
  for (const pair of pairs) if (!uniqueImageUrls.has(pair.imageKey)) uniqueImageUrls.set(pair.imageKey, pair.imageUrl);

  const fileInfo = new Map(); // imageKey -> { localPath, exists, bytes }
  for (const [key, url] of uniqueImageUrls) {
    const rel = uploadsRelativePath(url);
    const localPath = rel == null ? null : `public/wp-content/uploads/${rel}`;
    let exists = false;
    let bytes = null;
    if (localPath) {
      const abs = P(localPath);
      if (fs.existsSync(abs)) {
        exists = true;
        bytes = fs.statSync(abs).size;
      }
    }
    fileInfo.set(key, { localPath, exists, bytes });
  }

  // dimensions for every existing file (one Python process)
  const existingPaths = [...new Set([...fileInfo.values()].filter((f) => f.exists).map((f) => f.localPath))];
  const dims = measureDimensions(existingPaths);

  // --- per-pair report objects ---------------------------------------------
  const images = pairs.map((pair) => {
    const file = fileInfo.get(pair.imageKey);
    const dim = file?.exists ? dims[file.localPath] ?? null : null;
    const width = Array.isArray(dim) ? dim[0] : null;
    const height = Array.isArray(dim) ? dim[1] : null;

    const article = articles.get(pair.pathKey) ?? null;
    const contractEntry = contractByPath.get(pair.pathKey) ?? null;
    const newPath = contractEntry?.new_path ?? null;

    const mediaItems = mediaIndex.byUrl.get(pair.imageKey) ?? [];
    const media = mediaItems[0] ?? null;
    const mediaAlt = String(media?.alt_text ?? '').trim() || null;
    const mediaTitle = decodeEntities(media?.title?.rendered ?? '').trim() || null;

    const contentMatch = article?.contentImages.find((img) => urlKey(img.src) === pair.imageKey)
      ?? article?.contentImages.find((img) => stem(img.src) === stem(pair.imageUrl));
    const contentAlt = String(contentMatch?.alt ?? '').trim() || null;

    const altText = mediaAlt ?? contentAlt ?? pair.sitemapTitle ?? null;
    const altSource = mediaAlt ? 'media.json' : contentAlt ? 'content <img alt>' : pair.sitemapTitle ? 'sitemap' : null;
    const altQ = altQuality(altText);

    const isFeatured = Boolean(article?.featuredMediaUrl) && urlKey(article.featuredMediaUrl) === pair.imageKey;
    const isFirstImage = Boolean(article?.firstImageUrl)
      && (urlKey(article.firstImageUrl) === pair.imageKey || stem(article.firstImageUrl) === stem(pair.imageUrl));
    const isThin = article ? article.textLength < THIN_TEXT_CHARS : null;
    const titleQ = titleQuality(article?.title);

    const builtPageExists =
      newPath && fs.existsSync(P(path.join('dist', safeDecode(newPath).replace(/^\/+/, ''), 'index.html')));

    // --- priority score -----------------------------------------------------
    let score = 0;
    const reasons = [];
    if (file?.exists) { score += 3; reasons.push('file exists locally'); }
    else { score -= 2; reasons.push('file missing locally'); }
    if (article) { score += 1; reasons.push('article found'); } else reasons.push('article not found');
    if (article && !isThin) { score += 2; reasons.push('article has body'); } else if (article) reasons.push('thin article');
    if (article && article.textLength >= RICH_TEXT_CHARS) { score += 1; reasons.push('rich article'); }
    if (titleQ === 'ok') { score += 1; reasons.push('real title'); }
    if (isFeatured || isFirstImage) { score += 2; reasons.push(isFeatured ? 'featured image' : 'first image in article'); }
    if (altQ === 'good' || altQ === 'ok') { score += 1; reasons.push('has alt text'); }
    if (width && width >= 600) { score += 1; reasons.push('large image'); }
    if ((imageUsage.get(pair.imageKey) || 0) > 1) { score -= 1; reasons.push('shared across pages'); }

    const priority = priorityLevel(score, isThin === true);

    return {
      pageUrl: pair.pageUrl,
      newPath,
      contractStatus: contractEntry?.status ?? null,
      imageUrl: pair.imageUrl,
      localPath: file?.localPath ?? null,
      exists: Boolean(file?.exists),
      validImage: Boolean(file?.exists && width != null),
      bytes: file?.bytes ?? null,
      width,
      height,
      title: pair.sitemapTitle,
      caption: pair.sitemapCaption,
      mediaTitle,
      altText,
      altSource,
      altQuality: altQ,
      contentAlt,
      mediaAlt,
      articleTitle: article?.title ?? null,
      articleTitleQuality: titleQ,
      articleFound: Boolean(article),
      articleTextLength: article?.textLength ?? null,
      articleIsThin: isThin,
      articleImageCount: pairs.filter((p) => p.pathKey === pair.pathKey).length,
      isFeaturedImage: isFeatured,
      isFirstImage,
      positionOnPage: pair.positionOnPage,
      sitemapOccurrences: pair.occurrences,
      pagesUsingImage: imageUsage.get(pair.imageKey) || 1,
      distPageExists: Boolean(builtPageExists),
      priority,
      priorityScore: score,
      priorityReasons: reasons,
    };
  });

  // --- summary -------------------------------------------------------------
  const uniqueKeys = [...uniqueImageUrls.keys()];
  const missingUnique = uniqueKeys
    .filter((k) => !fileInfo.get(k).exists)
    .map((k) => ({ imageUrl: uniqueImageUrls.get(k), localPath: fileInfo.get(k).localPath }));

  const pairsExisting = images.filter((i) => i.exists).length;
  const invalidImages = uniqueKeys
    .filter((k) => fileInfo.get(k).exists && dims[fileInfo.get(k).localPath] == null)
    .map((k) => ({ imageUrl: uniqueImageUrls.get(k), localPath: fileInfo.get(k).localPath, bytes: fileInfo.get(k).bytes }));
  const articlesWithImages = new Set(images.map((i) => i.pageUrl)).size;
  const articleMap = new Map();
  for (const img of images) {
    if (!articleMap.has(img.pageUrl)) {
      articleMap.set(img.pageUrl, {
        pageUrl: img.pageUrl,
        newPath: img.newPath,
        title: img.articleTitle,
        thin: img.articleIsThin,
        textLength: img.articleTextLength,
        images: 0,
        existing: 0,
        withAlt: 0,
        bestPriority: 'low',
        bestScore: -Infinity,
        distPageExists: img.distPageExists,
      });
    }
    const a = articleMap.get(img.pageUrl);
    a.images++;
    if (img.exists) a.existing++;
    if (img.altText) a.withAlt++;
    const rank = { high: 3, medium: 2, low: 1 };
    if (rank[img.priority] > rank[a.bestPriority] || (img.priority === a.bestPriority && img.priorityScore > a.bestScore)) {
      a.bestPriority = img.priority;
      a.bestScore = img.priorityScore;
    }
  }
  const articleList = [...articleMap.values()].sort(
    (a, b) =>
      ({ high: 3, medium: 2, low: 1 }[b.bestPriority] - { high: 3, medium: 2, low: 1 }[a.bestPriority]) ||
      b.bestScore - a.bestScore ||
      (b.textLength ?? 0) - (a.textLength ?? 0),
  );

  const byPriority = { high: 0, medium: 0, low: 0 };
  for (const img of images) byPriority[img.priority]++;

  const summary = {
    sitemapUrlEntries: sitemapPages.length,
    sitemapUrlsWithImages: sitemapPages.filter((p) => p.images.length > 0).length,
    imageBlocks,
    duplicateImageBlocks: duplicateBlocks,
    distinctPageImagePairs: pairs.length,
    uniqueImageUrls: uniqueKeys.length,
    uniqueImagesExistingLocally: uniqueKeys.filter((k) => fileInfo.get(k).exists).length,
    uniqueImagesMissingLocally: missingUnique.length,
    uniqueImagesInvalidLocal: invalidImages.length,
    pageImagePairsExisting: pairsExisting,
    pageImagePairsMissing: images.length - pairsExisting,
    articlesWithImages,
    thinArticlesWithImages: articleList.filter((a) => a.thin === true).length,
    imagesWithAltText: images.filter((i) => i.altText).length,
    imagesWithoutAltText: images.filter((i) => !i.altText).length,
    imagesFeaturedOrFirst: images.filter((i) => i.isFeaturedImage || i.isFirstImage).length,
    imagesOnBuiltPages: images.filter((i) => i.distPageExists).length,
    byPriority,
    totalBytesOfUniqueExistingImages: uniqueKeys.reduce((sum, k) => {
      const f = fileInfo.get(k);
      return sum + (f.exists ? f.bytes : 0);
    }, 0),
    generatedAt: new Date().toISOString(),
  };

  const report = {
    meta: {
      generatedAt: summary.generatedAt,
      source: path.relative(ROOT, SITEMAP).replace(/\\/g, '/'),
      thinThresholdChars: THIN_TEXT_CHARS,
      note:
        'post-sitemap.xml image entries are the closest available proxy for images Google knows about. ' +
        'This sitemap has no image:title / image:caption values, so per-image title and caption are null and ' +
        'altText is taken from media.json, content <img alt>, or the sitemap title (mediaTitle keeps the media-library title).',
    },
    summary,
    missingImages: missingUnique,
    invalidImages,
    articles: articleList,
    images,
  };

  fs.writeFileSync(OUT_JSON, JSON.stringify(report, null, 2) + '\n', 'utf8');
  fs.writeFileSync(OUT_MD, renderMarkdown(report), 'utf8');

  console.log(`Wrote ${path.relative(ROOT, OUT_JSON)}`);
  console.log(`Wrote ${path.relative(ROOT, OUT_MD)}`);
  console.log(
    `Summary: ${imageBlocks} image blocks, ${pairs.length} distinct pairs, ${uniqueKeys.length} unique images ` +
      `(${summary.uniqueImagesExistingLocally} local / ${summary.uniqueImagesMissingLocally} missing), ` +
      `${articlesWithImages} articles (${summary.thinArticlesWithImages} thin), ` +
      `priority: ${byPriority.high} high / ${byPriority.medium} medium / ${byPriority.low} low`,
  );
}

// ---------------------------------------------------------------------------
// 6. Markdown rendering
// ---------------------------------------------------------------------------

const esc = (value) => String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const short = (value, max = 72) => {
  const text = String(value ?? '');
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
};
const fmtBytes = (bytes) => {
  if (bytes == null) return '—';
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
};

function renderMarkdown(report) {
  const { summary: s, images, articles, missingImages, invalidImages } = report;
  const lines = [];

  lines.push('# Image SEO report — quranbook.org');
  lines.push('');
  lines.push(`Generated: ${s.generatedAt.replace('T', ' ').replace(/\..*$/, ' UTC')}`);
  lines.push('');
  lines.push('Source: `' + report.meta.source + '` (Yoast post sitemap with `<image:image>` entries),');
  lines.push('cross-referenced with the WordPress media/posts exports, `url-contract.json`, `public/wp-content/uploads/` and `dist/`.');
  lines.push('');
  lines.push('> Read-only analysis. Image-sitemap entries are the closest local proxy for what Google was told about; they are not a measurement of actual Google Images rankings. `dist/` is optional evidence and may be stale.');
  lines.push('');

  lines.push('## Totals');
  lines.push('');
  lines.push('| Metric | Value |');
  lines.push('| --- | ---: |');
  lines.push(`| Sitemap URL entries | ${s.sitemapUrlEntries} |`);
  lines.push(`| URLs with image entries | ${s.sitemapUrlsWithImages} |`);
  lines.push(`| Raw \`<image:image>\` blocks | ${s.imageBlocks} |`);
  lines.push(`| Repeated blocks (same image twice on a page) | ${s.duplicateImageBlocks} |`);
  lines.push(`| Distinct page→image pairs | ${s.distinctPageImagePairs} |`);
  lines.push(`| Unique image URLs | ${s.uniqueImageUrls} |`);
  lines.push(`| Unique images present locally | ${s.uniqueImagesExistingLocally} |`);
  lines.push(`| Unique images missing locally | ${s.uniqueImagesMissingLocally} |`);
  lines.push(`| Unique images present but not a valid image | ${s.uniqueImagesInvalidLocal} |`);
  lines.push(`| Articles with images | ${s.articlesWithImages} |`);
  lines.push(`| Thin articles (< ${report.meta.thinThresholdChars} chars) among them | ${s.thinArticlesWithImages} |`);
  lines.push(`| Image entries with alt text | ${s.imagesWithAltText} |`);
  lines.push(`| Image entries without alt text | ${s.imagesWithoutAltText} |`);
  lines.push(`| Images that are featured or first in the article | ${s.imagesFeaturedOrFirst} |`);
  lines.push(`| Image entries whose page exists in \`dist/\` | ${s.imagesOnBuiltPages} |`);
  lines.push(`| Total size of unique local images | ${fmtBytes(s.totalBytesOfUniqueExistingImages)} |`);
  lines.push(`| Priority high / medium / low | ${s.byPriority.high} / ${s.byPriority.medium} / ${s.byPriority.low} |`);
  lines.push('');

  lines.push('## Top 20 priority articles');
  lines.push('');
  lines.push('Ranked by best image priority, then score, then article length.');
  lines.push('');
  lines.push('| # | Priority | Article | Images | Thin | Alt | New path |');
  lines.push('| ---: | --- | --- | ---: | --- | ---: | --- |');
  articles.slice(0, 20).forEach((a, i) => {
    lines.push(
      `| ${i + 1} | ${a.bestPriority} (${a.bestScore}) | ${esc(short(a.title ?? '(no title)', 60))} | ` +
        `${a.existing}/${a.images} local | ${a.thin === true ? 'yes' : a.thin === false ? 'no' : '?'} | ` +
        `${a.withAlt}/${a.images} | \`${esc(a.newPath ?? a.pageUrl)}\` |`,
    );
  });
  lines.push('');

  if (missingImages.length) {
    lines.push('## Images in the sitemap but missing locally');
    lines.push('');
    lines.push('| Image URL | Expected local path |');
    lines.push('| --- | --- |');
    for (const m of missingImages) lines.push(`| ${esc(m.imageUrl)} | \`${esc(m.localPath ?? '?')}\` |`);
    lines.push('');
  }

  if (invalidImages.length) {
    lines.push('## Files present but not a valid image');
    lines.push('');
    lines.push('These paths exist locally but cannot be opened as images (e.g. saved HTML error pages).');
    lines.push('');
    lines.push('| Local path | Bytes |');
    lines.push('| --- | ---: |');
    for (const m of invalidImages) lines.push(`| \`${esc(m.localPath)}\` | ${m.bytes ?? '?'} |`);
    lines.push('');
  }

  const noAlt = images.filter((i) => !i.altText);
  if (noAlt.length) {
    lines.push(`## Images without any alt text (${noAlt.length} entries, ${new Set(noAlt.map((i) => i.imageUrl)).size} unique)`);
    lines.push('');
    for (const i of noAlt.slice(0, 15)) {
      lines.push(`- ${esc(i.articleTitle ?? '(no article)')} — \`${esc(short(i.imageUrl, 90))}\``);
    }
    if (noAlt.length > 15) lines.push(`- … and ${noAlt.length - 15} more (see the JSON report).`);
    lines.push('');
  }

  const weakAlt = images.filter((i) => i.altQuality === 'weak');
  if (weakAlt.length) {
    lines.push(`## Weak alt text (${weakAlt.length} entries)`);
    lines.push('');
    for (const i of weakAlt.slice(0, 10)) {
      lines.push(`- “${esc(short(i.altText, 60))}” on ${esc(i.articleTitle ?? '(no article)')} (\`${esc(short(i.imageUrl, 80))}\`)`);
    }
    if (weakAlt.length > 10) lines.push(`- … and ${weakAlt.length - 10} more.`);
    lines.push('');
  }

  const bigNoBody = articles.filter((a) => a.thin === true && a.images > 0);
  if (bigNoBody.length) {
    lines.push(`## Thin articles that still carry images (${bigNoBody.length})`);
    lines.push('');
    for (const a of bigNoBody.slice(0, 15)) {
      lines.push(`- ${esc(a.title ?? '(no title)')} — ${a.images} image(s), \`${esc(a.newPath ?? a.pageUrl)}\``);
    }
    if (bigNoBody.length > 15) lines.push(`- … and ${bigNoBody.length - 15} more.`);
    lines.push('');
  }

  lines.push('## Recommended actions');
  lines.push('');
  lines.push('1. **Keep the exact image URLs.** These `/wp-content/uploads/...` files are what Google indexed. Do not rename, hash, compress-in-place or redirect them (the current `redirects.json` has no upload redirects — keep it that way). Keep the original size and the existing srcset variants.');
  lines.push('2. **Add descriptive Arabic alt text** to every sitemap image that lacks it (media.json has alt text for only a subset; content `<img alt>` covers some more). Write alt text that describes the image and the topic, e.g. “مصحف مفتوح على حامل خشبي في مسجد”.');
  lines.push('3. **Replace weak alt text** (filenames, “image”, “download”, very short strings) with real descriptions.');
  lines.push('4. **Protect the high-priority images first**: they sit on substantial articles, are the featured/first image, exist locally and are large enough to appear in Google Images.');
  lines.push('5. **Improve thin articles.** ' + bigNoBody.length + ' articles with images have almost no text; the image is effectively the whole page. Add a real Arabic article body (intro, context, headings) around the image.');
  lines.push('6. **Restore the missing files** (see table above) and replace files that are not valid images; a 404 or broken image weakens the whole article.');
  lines.push('7. **Deduplicate sitemap image entries**: ' + s.duplicateImageBlocks + ' blocks repeat the same image on the same page. Emit each image once.');
  lines.push('8. **Keep the image sitemap** (with `<image:loc>`, and ideally `<image:title>`/`<image:caption>`) in the new build so Google keeps discovering these images.');
  lines.push('');

  return lines.join('\n') + '\n';
}

main();
