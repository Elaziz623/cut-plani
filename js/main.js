'use strict';
/* Başlatma: oturum dinleyicisi ve service worker. */
/* ---------- Oturum ---------- */
renderAll();
function start(u){listen(u.uid)}
if(auth){
  auth.onAuthStateChanged(u=>{
    user=u;ready=true;
    if(u){$('hMail').textContent=u.email;$('accMail').textContent=u.email;if(u.emailVerified)start(u)}
    else{if(unsub)unsub();unsub=null;ref=null;S=blank();renderAll()}
    route();
  });
}else{
  ready=true;route();
  $('aErr').textContent=window.firebase?'Uygulama henüz hesap servisine bağlanmadı.':'Hesap servisine ulaşılamadı. İnternet bağlantını kontrol et.';
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')$('todayLbl').textContent=new Date().toLocaleDateString('tr-TR',{weekday:'long',day:'numeric',month:'long'})});
window.addEventListener('online',()=>{if(ref)st('Kaydedildi')});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
/* Tarayıcının #adres ile sayfayı ortadan açmasını engelle: ekranlar her zaman en üstten başlar */
if('scrollRestoration' in history)history.scrollRestoration='manual';
window.addEventListener('load',()=>setTimeout(()=>window.scrollTo(0,0),0));
