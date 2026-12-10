'use strict';
/* Y Takvim — Y'nin alt uygulaması: ay görünümü, etkinlikler (saat, tekrar, renk, not) ve o günün Y Fit özeti.
   Ortak araçlar (core.js): $, esc, db, SUBS, undoBar. Y Fit verisi (cut.js/food.js: S, PLAN_OF, WK, C, fmt, today, dayLog, sums) sadece okunur.
   Firestore: users/{uid}/apps/takvim : {v:1, t, e:{<id>:"<JSON>"}}
   Etkinlik: {n:başlık, d:"YYYY-AA-GG", s?:"SS:DD" başlangıç, b?:"SS:DD" bitiş, r?:"g"|"h"|"a"|"y" (her gün/hafta/ay/yıl),
   u?:"YYYY-AA-GG" tekrarın son günü, x?:["YYYY-AA-GG"] tekrardan çıkarılan günler, c?:0–5 renk, not?:metin}
   Her etkinlik ana belgede ayrı bir alan olarak merge ile yazılır (silme: FieldValue.delete()):
   iki cihaz farklı etkinlikleri değiştirirse ikisi de kalır. Kurallar en fazla 2000 etkinliğe izin verir. */
const TK_VIEWS=['takvim','etkinlik'];
const TK_COL=['#7c3aed','#2563eb','#059669','#d97706','#dc2626','#db2777'];
const TK_COLN=['Mor','Mavi','Yeşil','Turuncu','Kırmızı','Pembe'];
const TK_REP={'':'Tekrarlanmaz',g:'Her gün',h:'Her hafta',a:'Her ay',y:'Her yıl'};
const TK_MAX=2000,TK_ISO=/^\d{4}-\d{2}-\d{2}$/,TK_HM=/^\d{2}:\d{2}$/;
let TK={},tkRef=null,tkUnsub=null,tkMeta=null,tkLoaded=false;
let tkMon=null,tkSel=null,tkEdit=null,tkCol=0;

const tkDate=d=>{const [y,m,dd]=d.split('-').map(Number);return new Date(y,m-1,dd)};
const tkC=e=>TK_COL[Number.isInteger(e.c)&&e.c>=0&&e.c<TK_COL.length?e.c:0];
/* Veritabanından gelen etkinliği temizle: bilinmeyen/bozuk alanlar atılır */
function tkClean(e){
  if(!e||typeof e!=='object'||typeof e.n!=='string'||!TK_ISO.test(e.d||''))return null;
  const o={n:e.n.slice(0,80),d:e.d};
  if(TK_HM.test(e.s||''))o.s=e.s;
  if(o.s&&TK_HM.test(e.b||''))o.b=e.b;
  if(TK_REP[e.r]&&e.r){o.r=e.r;if(TK_ISO.test(e.u||''))o.u=e.u;if(Array.isArray(e.x))o.x=e.x.filter(x=>TK_ISO.test(x))}
  if(Number.isInteger(e.c)&&e.c>0&&e.c<TK_COL.length)o.c=e.c;
  if(typeof e.not==='string'&&e.not)o.not=e.not.slice(0,500);
  return o;
}
const tkParse=m=>{const o={};for(const [id,x] of Object.entries((m&&m.e)||{})){let e=null;try{e=tkClean(JSON.parse(x))}catch(_){}if(e)o[id]=e}return o};
/* Etkinlik bu güne düşüyor mu (tekrarlar dahil) */
function tkOn(e,d){
  if(d<e.d||(e.u&&d>e.u))return false;
  if(e.x&&e.x.includes(d))return false;
  if(d===e.d)return true;
  const a=e.d.split('-'),b=d.split('-');
  if(e.r==='g')return true;
  if(e.r==='h')return tkDate(d).getDay()===tkDate(e.d).getDay();
  if(e.r==='a')return a[2]===b[2];
  if(e.r==='y')return a[1]===b[1]&&a[2]===b[2];
  return false;
}
const tkDay=d=>Object.entries(TK).filter(([,e])=>tkOn(e,d)).map(([id,e])=>Object.assign({id},e)).sort((p,q)=>(p.s||'')<(q.s||'')?-1:(p.s||'')>(q.s||'')?1:p.n.localeCompare(q.n,'tr'));
async function tkRead(r){const s=await r.get();return s.exists?{etkinlikler:tkParse(s.data())}:null}

