// Optimize raw featured images (PNG) into compressed WebP files used by the site.
//
// Usage:
//   node scripts/optimize-images.mjs
//   node scripts/optimize-images.mjs --src "C:/Users/.../Desktop/quranbook-images/raw" --out assets/img/surahs
//
// Requires `sharp` installed locally:  npm install --no-save sharp
// The optimized files are committed, so the Cloudflare build never needs sharp.

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const args = process.argv.slice(2);
function arg(name, fallback) {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

const home = process.env.USERPROFILE || process.env.HOME || '';
const srcDir = arg('src', path.join(home, 'Desktop', 'quranbook-images', 'raw'));
const outDir = arg('out', path.join(process.cwd(), 'assets', 'img', 'surahs'));
const manifestPath = arg('manifest', path.join(process.cwd(), 'data', 'quranbook', 'image-manifest.json'));
const quality = Number(arg('quality', '82'));

const surahIndex = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'quran', 'index.json'), 'utf8'));
const names = surahIndex.names || [];

fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(path.dirname(manifestPath), { recursive: true });

const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};
manifest.surahs = manifest.surahs || {};

const files = fs.readdirSync(srcDir).filter((f) => /^surah-(\d{1,3})-featured\.png$/i.test(f));
let done = 0;
for (const file of files) {
  const m = file.match(/^surah-(\d{1,3})-featured\.png$/i);
  const num = Number(m[1]);
  if (num < 1 || num > 114) continue;
  const name = names[num - 1] || ('السورة ' + num);
  const outName = `surah-${String(num).padStart(3, '0')}-featured.webp`;
  const outPath = path.join(outDir, outName);
  const info = await sharp(path.join(srcDir, file))
    .resize({ width: 930, height: 620, fit: 'inside', withoutEnlargement: true })
    .webp({ quality, effort: 5 })
    .toFile(outPath);
  manifest.surahs[num] = {
    file: '/assets/img/surahs/' + outName,
    width: info.width,
    height: info.height,
    alt: `سورة ${name} مكتوبة كاملة بالتشكيل من المصحف الشريف`,
  };
  done++;
}
manifest.generatedAt = new Date().toISOString();
manifest.source = 'quran-articles-audio-generator.ai.studio canvas (watermark quranbook.org)';
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
console.log(`optimized ${done} images -> ${outDir}`);
console.log(`manifest -> ${manifestPath}`);
