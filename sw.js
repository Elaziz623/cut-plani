const C='y-v7';
const SHELL=['./','./index.html','./css/app.css','./apps/cut-plani/cut-plani.css','./js/core.js','./js/ai.js','./apps/cut-plani/cut.js','./apps/cut-plani/food.js','./apps/cut-plani/program.js','./js/main.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
const cacheFirst=req=>caches.match(req).then(r=>r||fetch(req).then(res=>{const cp=res.clone();caches.open(C).then(c=>c.put(req,cp));return res}));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET')return;
  if(u.origin===location.origin){
    /* Önce ağ; zayıf internette (spor salonu) 3 sn içinde cevap gelmezse telefondaki kopya açılır, ağdan gelen sonradan önbelleğe yazılır. */
    const net=fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r});
    const cached=()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('./index.html'));
    e.respondWith(new Promise(res=>{
      let done=false;const fin=r=>{if(!done&&r){done=true;res(r)}};
      const t=setTimeout(()=>cached().then(fin),3000);
      net.then(r=>{clearTimeout(t);fin(r)}).catch(()=>{clearTimeout(t);cached().then(r=>{if(r)fin(r);else net.then(fin,()=>fin(Response.error()))})});
    }));
    e.waitUntil(net.catch(()=>{}));
    return;
  }
  if(u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com'||(u.hostname==='www.gstatic.com'&&u.pathname.startsWith('/firebasejs/'))){
    e.respondWith(cacheFirst(e.request));
  }
});
