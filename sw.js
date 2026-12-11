const C='y-v14';
const SHELL=['./','./index.html','./css/app.css','./apps/cut-plani/cut-plani.css','./js/core.js','./js/ai.js','./apps/cut-plani/cut.js','./apps/cut-plani/food.js','./apps/cut-plani/program.js','./apps/cut-plani/hedef.js','./apps/cut-plani/hafta.js','./apps/cut-plani/vucut.js','./apps/takvim/takvim.js','./apps/takvim/takvim.css','./apps/takvim/leaflet/leaflet.js','./apps/takvim/leaflet/leaflet.css','./js/main.js','./manifest.webmanifest','./icon-192.png','./icon-512.png','./qr.svg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
let slowUntil=0;
const cacheFirst=req=>caches.match(req).then(r=>r||fetch(req).then(res=>{const cp=res.clone();caches.open(C).then(c=>c.put(req,cp));return res}));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET')return;
  if(u.origin===location.origin){
    /* Sayfa az önce yavaş ağ yüzünden telefondaki kopyadan açıldıysa, onun dosyaları da beklemeden kopyadan gelir
       (ağdan gelen arkadan önbelleğe yazılır). Tarayıcı CSP yüzünden dosyaları sırayla istediği için her birinde 3 sn beklemek uzun sürer. */
    if(e.request.mode!=='navigate'&&Date.now()<slowUntil){
      const net=fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r});
      e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||net));
      e.waitUntil(net.catch(()=>{}));
      return;
    }
    /* Önce ağ; zayıf internette (spor salonu) 3 sn içinde cevap gelmezse telefondaki kopya açılır, ağdan gelen sonradan önbelleğe yazılır. */
    const net=fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r});
    const cached=()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('./index.html'));
    e.respondWith(new Promise(res=>{
      let done=false;const fin=r=>{if(!done&&r){done=true;res(r)}};
      const t=setTimeout(()=>{if(e.request.mode==='navigate')slowUntil=Date.now()+30000;cached().then(fin)},3000);
      net.then(r=>{clearTimeout(t);fin(r)}).catch(()=>{clearTimeout(t);cached().then(r=>{if(r)fin(r);else net.then(fin,()=>fin(Response.error()))})});
    }));
    e.waitUntil(net.catch(()=>{}));
    return;
  }
  if(u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com'||(u.hostname==='www.gstatic.com'&&u.pathname.startsWith('/firebasejs/'))){
    e.respondWith(cacheFirst(e.request));
  }
});

/* Hatırlatma bildirimine dokununca: Y açıksa öne getirilip ilgili ekrana gidilir, kapalıysa o ekranla açılır. */
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const h=(e.notification.data&&e.notification.data.hash)||'',url=new URL('./'+(h?'#'+h:''),self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    for(const c of list)if(new URL(c.url).origin===location.origin&&'focus' in c)return c.focus().then(w=>{(w||c).postMessage({y:'hash',hash:h})});
    return self.clients.openWindow?self.clients.openWindow(url):null;
  }));
});
