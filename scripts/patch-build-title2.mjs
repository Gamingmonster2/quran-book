import fs from 'node:fs';

const file = 'C:/httpsquranbook.org/scripts/build.mjs';
let b = fs.readFileSync(file, 'utf8');

const old = "  const html = render({ title: `${title} | ${siteName}`, description: desc, canonical, ogType, content: article, jsonLd: ld });";
const neu = `  const fullTitle = (item.path === '/' || displayTitle === siteName) ? siteName : \`\${title} | \${siteName}\`;
  const html = render({ title: fullTitle, description: desc, canonical, ogType, content: article, jsonLd: ld });`;
if (!b.includes(old)) { console.log('NOT FOUND'); process.exit(2); }
fs.writeFileSync(file, b.replace(old, neu));
console.log('ok');
