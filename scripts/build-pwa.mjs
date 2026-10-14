import {readdir,readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
// Rasterize our geometric app mark, with no downloaded artwork or extra dependency.
const crc=bytes=>{let n=0xffffffff;for(const b of bytes){n^=b;for(let k=0;k<8;k++)n=n&1?(n>>>1)^0xedb88320:n>>>1;}return (n^0xffffffff)>>>0;};
const chunk=(name,data)=>{const type=Buffer.from(name),length=Buffer.alloc(4),sum=Buffer.alloc(4);length.writeUInt32BE(data.length);sum.writeUInt32BE(crc(Buffer.concat([type,data])));return Buffer.concat([length,type,data,sum]);};
await mkdir('dist/icons',{recursive:true});
for(const size of [180,192,512]){
  const rows=Buffer.alloc(size*(size*4+1));
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const px=x/size,py=y/size,inside=px>.26&&px<.74&&py>.26&&py<.74;
    const border=inside&&(px<.32||px>.68||py<.32||py>.68);
    const slash=inside&&Math.abs(px+py-1)<.038&&py>.37&&py<.63;
    const color=border||slash?[247,247,242]:[209,83,48],i=y*(size*4+1)+1+x*4;
    rows.set([...color,255],i);
  }
  const header=Buffer.alloc(13);header.writeUInt32BE(size);header.writeUInt32BE(size,4);header[8]=8;header[9]=6;
  await writeFile(`dist/icons/icon-${size}.png`,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]));
}
const assets=(await readdir('dist/assets')).map(f=>`/assets/${f}`);
const files=['/index.html','/manifest.webmanifest','/icons/icon-192.png','/icons/icon-512.png',...assets];
const hash=createHash('sha256');for(const f of [...files,'/pose-worker.js'])hash.update(await readFile(`dist${f}`));
const version=`dorm-box-${hash.digest('hex').slice(0,12)}`;
await writeFile('dist/sw.js',`
const CACHE=${JSON.stringify(version)},SHELL=${JSON.stringify(files)};
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('dorm-box-')&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
 const nav=e.request.mode==='navigate';
 if(nav&&!['/','/index.html'].includes(u.pathname))return;
 if(!nav&&!/^\\/(assets|icons|models|wasm|data)\\//.test(u.pathname)&&!['/pose-worker.js','/manifest.webmanifest'].includes(u.pathname))return;
 e.respondWith((async()=>{
   const cache=await caches.open(CACHE),key=nav?'/index.html':e.request;
   if(u.pathname.startsWith('/assets/')){const hit=await cache.match(key);if(hit)return hit;}
   try{const response=await fetch(e.request);if(response.ok){try{await cache.put(key,response.clone());}catch{}}return response;}
   catch{const hit=await cache.match(key);return hit||new Response('처음 사용할 때 인터넷에 연결해 운동 모델을 불러와 주세요.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});}
 })());
});
`);
console.log(`PWA: ${version}, ${files.length} shell files; camera model cached on use.`);
