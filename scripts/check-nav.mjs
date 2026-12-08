import fs from 'node:fs';
const t = fs.readFileSync('C:/httpsquranbook.org/src/template.html', 'utf8');
const i = t.indexOf('<nav');
const j = t.indexOf('</nav>', i);
console.log(JSON.stringify(t.slice(i, j + 7)));
