'use strict';
/* Sürüm: elle değiştirme; birleştirmeden sonra npm run surum artırır (bkz. degisiklikler/README.md). */
const APP_VERSION='1.27.1';
/* Y çekirdeği: ayarlar, yardımcılar, uygulama rafı, yönlendirme, Firebase, giriş/kayıt, doğrulama, hesap silme. Yüklenme sırası: core.js → ai.js → alt uygulamalar (apps/*) → main.js */
/* Firebase web ayarları: Firebase konsolu → Project settings → Your apps → firebaseConfig */
const FIREBASE_CONFIG={
 apiKey:"AIzaSyD0i1JEOQ6mk3FEtj9Tp6x-KzoiIzZfrB4",
 authDomain:"y623-1a1c9.firebaseapp.com",
 projectId:"y623-1a1c9",
 storageBucket:"y623-1a1c9.firebasestorage.app",
 messagingSenderId:"201048886516",
 appId:"1:201048886516:web:d843bad6928d021c5b62a1"
};

/* Başka bir sitenin içinde (iframe) açılırsa gösterme: tıklama tuzağına (clickjacking) karşı */
if(window.top!==window.self){document.documentElement.style.display='none';try{window.top.location.href=location.href}catch(e){}}
const $=id=>document.getElementById(id);
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- Uygulama rafı: yeni uygulamalar buraya eklenir ---------- */
const APPS=[
 {id:'cut',doc:'cutplan',subs:['ay'],read:r=>cutRead(r),name:'Y Fit',desc:'Antrenman, kilo ve menü',open:'#bugun',color:'#7c3aed',icon:'<path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/>'},
 {id:'takvim',doc:'takvim',read:r=>tkRead(r),name:'Y Takvim',desc:'Etkinlikler ve Y Fit günlerin',open:'#takvim',color:'#0e7490',icon:'<rect x="4" y="5" width="16" height="15" rx="2.5" stroke="#fff" stroke-width="2" fill="none"/><path d="M4 10h16M9 3v4M15 3v4" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>'}
];
$('apps').innerHTML=APPS.map(a=>`<a class="tile" href="${a.open}"><span class="ic" style="background:${a.color}"><svg viewBox="0 0 24 24" width="30" height="30">${a.icon}</svg></span><b>${esc(a.name)}</b><span>${esc(a.desc)}</span></a>`).join('')+'<div class="tile soon" aria-disabled="true"><span class="ic"></span><b>Yeni uygulama</b><span>Yakında</span></div>';

/* ---------- Ekranlar ve yönlendirme ----------
   Her alt uygulama kendi dosyasında SUBS.push({screen, views, open(h), start(uid), stop()}) ile kaydolur:
   screen = .screen kimliği, views = adres (#görünüm) listesi; görünüm öğeleri #v-<ad>. start/stop oturum açılınca/kapanınca çağrılır. */
const SUBS=[];
const subOf=h=>SUBS.find(s=>s.views.includes(h));
const subsStop=()=>{for(const s of SUBS)if(s.stop)s.stop()};
let user=null,ready=false;
function show(id){for(const s of document.querySelectorAll('.screen'))s.classList.toggle('on',s.id===id)}
let lastView='ana';
function route(){
  if(!ready){show('splash');return}
  if(!user){show('auth');return}
  if(!user.emailVerified&&!user.isAnonymous){$('vMail').textContent=user.email;show('verify');return}
  const h=location.hash.slice(1);
  if(h!=='hesap')lastView=h||'ana';
  const sub=subOf(h);
  if(sub){
    show(sub.screen);
    for(const id of sub.views)$('v-'+id).classList.toggle('on',id===h);
    sub.open(h);
  }else if(h==='hesap')show('s-hesap');
  else show('home');
  window.scrollTo(0,0);requestAnimationFrame(()=>window.scrollTo(0,0));
}
window.addEventListener('hashchange',route);
/* Kaydet/uygula sonrası dönüş: geldiğimiz ekran hedeflerden biriyse geri gidilir (telefonun geri tuşu formu yeniden açmasın),
   değilse form adresi geçmişte hedefle değiştirilir. */
let navFrom='';
window.addEventListener('hashchange',e=>{try{navFrom=new URL(e.oldURL).hash.slice(1)}catch(x){navFrom=''}});
function navDone(to,from){if((from||[to]).includes(navFrom)&&history.length>1)history.back();else location.replace('#'+to)}

