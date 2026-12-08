import fs from 'node:fs';
import path from 'node:path';

const dist = path.join(process.cwd(), 'dist');
const m = fs.readFileSync(path.join(process.cwd(), 'functions', '_lib', 'redirect-map.js'), 'utf8');
const obj = JSON.parse(m.match(/export const redirectMap = ([\s\S]*);\n/)[1]);
const byIdEntries = Object.entries(obj.byId);
console.log('byId count:', byIdEntries.length);
console.log('SAMPLE BYID:', JSON.stringify(byIdEntries.slice(0, 3)));
const routes = JSON.parse(fs.readFileSync(path.join(dist, '_routes.json'), 'utf8'));
console.log('ROUTES:', JSON.stringify(routes));
const red = fs.readFileSync(path.join(dist, '_redirects'), 'utf8');
const lines = red.split('\n').filter((l) => l.trim() && !l.startsWith('#'));
console.log('REDIRECT LINES:', lines.length);
console.log('AUTHOR REDIRECTS:', JSON.stringify(lines.filter((l) => l.includes('/author/')).slice(0, 5)));
console.log('ASSETS:', {
  css: fs.existsSync(path.join(process.cwd(), 'assets', 'css', 'style.css')),
  js: fs.existsSync(path.join(process.cwd(), 'assets', 'js', 'enhancements.js')),
  imgLogo: fs.existsSync(path.join(process.cwd(), 'assets', 'img', 'logo.webp')),
  distCss: fs.existsSync(path.join(dist, 'assets', 'css', 'style.css')),
  distJs: fs.existsSync(path.join(dist, 'assets', 'js', 'enhancements.js')),
  distImg: fs.existsSync(path.join(dist, 'assets', 'img', 'logo.webp')),
});
console.log('DIST TOP:', fs.readdirSync(dist).filter((x) => !x.startsWith('%')).slice(0, 40));
