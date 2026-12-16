/* Offline support for the installed app.
   Online: always fetch fresh files (so new game versions show up at once) and keep a copy.
   Offline: serve the last copy. The file list is read from the page itself, so there is nothing to maintain here. */
const CACHE='actually-playable-0544c0d0ed';
const put=(req,res)=>caches.open(CACHE).then(c=>c.put(req,res)).catch(()=>{});
async function precache(){
  const c=await caches.open(CACHE);
  const page=await fetch('./',{cache:'no-cache'});
  const html=await page.clone().text();
  await c.put('./',page);
  const files=new Set(['manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png']);
  for(const m of html.matchAll(/<script src="([^"]+)"/g))files.add(m[1]);
  for(const m of html.matchAll(/<link[^>]+href="(https:\/\/fonts\.googleapis\.com[^"]+)"/g))files.add(m[1].replace(/&amp;/g,'&'));
  await Promise.allSettled([...files].map(async f=>{
    const cross=/^https?:/.test(f);
    const r=await fetch(f,cross?{mode:'cors'}:{cache:'no-cache'});
    if(r.ok)await c.put(f,r)}));
}
self.addEventListener('install',e=>{e.waitUntil(precache().catch(()=>{}).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin===location.origin){
    /* network first, falling back to the saved copy */
    e.respondWith((async()=>{
      try{
        const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),4000);
        const res=await fetch(req.url,{cache:'no-cache',signal:ctl.signal});clearTimeout(t);
        if(res.ok)put(req.mode==='navigate'?'./':req,res.clone());
        return res;
      }catch(err){
        const hit=await caches.match(req.mode==='navigate'?'./':req,{ignoreSearch:true});
        if(hit)return hit;throw err}
    })());
  }else if(/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)){
    /* fonts: saved copy first, refreshed in the background */
    e.respondWith(caches.match(req).then(hit=>{
      const net=fetch(req).then(res=>{if(res.ok||res.type==='opaque')put(req,res.clone());return res});
      return hit||net}));
  }
});
