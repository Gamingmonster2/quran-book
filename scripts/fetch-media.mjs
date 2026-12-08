import fs from 'fs';
import path from 'path';
const BASE='https://quranbook.org/wp-json/wp/v2';
const OUT='data/quranbook/raw/wp';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
async function fetchJson(url){
  const res=await fetch(url,{headers:{'user-agent':'quranbook-migration-inventory/1.0'}});
  if(!res.ok) throw new Error(`${res.status} ${url}`);
  return {data:await res.json(), total:res.headers.get('x-wp-total'), pages:res.headers.get('x-wp-totalpages')};
}
async function fetchAll(type,fields){
  const per=100; let all=[]; let p=1; let pages=1;
  while(p<=pages){
    const url=`${BASE}/${type}?per_page=${per}&page=${p}${fields?`&_fields=${encodeURIComponent(fields)}`:''}`;
    const r=await fetchJson(url); pages=Number(r.pages||1); all.push(...r.data);
    console.log(`${type} ${p}/${pages} (${all.length})`); p++; await sleep(120);
  }
  return all;
}
const media=await fetchAll('media','id,date,modified,slug,link,source_url,mime_type,media_type,title,alt_text');
fs.writeFileSync(path.join(OUT,'media.json'),JSON.stringify(media,null,2));
console.log('media total',media.length);
