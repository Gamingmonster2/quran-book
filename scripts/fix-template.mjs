import fs from 'node:fs';

const file = 'C:/httpsquranbook.org/src/template.html';
let t = fs.readFileSync(file, 'utf8');
t = t.split('        <a href="/blog/">المدونة</a>\n        \n').join('        <a href="/blog/">المدونة</a>\n');
fs.writeFileSync(file, t);
console.log('cleaned');