/* ---------- Kayıt ---------- */
function tkSt(){
  const el=$('tkSt');if(!tkRef){el.textContent='';return}
  if(!tkLoaded){el.textContent=navigator.onLine?'Yükleniyor…':'Çevrimdışı · yükleniyor…';return}
  const pend=tkMeta&&tkMeta.hasPendingWrites;
  el.textContent=!navigator.onLine?(pend?'Çevrimdışı · sonra gönderilecek':'Çevrimdışı'):(pend?'Kaydediliyor…':'Kaydedildi');
}
function tkWrite(id,val){
  if(!tkRef)return;
  tkRef.set({v:1,t:Date.now(),e:{[id]:val}},{merge:true}).catch(()=>{$('tkSt').textContent='Kaydedilemedi'});
  tkSt();
}
function tkPut(id,e){TK[id]=e;tkRender();tkWrite(id,JSON.stringify(e))}
function tkDel(id){delete TK[id];tkRender();tkWrite(id,firebase.firestore.FieldValue.delete())}
function tkStart(uid){
  tkStop();
  tkRef=db.collection('users').doc(uid).collection('apps').doc('takvim');
  tkUnsub=tkRef.onSnapshot({includeMetadataChanges:true},snap=>{
    TK=tkParse(snap.exists?snap.data():null);tkMeta=snap.metadata;tkLoaded=true;tkSt();tkRender();
  },()=>{$('tkSt').textContent='Veriler okunamadı'});
  tkSt();
}
function tkStop(){if(tkUnsub)tkUnsub();tkUnsub=null;tkRef=null;tkMeta=null;tkLoaded=false;TK={};tkSt();tkRender()}
window.addEventListener('online',tkSt);window.addEventListener('offline',tkSt);

/* ---------- Y Fit özeti (sadece okunur) ---------- */
function tkFit(d){
  const out={sets:0,plan:null,kg:null,food:null};
  if(typeof S!=='object'||!S)return out;
  const st=S.sets&&S.sets[d];
  if(st&&typeof st==='object')for(const v of Object.values(st))if(Array.isArray(v))out.sets+=v.filter(Boolean).length;
  const p=PLAN_OF(tkDate(d).getDay());if(p)out.plan=WK()[p];
  const w=(S.w||[]).find(x=>x.d===d);if(w)out.kg=w.kg;
  const l=dayLog(d);if(l.length)out.food=sums(l);
  return out;
}

