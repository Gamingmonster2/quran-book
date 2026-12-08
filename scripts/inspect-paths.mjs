import fs from 'fs';

const posts = JSON.parse(fs.readFileSync('C:\\httpsquranbook.org\\data\\quranbook\\raw\\wp\\posts.json', 'utf8'));
const pages = JSON.parse(fs.readFileSync('C:\\httpsquranbook.org\\data\\quranbook\\raw\\wp\\pages.json', 'utf8'));

const topSeg = {};
for (const p of posts) {
  const path = (p.link || '').split('?')[0];
  const seg = (path.match(/^\/([^/]*)/) || [])[1] || '/';
  topSeg[seg] = (topSeg[seg] || 0) + 1;
}
console.log('POST top segments:', JSON.stringify(topSeg, null, 2));

const publishedPosts = posts.filter((p) => p.status === 'publish');
console.log('published posts:', publishedPosts.length);
const kinds = {};
for (const p of publishedPosts) {
  const path = (p.link || '').split('?')[0];
  const isCat = path.startsWith('/category/');
  const isTag = path.startsWith('/tag/');
  const key = isCat ? 'category' : isTag ? 'tag' : 'post-root';
  kinds[key] = (kinds[key] || 0) + 1;
}
console.log('kinds:', kinds);

const pageList = pages.map((p) => ({ id: p.id, slug: p.slug, link: p.link, title: p.title?.rendered || '' }));
console.log('PAGES:');
for (const p of pageList) console.log(JSON.stringify({ id: String(p.id), path: (p.link || '').split('?')[0], title: p.title }));

const cats = JSON.parse(fs.readFileSync('C:\\httpsquranbook.org\\data\\quranbook\\raw\\wp\\categories.json', 'utf8'));
const tags = JSON.parse(fs.readFileSync('C:\\httpsquranbook.org\\data\\quranbook\\raw\\wp\\tags.json', 'utf8'));
console.log('cats:', cats.length, 'tags:', tags.length);
console.log('cat sample:', JSON.stringify(cats.slice(0, 3), null, 1));
console.log('tag sample:', JSON.stringify(tags.slice(0, 3), null, 1));

const users = JSON.parse(fs.readFileSync('C:\\httpsquranbook.org\\data\\quranbook\\raw\\wp\\users.json', 'utf8'));
console.log('users:', JSON.stringify(users));

const media = JSON.parse(fs.readFileSync('C:\\httpsquranbook.org\\data\\quranbook\\raw\\wp\\media.json', 'utf8'));
console.log('media:', media.length, 'sample:', JSON.stringify(media.slice(0, 2), null, 1));