/* ---------- Uygulamayı yükle ve paylaş ----------
   Android/Chrome: tarayıcı kurulabilir sayfada beforeinstallprompt verir; saklayıp düğmeye basınca tek dokunuşla kurulum açılır.
   iPhone/iPad: bu olay yok; "Paylaş → Ana Ekrana Ekle" adımları gösterilir. Uygulama zaten kuruluysa (standalone) kartlar gizli.
   "Şimdi değil" giriş ve ana ekrandaki kartları kapatır; Hesap ekranındaki kart hep kalır. */
const SITE_URL='https://elaziz623.github.io/y/';
let instEvt=null,instDone=false;
const isStandalone=()=>instDone||(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;
const isIOS=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const instOff=()=>{try{return localStorage.getItem('y-inst-off')==='1'}catch(e){return false}};
function instUI(){
  const sa=isStandalone(),ios=!sa&&isIOS(),can=!sa&&!!instEvt;
  for(const c of document.querySelectorAll('.inst')){
    const banner=!!c.querySelector('.instOff');
    c.hidden=sa||(banner&&(instOff()||!(can||ios)));
    c.querySelector('.instGo').hidden=!can;
    c.querySelector('.instIos').hidden=!ios;
    c.querySelector('.instAlt').hidden=can||ios;
  }
}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();instEvt=e;instUI()});
window.addEventListener('appinstalled',()=>{instEvt=null;instDone=true;instUI()});
for(const b of document.querySelectorAll('.instGo'))b.addEventListener('click',async()=>{
  const e=instEvt;if(!e)return;
  instEvt=null;
  try{await e.prompt();const r=await e.userChoice;if(r&&r.outcome==='accepted')instDone=true}catch(x){}
  instUI();
});
for(const b of document.querySelectorAll('.instOff'))b.addEventListener('click',()=>{try{localStorage.setItem('y-inst-off','1')}catch(e){}instUI()});
instUI();
$('shareBtn').addEventListener('click',async()=>{
  const m=$('shareMsg');m.textContent='';
  if(navigator.share){
    try{await navigator.share({title:'Y',text:'Y uygulaması: antrenman, kilo ve beslenme takibi.',url:SITE_URL});return}
    catch(x){if(x&&x.name==='AbortError')return}
  }
  try{await navigator.clipboard.writeText(SITE_URL);m.textContent='Bağlantı kopyalandı.'}
  catch(x){m.textContent='Bağlantı: '+SITE_URL}
});

/* ---------- Firebase ---------- */
let auth=null,db=null;
const hasCfg=FIREBASE_CONFIG&&FIREBASE_CONFIG.apiKey;
if(hasCfg&&window.firebase){
  firebase.initializeApp(FIREBASE_CONFIG);
  auth=firebase.auth();db=firebase.firestore();auth.languageCode='tr';
  db.enablePersistence({synchronizeTabs:true}).catch(()=>{});
}

