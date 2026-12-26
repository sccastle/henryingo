const root=self.registration.scope, page=root+'index.html';
const key='henryingo-v3.13-'+encodeURIComponent(root);
const voices='henryingo-voice311-'+encodeURIComponent(root);
async function fresh(url){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),60000);
 let r;
 try{r=await fetch(url,{cache:'no-store',signal:controller.signal})}finally{clearTimeout(timer)}
 if(!r.ok)throw Error('HTTP '+r.status);
 return r;
}
async function html(){
 const r=await fresh(page+'?build=313');
 const src=await r.clone().text();
 if(!src.includes('const APP_VERSION="v3.13"')||!src.trimEnd().endsWith('</html>'))throw Error('release');
 return r;
}
async function assets(){
 const url=root+'assets.js';
 const existing=await caches.match(url,{cacheName:key})||await caches.match(url,{cacheName:'henryingo-v3.12-'+encodeURIComponent(root)});
 if(existing&&existing.ok&&(await existing.clone().arrayBuffer()).byteLength===4224427)return existing;
 return fresh(url);
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(key);
 const [p,a]=await Promise.all([html(),assets()]);
 if((await a.clone().arrayBuffer()).byteLength<4000000)throw Error('assets');
 await Promise.all([cache.put(page,p),cache.put(root+'assets.js',a)]);
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 await self.clients.claim();
 for(const k of await caches.keys()){
  if(k!==key&&k!==voices&&k.startsWith('henryingo-')&&k.endsWith(encodeURIComponent(root)))await caches.delete(k);
 }
})()));
self.addEventListener('fetch',e=>{
 const req=e.request,u=new URL(req.url);
 if(req.method!=='GET'||!req.url.startsWith(root)||req.headers.has('range'))return;
 const path=u.pathname.slice(new URL(root).pathname.length);
 if(req.mode==='navigate'&&(path===''||path==='index.html')){
  e.respondWith((async()=>{
   const c=await caches.open(key);
   return (await c.match(page))||html();
  })());return;
 }
 if(path!=='voice1.bin'&&!path.startsWith('voice311/')&&!/^(assets\.js|manifest\.json|icon-.*\.png)$/.test(path))return;
 e.respondWith((async()=>{
  const c=await caches.open((path==='voice1.bin'||path.startsWith('voice311/'))?voices:key);
  const hit=await c.match(req);if(hit)return hit;
  const r=await fetch(req);
  if(r.ok&&!/text\/html/.test(r.headers.get('content-type')||''))await c.put(req,r.clone()).catch(()=>{});
  return r;
 })());
});
