// Lossy-but-safe image recompression for the legacy WordPress media folder.
// Re-encodes large JPG/PNG files IN PLACE (same path, same extension) so every
// existing URL/HTML reference keeps working. A file is only replaced when the
// re-encoded version is at least 5% smaller.
//
//   node scripts/compress-images.mjs           # dry run (report only)
//   node scripts/compress-images.mjs --apply   # write the smaller files
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const APPLY = process.argv.includes('--apply');
const MIN_BYTES = 150 * 1024; // ignore files under 150 KB
const roots = [path.join(process.cwd(), 'public', 'wp-content')];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

let done = 0, skipped = 0, failed = 0;
let wouldSave = 0, actualBefore = 0, actualAfter = 0;
const report = [];

for (const file of roots.flatMap((r) => walk(r))) {
  const st = fs.statSync(file);
  if (st.size < MIN_BYTES) { skipped++; continue; }

  const ext = path.extname(file).toLowerCase();
  if (!['.jpg', '.jpeg', '.png'].includes(ext)) { skipped++; continue; }

  try {
    const img = sharp(file, { failOn: 'none' });
    const meta = await img.metadata();
    if (!meta.width || !meta.height) { skipped++; continue; }

    const buf = ext === '.png'
      ? await sharp(file, { failOn: 'none' })
          .png({ palette: true, quality: 92, compressionLevel: 9, effort: 10 })
          .toBuffer()
      : await sharp(file, { failOn: 'none' })
          .jpeg({ quality: 80, mozjpeg: true, progressive: true })
          .toBuffer();

    if (!buf.length || buf.length >= st.size * 0.95) { skipped++; continue; }

    const saved = st.size - buf.length;
    wouldSave += saved;
    done++;
    report.push(`${(saved / 1048576).toFixed(2)} MB  ${path.relative(process.cwd(), file)}`);

    if (APPLY) {
      const tmp = file + '.qbtmp';
      fs.writeFileSync(tmp, buf);
      fs.renameSync(tmp, file);
      actualBefore += st.size;
      actualAfter += buf.length;
    }
  } catch (e) {
    failed++;
    if (APPLY) console.error('FAIL', path.basename(file), e.message);
  }
}

const mode = APPLY ? 'APPLIED' : 'DRY RUN (use --apply)';
console.log(`\n[compress-images] ${mode}`);
console.log(`files processed: ${done} · skipped: ${skipped} · failed: ${failed}`);
if (APPLY) {
  console.log(`size: ${(actualBefore / 1048576).toFixed(1)} MB -> ${(actualAfter / 1048576).toFixed(1)} MB  (saved ${((actualBefore - actualAfter) / 1048576).toFixed(1)} MB)`);
} else {
  console.log(`would save: ${(wouldSave / 1048576).toFixed(1)} MB across ${done} files`);
}
for (const line of report.slice(0, 30)) console.log('  ' + line);
if (report.length > 30) console.log(`  … and ${report.length - 30} more`);