/* ---------- Giriş / kayıt ---------- */
let mode='in';
const ERR={'auth/invalid-credential':'E-posta ya da şifre hatalı.','auth/wrong-password':'E-posta ya da şifre hatalı.','auth/user-not-found':'Bu e-postayla bir hesap yok.','auth/email-already-in-use':'Bu e-postayla zaten bir hesap var. Giriş yapmayı dene.','auth/weak-password':'Şifre en az 8 karakter olmalı.','auth/password-does-not-meet-requirements':'Şifre en az 8 karakter olmalı.','auth/invalid-email':'Geçerli bir e-posta adresi yaz.','auth/too-many-requests':'Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.','auth/network-request-failed':'İnternet bağlantısı yok gibi görünüyor.','auth/missing-password':'Şifreni yaz.','auth/requires-recent-login':'Güvenlik için çıkış yapıp tekrar giriş yap, sonra yeniden dene.','auth/credential-already-in-use':'Bu e-postayla zaten bir hesap var. Başka bir e-posta dene.','auth/operation-not-allowed':'Misafir girişi şu an kapalı. E-postayla hesap oluşturabilirsin.','auth/admin-restricted-operation':'Misafir girişi şu an kapalı. E-postayla hesap oluşturabilirsin.'};
const errMsg=e=>ERR[e&&e.code]||'Bir sorun oluştu. Tekrar dene.';
function setMode(m){
  mode=m;$('tIn').classList.toggle('on',m==='in');$('tUp').classList.toggle('on',m==='up');
  $('tIn').setAttribute('aria-selected',m==='in');$('tUp').setAttribute('aria-selected',m==='up');
  $('aPass2W').hidden=m!=='up';$('aBtn').textContent=m==='in'?'Giriş yap':'Hesap oluştur';
  $('aPass').autocomplete=m==='in'?'current-password':'new-password';$('aErr').textContent='';$('aMsg').textContent='';
}
$('tIn').addEventListener('click',()=>setMode('in'));
$('tUp').addEventListener('click',()=>setMode('up'));
$('aForm').addEventListener('submit',async e=>{
  e.preventDefault();$('aErr').textContent='';$('aMsg').textContent='';
  if(!auth){$('aErr').textContent='Uygulama henüz hesap servisine bağlanmadı.';return}
  const mail=$('aMail').value.trim(),pw=$('aPass').value;
  if(mode==='up'&&pw!==$('aPass2').value){$('aErr').textContent='Şifreler aynı değil.';return}
  /* Firebase şifre kuralıyla aynı: yeni hesapta en az 8 karakter. Eski hesaplar 6 karakterle girebilir. */
  if(mode==='up'&&pw.length<8){$('aErr').textContent='Şifre en az 8 karakter olmalı.';return}
  $('aBtn').disabled=true;
  try{
    if(mode==='in')await auth.signInWithEmailAndPassword(mail,pw);
    else{const c=await auth.createUserWithEmailAndPassword(mail,pw);await c.user.sendEmailVerification().catch(()=>{})}
    $('aPass').value='';$('aPass2').value='';
    if(!subOf(location.hash.slice(1)))location.hash='ana';
  }catch(x){$('aErr').textContent=errMsg(x)}
  $('aBtn').disabled=false;
});
/* ---------- Misafir (hesapsız) kullanım ----------
   Firebase anonim girişi: veri yine buluta, misafirin kendi uid'i altına yazılır. Misafir sonra e-posta + şifre
   ekleyerek hesaba dönüşür (linkWithCredential: uid aynı kalır, veri kaybolmaz). Misafir oturumu kapanırsa
   (çıkış, uygulama/tarayıcı verisini silme, başka cihaz) o veriye bir daha ulaşılamaz.
   Yapay zeka ve Sorun bildir sadece hesaplılara açık (ücretsiz kota ve kötüye kullanım için). */
const isGuest=()=>!!(user&&user.isAnonymous);
function accUI(){
  const g=isGuest(),mail=g?'Misafir':(user&&user.email)||'';
  $('hMail').textContent=mail;$('accMail').textContent=mail;
  $('gCard').hidden=!g;$('accReset').hidden=g;$('repCard').hidden=g;$('delPassW').hidden=g;
  $('accMailL').textContent=g?'Oturum':'E-posta';
  $('accOut').textContent=g?'Misafir oturumunu kapat':'Çıkış yap';
}
$('aGuest').addEventListener('click',async()=>{
  $('aGErr').textContent='';
  if(!auth){$('aGErr').textContent='Uygulama henüz hesap servisine bağlanmadı.';return}
  $('aGuest').disabled=true;
  try{await auth.signInAnonymously();if(!subOf(location.hash.slice(1)))location.hash='ana'}
  catch(x){$('aGErr').textContent=errMsg(x)}
  $('aGuest').disabled=false;
});
$('gForm').addEventListener('submit',async e=>{
  e.preventDefault();$('gMsg').textContent='';
  if(!isGuest())return;
  const mail=$('gMail').value.trim(),pw=$('gPass').value;
  if(!mail){$('gMsg').textContent='Geçerli bir e-posta adresi yaz.';return}
  if(pw.length<8){$('gMsg').textContent='Şifre en az 8 karakter olmalı.';return}
  if(pw!==$('gPass2').value){$('gMsg').textContent='Şifreler aynı değil.';return}
  $('gGo').disabled=true;
  try{
    const c=await user.linkWithCredential(firebase.auth.EmailAuthProvider.credential(mail,pw));
    user=c.user||auth.currentUser;
    await user.sendEmailVerification().catch(()=>{});
    $('gPass').value='';$('gPass2').value='';
    accUI();if(location.hash==='#ana')route();else location.hash='ana';
  }catch(x){$('gMsg').textContent=errMsg(x)}
  $('gGo').disabled=false;
});

$('aForgot').addEventListener('click',async()=>{
  $('aErr').textContent='';const mail=$('aMail').value.trim();
  if(!mail){$('aErr').textContent='Önce e-posta adresini yaz.';return}
  if(!auth)return;
  try{await auth.sendPasswordResetEmail(mail);$('aMsg').textContent='Şifre sıfırlama bağlantısını '+mail+' adresine gönderdik. Gereksiz (spam) klasörüne de bak.'}
  catch(x){$('aErr').textContent=errMsg(x)}
});
/* Çıkış: önce bekleyen kayıtlar gönderilir (internet yoksa ikinci dokunuşta yine de çıkılır),
   sonra telefondaki Firestore kopyası (IndexedDB) silinir; ortak telefonda sonraki kişi eski veriyi göremez. */
