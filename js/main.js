'use strict';
/* Başlatma: oturum dinleyicisi ve service worker. */
/* ---------- Oturum ---------- */
renderAll();
function start(u){for(const s of SUBS)if(s.start)s.start(u.uid)}
if(auth){
  auth.onAuthStateChanged(u=>{
    user=u;ready=true;
    if(u){accUI();if(u.emailVerified||u.isAnonymous)start(u)}
    else{subsStop();ref=null;cpWait(false);S=blank();renderAll()}
    route();
  });
}else{
  ready=true;route();
  $('aErr').textContent=window.firebase?'Uygulama henüz hesap servisine bağlanmadı.':'Hesap servisine ulaşılamadı. İnternet bağlantını kontrol et.';
}
/* Gün değişimi: uygulama gece yarısını geçerek açık kalırsa "bugün"e bakan ekranlar yeni güne geçer.
   Elle başka bir gün seçildiyse o seçim korunur. */
let curDay=today();
function checkDay(){
  const d=today();if(d===curDay)return;
  const prev=curDay,[y,m,dd]=prev.split('-').map(Number),prevDow=new Date(y,m-1,dd).getDay();
  curDay=d;
  if(sel===prevDow)sel=new Date().getDay();
  if(fDate===prev)fDate=null;
  if($('wDate').value===prev)$('wDate').value=d;
  $('todayLbl').textContent=new Date().toLocaleDateString('tr-TR',{weekday:'long',day:'numeric',month:'long'});
  renderAll();
  for(const s of SUBS)if(s.day)s.day(prev,d);
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkDay()});
window.addEventListener('focus',checkDay);
setInterval(checkDay,60000);
window.addEventListener('online',stNow);window.addEventListener('offline',stNow);
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
/* Tarayıcının #adres ile sayfayı ortadan açmasını engelle: ekranlar her zaman en üstten başlar */
if('scrollRestoration' in history)history.scrollRestoration='manual';
window.addEventListener('load',()=>setTimeout(()=>window.scrollTo(0,0),0));