/* ---------- Ay görünümü ---------- */
const TK_WD=['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'];
function tkRender(){
  if(!tkSel){tkSel=today();tkMon=tkSel.slice(0,7)}
  const [y,m]=tkMon.split('-').map(Number),first=new Date(y,m-1,1),t=today();
  $('tkMonth').textContent=first.toLocaleDateString('tr-TR',{month:'long',year:'numeric'});
  const off=(first.getDay()+6)%7,cells=Math.ceil((off+new Date(y,m,0).getDate())/7)*7;
  let h='';
  for(let i=0;i<cells;i++){
    const dt=new Date(y,m-1,1-off+i),d=fmt(dt),ev=tkDay(d),fit=tkFit(d).sets>0;
    const lbl=dt.toLocaleDateString('tr-TR',{day:'numeric',month:'long',weekday:'long'})+(ev.length?', '+ev.length+' etkinlik':'')+(fit?', antrenman yapıldı':'');
    h+=`<button type="button" data-tkd="${d}" class="${dt.getMonth()!==m-1?'out':''}${d===t?' now':''}${d===tkSel?' sel':''}" aria-pressed="${d===tkSel}" aria-label="${esc(lbl)}"><span class="num">${dt.getDate()}</span><span class="dots">${ev.slice(0,3).map(e=>`<i style="background:${tkC(e)}"></i>`).join('')}${fit?'<b></b>':''}</span></button>`;
  }
  $('tkGrid').innerHTML=h;
  tkRenderDay();
}
function tkRenderDay(){
  const d=tkSel,t=today();
  $('tkDayH').textContent=tkDate(d).toLocaleDateString('tr-TR',{weekday:'long',day:'numeric',month:'long'})+(d===t?' · bugün':'');
  const ev=tkDay(d);
  $('tkList').innerHTML=ev.length?ev.map(e=>`<button type="button" class="tkev" data-tke="${esc(e.id)}" style="--c:${tkC(e)}"><span class="tm num">${e.s?esc(e.s)+(e.b?'<br>'+esc(e.b):''):'Tüm gün'}</span><span class="tb"><b>${esc(e.n)}</b>${e.not?`<span class="mute">${esc(e.not)}</span>`:''}${e.r?`<small class="mute">${esc(TK_REP[e.r])}</small>`:''}</span></button>`).join(''):'<p class="mute tkempty">Bu gün için etkinlik yok.</p>';
  /* Y Fit: yapılan antrenman, planlanan antrenman (bugün ve sonrası), kilo, beslenme */
  const f=tkFit(d),rows=[];
  if(f.sets)rows.push(['Antrenman',f.sets+' set yapıldı'+(f.plan?' · '+f.plan.n:''),'bugun']);
  else if(f.plan&&d>=t)rows.push(['Antrenman',f.plan.n+(C().times[tkDate(d).getDay()]?' · '+C().times[tkDate(d).getDay()]:'')+' (plan)','bugun']);
  if(f.kg!=null)rows.push(['Kilo',nf(f.kg)+' kg','kilo']);
  if(f.food)rows.push(['Beslenme',nk(Math.round(f.food.kcal))+' kcal · '+nk(Math.round(f.food.p))+' g protein','menu']);
  $('tkFit').hidden=!rows.length;
  $('tkFitL').innerHTML=rows.map(([k,v,go])=>`<button type="button" class="tkfr" data-tkgo="${go}"><span class="mute">${k}</span><b>${esc(v)}</b></button>`).join('');
}
$('tkGrid').addEventListener('click',e=>{
  const b=e.target.closest('[data-tkd]');if(!b)return;
  tkSel=b.dataset.tkd;tkMon=tkSel.slice(0,7);tkRender();
});
function tkShift(n){
  const [y,m]=tkMon.split('-').map(Number),d=new Date(y,m-1+n,1);
  tkMon=fmt(d).slice(0,7);const t=today();tkSel=t.slice(0,7)===tkMon?t:tkMon+'-01';tkRender();
}
$('tkPrev').addEventListener('click',()=>tkShift(-1));
$('tkNext').addEventListener('click',()=>tkShift(1));
$('tkToday').addEventListener('click',()=>{tkSel=today();tkMon=tkSel.slice(0,7);tkRender()});
$('tkList').addEventListener('click',e=>{
  const b=e.target.closest('[data-tke]');if(!b||!TK[b.dataset.tke])return;
  tkEdit={id:b.dataset.tke,d:tkSel};location.hash='etkinlik';
});
$('tkAdd').addEventListener('click',()=>{tkEdit=null;location.hash='etkinlik'});
/* Y Fit satırına dokununca o günü Y Fit'te aç */
$('tkFitL').addEventListener('click',e=>{
  const b=e.target.closest('[data-tkgo]');if(!b)return;
  const go=b.dataset.tkgo,d=tkSel,dow=tkDate(d).getDay();
  if(go==='menu')fDate=d;
  if(go==='bugun'&&dateFor(dow)===d)sel=dow;
  if(go==='kilo')$('wDate').value=d;
  renderAll();location.hash=go;
});

