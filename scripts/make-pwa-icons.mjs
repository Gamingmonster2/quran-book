// Generate PWA / install / touch / favicon icons from the site logo
// (assets/img/logo.avif — transparent 500x500 mark: minaret + open book).
//
// The logo is composited on the approved day surface (#eceae6) so the black
// emblem keeps contrast. Maskable icons scale the trimmed mark inside the
// Android safe zone (~80% diameter). Run: node scripts/make-pwa-icons.mjs
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const imgDir = path.join(root, 'assets', 'img');
const logoPath = path.join(imgDir, 'logo.avif');
const BG = '#eceae6'; // --palette9 / manifest background_color

if (!fs.existsSync(logoPath)) {
  console.error('Missing logo:', logoPath);
  process.exit(1);
}

// Trim fully transparent borders so scaling is based on the real mark.
const trimmed = await sharp(logoPath).trim({ threshold: 8 }).png().toBuffer();
const meta = await sharp(trimmed).metadata();
console.log('trimmed logo', meta.width + 'x' + meta.height);

async function compose(size, { heightRatio, out, radius = 0 }) {
  const h = Math.round(size * heightRatio);
  const w = Math.max(1, Math.round((h * meta.width) / meta.height));
  const mark = await sharp(trimmed).resize(w, h, { fit: 'fill' }).png().toBuffer();
  let canvas = sharp({
    create: { width: size, height: size, channels: 4, background: BG }
  });
  if (radius > 0) {
    // Rounded-square source for legacy consumers; maskable/full icons stay square.
    const mask = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
        <rect width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="#fff"/>
      </svg>`
    );
    canvas = canvas.composite([
      { input: mark, gravity: 'center' },
      { input: mask, blend: 'dest-in' }
    ]);
  } else {
    canvas = canvas.composite([{ input: mark, gravity: 'center' }]);
  }
  await canvas.png().toFile(path.join(imgDir, out));
  console.log('wrote', out, size + 'x' + size, 'mark', w + 'x' + h);
}

// Standard PWA icons (purpose: any) — generous but visible mark.
await compose(192, { heightRatio: 0.86, out: 'icon-192.png' });
await compose(512, { heightRatio: 0.86, out: 'icon-512.png' });

// Maskable / adaptive icons — keep every part of the tall mark inside the
// center safe circle (height 0.74 of canvas; book tips stay within radius).
await compose(192, { heightRatio: 0.74, out: 'icon-maskable-192.png' });
await compose(512, { heightRatio: 0.74, out: 'icon-maskable-512.png' });

// iOS home-screen icon (opaque, square; iOS applies the corner mask).
await compose(180, { heightRatio: 0.84, out: 'apple-touch-icon.png' });

// Browser tab favicon (PNG; the old green SVG mark is no longer referenced).
await compose(32, { heightRatio: 0.9, out: 'favicon-32.png' });
await compose(48, { heightRatio: 0.9, out: 'favicon-48.png' });

console.log('PWA icons generated from site logo.');
