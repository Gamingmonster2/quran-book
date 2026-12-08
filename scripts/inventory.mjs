import fs from 'fs';
import path from 'path';
const raw='data/quranbook/raw/wp';
const posts=JSON.parse(fs.readFileSync(path.join(raw,'posts.json'),'utf8'));
const pages=JSON.parse(fs.readFileSync(path.join(raw,'pages.json'),'utf8'));
const cats=JSON.parse(fs.readFileSync(path.join(raw,'categories.json'),'utf8'));
const tags=JSON.parse(fs.readFileSync(path.join(raw,'tags.json'),'utf8'));
const users=JSON.parse(fs.readFileSync(path.join(raw,'users.json'),'utf8'));

const host='https://quranbook.org';
const norm=u=>{try{const x=new URL(u);return decodeURI(x.pathname).replace(/\/+$/,'/')||'/'}catch{return u}};
const urlSet=new Set();
for(const p of posts) urlSet.add(norm(p.link));
for(const p of pages) urlSet.add(norm(p.link));
for(const c of cats) urlSet.add(norm(c.link));
for(const t of tags) urlSet.add(norm(t.link));

const embedHosts={};
const iframeSrcs=new Set();
const wpUploads=new Set();
let yt=0,tvq=0,audio=0,internalLinks=0,externalLinks=0;
const linkRe=/href=["']([^"']+)["']/gi;
const iframeRe=/<iframe[^>]+src=["']([^"']+)["']/gi;
const sourceRe=/<(?:source|audio)[^>]+src=["']([^"']+)["']/gi;
for(const item of [...posts,...pages]){
  const html=(item.content?.rendered||'') + (item.excerpt?.rendered||'');
  for(const m of html.matchAll(iframeRe)){
    const src=m[1]; iframeSrcs.add(src);
    try{const h=new URL(src,host).host; embedHosts[h]=(embedHosts[h]||0)+1;}catch{}
    if(/youtube|youtu\.be/i.test(src)) yt++;
    if(/tvquran|everyayah|quran\.mp3|mp3quran/i.test(src)) tvq++;
  }
  for(const m of html.matchAll(sourceRe)){
    const src=m[1]; if(/\.(mp3|ogg|m4a)(\?|$)/i.test(src)) audio++;
  }
  for(const m of html.matchAll(linkRe)){
    const href=m[1];
    try{
      const u=new URL(href,host);
      if(u.host.endsWith('quranbook.org')) internalLinks++; else externalLinks++;
      if(u.pathname.includes('/wp-content/uploads/')) wpUploads.add(u.pathname);
    }catch{}
  }
}
const pageList=pages.map(p=>({id:p.id,slug:p.slug,link:p.link,title:p.title?.rendered||''})).sort((a,b)=>a.link.localeCompare(b.link));
const specialPosts=posts.filter(p=>/quranonline|%d9%85%d9%86%d8%b5%d8%a9|radio|tv|live|pdf|download|mp3/i.test(p.link+p.slug)).slice(0,40).map(p=>({id:p.id,link:p.link,title:p.title?.rendered||''}));
const report={
  generatedAt:new Date().toISOString(),
  source:{site:host, api:true, wxr:false},
  counts:{posts:posts.length,pages:pages.length,categories:cats.length,tags:tags.length,users:users.length,media:356,knownUrls:urlSet.size},
  pages:pageList,
  embeds:{youtubeRefs:yt,tvquranLikeRefs:tvq,audioFileRefs:audio,uniqueIframes:iframeSrcs.size,hosts:embedHosts},
  links:{internal:internalLinks,external:externalLinks,wpUploadLinks:wpUploads.size},
  sampleSpecial:specialPosts,
  notes:[
    'WP REST API is publicly accessible; extraction can proceed without WXR.',
    'No local WXR/SQL export found in common user folders.',
    'Category and tag archives are large (1105 URLs total); decide SEO policy (index or redirect).',
    'Some pages link to external Quran apps/services (quran.com, tilawatayat, tvquran etc.); keep as external links.',
    'Next: download full media list and old URL inventory, then freeze URL contract.'
  ]
};
fs.mkdirSync('data/quranbook/inventory',{recursive:true});
fs.writeFileSync('data/quranbook/inventory/inventory.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({counts:report.counts,embeds:report.embeds,links:report.links,pages:report.pages.map(p=>p.link)},null,2));