/* ---------- Etkinlik formu ---------- */
function tkColUI(){for(const b of document.querySelectorAll('#tkCols [data-tkc]')){const on=+b.dataset.tkc===tkCol;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}}
$('tkCols').innerHTML=TK_COL.map((c,i)=>`<button type="button" data-tkc="${i}" style="background:${c}" aria-label="${TK_COLN[i]}"></button>`).join('');
$('tkCols').addEventListener('click',e=>{const b=e.target.closest('[data-tkc]');if(b){tkCol=+b.dataset.tkc;tkColUI()}});
function tkRepUI(){const r=$('tkR').value;$('tkUW').hidden=!r}
$('tkR').addEventListener('change',tkRepUI);
function tkOpenForm(){
  const e=tkEdit&&TK[tkEdit.id];
  if(tkEdit&&!e)tkEdit=null;
  $('tkFormH').textContent=e?'Etkinliği düzenle':'Yeni etkinlik';
  $('tkN').value=e?e.n:'';$('tkD').value=e?e.d:(tkSel||today());
  $('tkS').value=e&&e.s||'';$('tkB').value=e&&e.b||'';
  $('tkR').value=e&&e.r||'';$('tkU').value=e&&e.u||'';
  $('tkNot').value=e&&e.not||'';tkCol=e&&e.c||0;
  $('tkErr').textContent='';tkColUI();tkRepUI();
  $('tkDelW').hidden=!e;
  $('tkDelOne').hidden=!(e&&e.r);
  $('tkDelAll').textContent=e&&e.r?'Tümünü sil':'Sil';
}
$('tkForm').addEventListener('submit',ev=>{
  ev.preventDefault();
  const err=t=>{$('tkErr').textContent=t};
  const n=$('tkN').value.trim(),d=$('tkD').value,s=$('tkS').value,b=$('tkB').value,r=$('tkR').value,u=$('tkU').value,not=$('tkNot').value.trim();
  if(!n)return err('Bir başlık yaz.');
  if(!TK_ISO.test(d))return err('Bir tarih seç.');
  if(b&&!s)return err('Bitiş saati için başlangıç saatini de yaz.');
  if(s&&b&&b<=s)return err('Bitiş saati başlangıçtan sonra olmalı.');
  if(r&&u&&u<d)return err('Tekrarın son günü başlangıçtan önce olamaz.');
  const old=tkEdit&&TK[tkEdit.id];
  if(!old&&Object.keys(TK).length>=TK_MAX)return err('En fazla '+TK_MAX+' etkinlik kaydedebilirsin. Eskileri sil.');
  const e={n:n.slice(0,80),d};
  if(s)e.s=s;if(s&&b)e.b=b;
  if(r){e.r=r;if(u)e.u=u;if(old&&old.r&&old.x){const x=old.x.filter(x=>x>d);if(x.length)e.x=x}}
  if(tkCol)e.c=tkCol;
  if(not)e.not=not.slice(0,500);
  const id=old?tkEdit.id:Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  tkSel=d;tkMon=d.slice(0,7);tkEdit=null;
  tkPut(id,e);
  location.hash='takvim';
});
/* Takvime dön, sonra geri al çubuğunu göster (adres değişince core.js çubuğu gizler; bu dinleyici ondan sonra çalışır) */
function tkBack(fn){window.addEventListener('hashchange',fn,{once:true});location.hash='takvim'}
$('tkDelAll').addEventListener('click',()=>{
  const id=tkEdit&&tkEdit.id,old=id&&TK[id];if(!old)return;
  tkEdit=null;tkDel(id);
  tkBack(()=>undoBar('Etkinlik silindi.',()=>tkPut(id,old)));
});
$('tkDelOne').addEventListener('click',()=>{
  const id=tkEdit&&tkEdit.id,old=id&&TK[id],d=tkEdit&&tkEdit.d;if(!old||!old.r)return;
  tkEdit=null;
  tkPut(id,Object.assign({},old,{x:(old.x||[]).filter(x=>x!==d).concat(d).sort()}));
  tkBack(()=>undoBar('Sadece bu gün silindi.',()=>tkPut(id,old)));
});

SUBS.push({screen:'tk',views:TK_VIEWS,
  open(h){
    $('tkBack').href=h==='etkinlik'?'#takvim':'#ana';
    $('tkBack').setAttribute('aria-label',h==='etkinlik'?'Takvime dön':'Ana menü');
    $('tkAdd').hidden=h==='etkinlik';
    if(h==='etkinlik')tkOpenForm();else tkRender();
  },
  start(uid){tkStart(uid)},
  stop(){tkStop()},
  day(prev,d){if(tkSel===prev){tkSel=d;tkMon=d.slice(0,7)}tkRender()}
});