let outForce=false;
async function signOutClean(force){
  if(!auth)return;
  if(db&&!force){
    const ok=await Promise.race([db.waitForPendingWrites().then(()=>true,()=>true),new Promise(r=>setTimeout(()=>r(false),4000))]);
    if(!ok)return false;
  }
  subsStop();
  try{await auth.signOut()}catch(x){}
  try{await db.terminate();await db.clearPersistence()}catch(x){}
  try{localStorage.removeItem('cutplan-v1');localStorage.removeItem('y-migrated');localStorage.removeItem('y-rep-last');for(const k of Object.keys(localStorage))if(k.startsWith('y-hedef-')||k.startsWith('y-tk-'))localStorage.removeItem(k)}catch(x){}
  location.hash='';location.reload();
  return true;
}
let guestOutAsk=false;
$('accOut').addEventListener('click',async()=>{
  if(isGuest()){
    if(!guestOutAsk){guestOutAsk=true;$('accMsg').textContent='Misafir oturumunu kapatırsan tüm verilerin kalıcı olarak silinir. Korumak için yukarıdan hesap oluştur. Yine de kapatmak için tekrar dokun.';return}
    $('accOut').disabled=true;$('accMsg').textContent='Kapatılıyor…';
    try{await wipeAccount();await signOutClean(true)}
    catch(x){await signOutClean(true)}
    return;
  }
  $('accOut').disabled=true;$('accMsg').textContent='Çıkış yapılıyor…';
  const r=await signOutClean(outForce);
  if(r===false){outForce=true;$('accMsg').textContent='Bazı değişiklikler henüz gönderilmedi (internet yok). İnternete bağlanınca tekrar dene ya da yine de çıkmak için tekrar dokun; gönderilmeyenler kaybolur.'}
  $('accOut').disabled=false;
});
$('accReset').addEventListener('click',async()=>{
  if(!auth||!user)return;
  try{await auth.sendPasswordResetEmail(user.email);$('accMsg').textContent='Bağlantıyı '+user.email+' adresine gönderdik.'}catch(x){$('accMsg').textContent=errMsg(x)}
});

/* ---------- E-posta doğrulama ---------- */
$('vDone').addEventListener('click',async()=>{
  if(!user)return;$('vMsg').textContent='Kontrol ediliyor…';
  try{await user.reload();user=auth.currentUser;
    if(user.emailVerified){await user.getIdToken(true);$('vMsg').textContent='';db.collection('users').doc(user.uid).set({email:user.email,created:Date.now()},{merge:true}).catch(()=>{});start(user);route()}
    else $('vMsg').textContent='Henüz doğrulanmamış görünüyor. E-postadaki bağlantıya dokunduğundan emin ol.'}
  catch(x){$('vMsg').textContent=errMsg(x)}
});
$('vResend').addEventListener('click',async()=>{
  if(!user)return;
  try{await user.sendEmailVerification();$('vMsg').textContent='Bağlantıyı tekrar gönderdik.'}catch(x){$('vMsg').textContent=errMsg(x)}
});
$('vOut').addEventListener('click',()=>signOutClean(true));

/* ---------- Hesap silme ---------- */
/* Tüm uygulama verisini ve Firebase hesabını siler (misafir oturumu kapatılırken de kullanılır). */
async function wipeAccount(){
  subsStop();
  const u=db.collection('users').doc(user.uid);
  for(const a of APPS){
    if(!a.doc)continue;
    const d=u.collection('apps').doc(a.doc);
    for(const c of a.subs||[]){const q=await d.collection(c).get();for(const x of q.docs)await x.ref.delete()}
    await d.delete();
  }
  await u.delete();
  /* Bu cihazdaki ilerleme fotoğrafları (sadece IndexedDB'de, bkz. apps/cut-plani/vucut.js) */
  if(typeof fotoWipe==='function')await fotoWipe(user.uid).catch(()=>{});
  await user.delete();
}
$('delOpen').addEventListener('click',()=>{$('delForm').hidden=false;$('delOpen').hidden=true;$('delMsg').textContent=''});
$('delCancel').addEventListener('click',()=>{$('delForm').hidden=true;$('delOpen').hidden=false;$('delPass').value='';$('delWord').value='';$('delMsg').textContent=''});
$('delForm').addEventListener('submit',async e=>{
  e.preventDefault();$('delMsg').textContent='';
  if(!user)return;
  if($('delWord').value.trim().toLocaleUpperCase('tr-TR')!=='SİL'){$('delMsg').textContent='Onay kutusuna SİL yaz.';return}
  $('delGo').disabled=true;$('delMsg').textContent='Siliniyor…';
  let wiping=false;
  try{
    if(!isGuest())await user.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(user.email,$('delPass').value));
    wiping=true;await wipeAccount();
    await signOutClean(true);
  }catch(x){
    $('delMsg').textContent=errMsg(x);
    /* Silme yarıda kaldıysa (ör. internet koptu) uygulamalar yeniden dinlemeye başlar; ekran boş kalmaz */
    if(wiping&&auth.currentUser)start(auth.currentUser);
  }
  $('delGo').disabled=false;
});

