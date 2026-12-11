'use strict';
/* Başlatma: oturum dinleyicisi ve service worker. */
/* ---------- Oturum ---------- */
renderAll();
function start(u){for(const s of SUBS)if(s.start)s.start(u.uid)}
if(auth){
  auth.onAuthStateChanged(u=>{
    user=u;ready=true;
    if(u){accUI();if(u.emailVerified||u.isAnonymous)start(u)}
    else subsStop();
    route();
  });
}else{
  ready=true;route();
  $('aErr').textContent=window.firebase?'Uygulama henüz hesap servisine bağlanmadı.':'Hesap servisine ulaşılamadı. İnternet bağlantını kontrol et.';
}
/* Gün değişimi: uygulama gece yarısını geçerek açık kalırsa her alt uygulamanın day(önceki, yeni) kancası çağrılır. */
let curDay=today();
function checkDay(){
  const d=today();if(d===curDay)return;
  const prev=curDay;curDay=d;
  for(const s of SUBS)if(s.day)s.day(prev,d);
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkDay()});
window.addEventListener('focus',checkDay);
setInterval(checkDay,60000);
window.addEventListener('online',stNow);window.addEventListener('offline',stNow);
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('sw.js').catch(()=>{});
  /* Bildirime dokunulunca service worker hangi ekrana gidileceğini söyler; sadece bilinen ekranlara gidilir */
  navigator.serviceWorker.addEventListener('message',e=>{const m=e.data;if(m&&m.y==='hash'&&typeof m.hash==='string'&&subOf(m.hash))location.hash=m.hash});
}
/* Tarayıcının #adres ile sayfayı ortadan açmasını engelle: ekranlar her zaman en üstten başlar */
if('scrollRestoration' in history)history.scrollRestoration='manual';
window.addEventListener('load',()=>setTimeout(()=>window.scrollTo(0,0),0));
