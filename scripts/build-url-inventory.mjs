import fs from 'fs';
import path from 'path';

const rawDir='data/quranbook/raw';
const invDir='data/quranbook/inventory';
fs.mkdirSync(invDir,{recursive:true});

function parseSitemap(file, kind){
  const xml=fs.readFileSync(path.join(rawDir,file),'utf8');
  const entries=[];
  const re=/<url>\s*<loc>(.*?)<\/loc>(?:\s*<lastmod>(.*?)<\/lastmod>)?/gs;
  let m;
  while((m=re.exec(xml))){
    entries.push({url:m[1].trim(), lastmod:(m[2]||'').trim(), source:file, kind});
  }
  return entries;
}

const files=[
  ['post-sitemap.xml','post'],
  ['page-sitemap.xml','page'],
  ['category-sitemap.xml','category'],
  ['post_tag-sitemap.xml','tag'],
  ['author-sitemap.xml','author'],
];
let all=[];
for(const [f,k] of files){
  if(fs.existsSync(path.join(rawDir,f))) all.push(...parseSitemap(f,k));
}

// dedupe by decoded path+encoded
const seen=new Set();
const dedup=[];
for(const e of all){
  const key=e.url;
  if(seen.has(key)) continue;
  seen.add(key);
  let p=''; try{p=decodeURI(new URL(e.url).pathname)}catch{p=e.url}
  dedup.push({...e, path:p});
}

const header='url,path,kind,lastmod,source\n';
const esc=v=>`"${String(v??'').replace(/"/g,'""')}"`;
const csv=header+dedup.map(r=>[r.url,r.path,r.kind,r.lastmod,r.source].map(esc).join(',')).join('\n');
fs.writeFileSync(path.join(invDir,'old-urls.csv'),csv);
fs.writeFileSync(path.join(invDir,'old-urls.json'),JSON.stringify(dedup,null,2));

// URL contract skeleton
const contract=dedup.map(r=>({
  old_url:r.url,
  old_path:r.path,
  new_path:r.path,
  status:'pending', // pending|keep|redirect|gone
  type:r.kind,
  notes:''
}));
fs.writeFileSync(path.join(invDir,'url-contract.json'),JSON.stringify(contract,null,2));
const csvg='old_url,old_path,new_path,status,type,notes\n'+contract.map(r=>[r.old_url,r.old_path,r.new_path,r.status,r.type,r.notes].map(esc).join(',')).join('\n');
fs.writeFileSync(path.join(invDir,'url-contract.csv'),csvg);

const byKind={};
for(const r of dedup) byKind[r.kind]=(byKind[r.kind]||0)+1;
console.log(JSON.stringify({total:dedup.length,byKind},null,2));