/* ---------- Verilerimi indir ---------- */
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
$('expBtn').addEventListener('click',async()=>{
  if(!user||!db)return;
  $('expBtn').disabled=true;$('expMsg').textContent='Hazırlanıyor…';
  try{
    const u=db.collection('users').doc(user.uid),veriler={};
    for(const a of APPS){
      if(!a.doc)continue;
      const r=u.collection('apps').doc(a.doc);
      if(a.read){const v=await a.read(r);if(v)veriler[a.doc]=v;continue}
      const s=await r.get();
      if(s.exists){const d=s.data();try{veriler[a.doc]=JSON.parse(d.data)}catch(x){veriler[a.doc]=d}}
    }
    const out={uygulama:'Y',surum:APP_VERSION,indirilme:new Date().toISOString(),eposta:user.email||null,veriler};
    const url=URL.createObjectURL(new Blob([JSON.stringify(out,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='y-verilerim-'+ymd(new Date())+'.json';
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
    $('expMsg').textContent='Dosya indirildi. Telefonunda İndirilenler klasörüne bak.';
  }catch(x){$('expMsg').textContent='İndirilemedi. İnternet bağlantını kontrol edip tekrar dene.'}
  $('expBtn').disabled=false;
});

/* ---------- Sorun bildir ---------- */
$('repForm').addEventListener('submit',async e=>{
  e.preventDefault();$('repMsg').textContent='';
  if(!user||!db||isGuest())return;
  const text=$('repText').value.trim();
  if(text.length<5){$('repMsg').textContent='Ne olduğunu birkaç kelimeyle yaz.';return}
  let last=0;try{last=+localStorage.getItem('y-rep-last')||0}catch(x){}
  if(Math.floor(Date.now()/600000)===Math.floor(last/600000)){$('repMsg').textContent='Az önce bir bildirim gönderdin. 10 dakika sonra tekrar dene.';return}
  $('repGo').disabled=true;$('repMsg').textContent='Gönderiliyor…';
  const rep={uid:user.uid,email:user.email,text:text.slice(0,1000),version:APP_VERSION,view:String(lastView).slice(0,30),ua:navigator.userAgent.slice(0,300),screen:innerWidth+'x'+innerHeight,created:Date.now()};
  try{
    /* Belge adı uid_10dakika: kurallar kullanıcı başına 10 dakikada en fazla 1 bildirime izin verir */
    const sent=db.collection('reports').doc(user.uid+'_'+Math.floor(rep.created/600000)).set(rep);
    const r=await Promise.race([sent.then(()=>'ok'),new Promise(res=>setTimeout(()=>res('bekliyor'),8000))]);
    try{localStorage.setItem('y-rep-last',String(Date.now()))}catch(x){}
    $('repText').value='';
    $('repMsg').textContent=r==='ok'?'Teşekkürler, bildirimin gönderildi.':'Bildirimin kaydedildi, internet bağlantısı gelince gönderilecek.';
  }catch(x){$('repMsg').textContent='Gönderilemedi. Birkaç dakika sonra tekrar dene.'}
  $('repGo').disabled=false;
});

/* ---------- Geri al çubuğu: silme işlemlerinden sonra birkaç saniye görünür ---------- */
let undoFn=null,undoTimer=null;
function undoBar(text,fn){
  undoFn=fn;$('undoT').textContent=text;$('undo').hidden=false;
  clearTimeout(undoTimer);undoTimer=setTimeout(()=>{$('undo').hidden=true;undoFn=null},6000);
}
$('undoB').addEventListener('click',()=>{const f=undoFn;undoFn=null;$('undo').hidden=true;clearTimeout(undoTimer);if(f)f()});
window.addEventListener('hashchange',()=>{$('undo').hidden=true;undoFn=null});

document.getElementById('appVer').textContent='Sürüm '+APP_VERSION;
