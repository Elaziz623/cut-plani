'use strict';
/* Y Fit — Y'nin alt uygulaması: veri, antrenman, kilo, plan, plan ayarları.
   Ortak araçlar (core.js): $, esc, user, db, route. Firestore: users/{uid}/apps/cutplan (+ alt koleksiyon ay/). */
/* ---------- Y Fit ---------- */
const FULL=['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi'];
const SHORT=['Paz','Pzt','Sal','Çar','Per','Cum','Cmt'];
const W={
 UA:{n:'Upper A',s:'Güç odaklı',x:[['Bench press',4,'5–6'],['Barbell row',4,'6–8'],['Overhead press',3,'6–8'],['Barfiks',3,'6–10'],['Triceps pushdown',3,'10–12'],['Barbell curl',3,'10–12']]},
 LA:{n:'Lower A',s:'Güç odaklı',x:[['Squat',4,'5–6'],['Romanian deadlift',3,'6–8'],['Leg press',3,'10–12'],['Leg curl',3,'10–12'],['Ayakta calf raise',4,'10–15'],['Plank',3,'45–60 sn']]},
 UB:{n:'Upper B',s:'Hacim odaklı',x:[['Incline dumbbell press',4,'8–10'],['Lat pulldown',4,'8–12'],['Seated cable row',3,'10–12'],['Lateral raise',4,'12–15'],['Face pull',3,'12–15'],['Dips / overhead triceps ext.',3,'10–12'],['Hammer curl',3,'10–12']]},
 LB:{n:'Lower B',s:'Hacim odaklı',x:[['Deadlift',3,'4–5'],['Bulgarian split squat',3,'8–10 / bacak'],['Leg extension',3,'12–15'],['Leg curl',3,'12–15'],['Oturarak calf raise',4,'12–15'],['Hanging leg raise',3,'10–15']]}
};
const fmt=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today=()=>fmt(new Date());
const nf=n=>n.toLocaleString('tr-TR',{minimumFractionDigits:1,maximumFractionDigits:1});
const dateFor=dow=>{const d=new Date();const cur=(d.getDay()+6)%7,tgt=(dow+6)%7;d.setDate(d.getDate()-cur+tgt);return fmt(d)};
const pretty=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString('tr-TR',{day:'numeric',month:'short',weekday:'short'})};
const blank=()=>({t:0,w:[],sets:{},kg:{},meals:{},body:{}});
/* Varsayılan (örnek) plan: kullanıcı ayarlardan kaydedince S.cfg kullanılır */
const DEF={goalLo:72,goalHi:74,kcalLo:2200,kcalHi:2400,protLo:150,protHi:170,lossLo:0.5,lossHi:0.7,
 days:{0:'',1:'',2:'UA',3:'LA',4:'',5:'UB',6:'LB'},times:{2:'16:00–17:15',3:'11:00–12:15',5:'11:00–12:15',6:''},
 meals:[['Kahvaltı','3 yumurta, 2 dilim ekmek, 30 g peynir, domates-salatalık',460,31],['Öğle','Izgara tavuk (~150 g), salata, küçük porsiyon pilav',650,50],['Ara öğün','250 g süzme yoğurt, 1 muz',250,26],['Akşam','Izgara köfte, bol salata, yarım ekmek',650,32],['Gece','1 kutu ton balığı (suda), 1 dilim ekmek',250,27]]};
const C=()=>{const c=S.cfg||{};return Object.assign({},DEF,c,{days:Object.assign({},DEF.days,c.days||{}),times:Object.assign({},c.days?{}:DEF.times,c.times||{}),meals:Array.isArray(c.meals)?c.meals:DEF.meals})};
/* Kaydedilmiş antrenman listesi boş olabilir (kullanıcı hepsini sildiyse); örnek antrenmanlar sadece hiç liste yoksa kullanılır */
const WK=()=>(S.cfg&&S.cfg.workouts&&typeof S.cfg.workouts==='object'&&(S.cfg.saved||Object.keys(S.cfg.workouts).length))?S.cfg.workouts:W;
const PLAN_OF=d=>{const id=C().days[d];return id&&WK()[id]?id:null};
const shortN=n=>{n=String(n).replace(/ vücut/gi,'').replace(/\s+/g,'');return n.length>8?n.slice(0,7)+'…':n};
const nk=n=>Number(n).toLocaleString('tr-TR');
/* Hedef türü (cfg.mode, 1.18.0+, isteğe bağlı): 'cut' yağ verme (varsayılan, alan yoksa), 'koru' kilo koruma, 'bulk' kas kazanma.
   Yağ/karbonhidrat hedefleri (cfg.fatLo/fatHi, carbLo/carbHi, g/gün) ve kas kazanmada haftalık artış (cfg.gainLo/gainHi, kg) de isteğe bağlıdır. */
const MODE=c=>c.mode==='koru'||c.mode==='bulk'?c.mode:'cut';
const hasRange=(c,k)=>typeof c[k+'Lo']==='number'&&typeof c[k+'Hi']==='number'&&c[k+'Hi']>0;
/* Y Fit ekranı ve görünümleri (yönlendirme core.js route() → SUBS) */
const CUT_VIEWS=['bugun','kilo','menu','plan','ayarlar','program','hedef','hafta'];
SUBS.push({screen:'cut',views:CUT_VIEWS,
  open(h){
    for(const a of document.querySelectorAll('#cut nav a'))a.classList.toggle('on',a.dataset.v===(h==='hafta'?'menu':h));
    if(h==='kilo'){requestAnimationFrame(drawChart);if(typeof fotoOpen==='function')fotoOpen()}
    if(h==='ayarlar')fillCfg();
    if(h==='program')openProgram();
    if(h==='hedef')openHedef();
    if(h==='hafta')openHafta();
  },
  start(uid){listen(uid)},
  /* Oturum kapanınca (ya da hesap silinirken) dinleme durur, eski kişinin verisi ekrandan ve bellekten silinir */
  stop(){if(unsub)unsub();unsub=null;ref=null;mref=null;cpWait(false);S=blank();renderAll()},
  /* Gün değişimi: "bugün"e bakan ekranlar yeni güne geçer; elle başka bir gün seçildiyse o seçim korunur */
  day(prev,d){
    const [y,m,dd]=prev.split('-').map(Number);
    if(sel===new Date(y,m-1,dd).getDay())sel=new Date().getDay();
    if(fDate===prev)fDate=null;
    if($('wDate').value===prev)$('wDate').value=d;
    $('todayLbl').textContent=new Date().toLocaleDateString('tr-TR',{weekday:'long',day:'numeric',month:'long'});
    renderAll();
  }
});
let S=blank(),sel=new Date().getDay(),ref=null,unsub=null,mref=null;
const st=t=>{$('saveSt').textContent=t};

/* ---------- Kayıt biçimi (v2) ----------
   Ana belge  users/{uid}/apps/cutplan : {v:2, t, cfg:"json", foods:"json", kg:"json", w:{gün:kg}, data:"ayna", hplan?:"json"}
   hplan (isteğe bağlı): yapay zekâ ile hazırlanan haftalık yemek planı ve market listesi (bkz. hafta.js).
   Ay belgesi users/{uid}/apps/cutplan/ay/{YYYY-AA} : {t, log:{gün:"json"}, sets:{gün:"json"}, meals:{gün:"json"}, body?:{gün:"json"}}
   body (1.28+, isteğe bağlı): o günün su/uyku/ölçüleri {su?:ml, uy?:saat, uk?:1–5 uyku kalitesi, bel?, gog?, kol?:cm} (bkz. vucut.js).
   Eski uygulamalar ve köprü body'yi okumaz; merge ile yazdıkları için silmezler de.
   Kaydederken sadece değişen parçalar merge ile yazılır: iki cihaz farklı parçaları değiştirirse ikisi de kalır,
   büyüyen günlük veri aylara bölündüğü için hiçbir belge 1 MB sınırına yaklaşmaz.
   "data": eski sürümler için ayna (ayarlar, yemeklerim, kilo); yeni sürüm okumaz. v:2 yoksa belge eski biçimdedir
   (tek JSON metni) ve ilk fırsatta yeni biçime çevrilir. Köprü (y-data/bridge/cutplan.js) aynı kuralları uygular. */
const DAYK=['log','sets','meals','body'],ISO=/^\d{4}-\d{2}-\d{2}$/;
const jp=x=>{try{return JSON.parse(x)}catch(e){return null}};
const cpLegacy=m=>!!m&&m.v!==2&&typeof m.data==='string';
/* S → düz parça listesi {anahtar: değer}; karşılaştırma için */
function cpFlat(s){
  const f={};
  if(s.cfg)f.cfg=JSON.stringify(s.cfg);
  if(Array.isArray(s.foods))f.foods=JSON.stringify(s.foods);
  if(s.kg&&Object.keys(s.kg).length)f.kg=JSON.stringify(s.kg);
  if(s.hplan&&typeof s.hplan==='object')f.hplan=JSON.stringify(s.hplan);
  for(const p of s.w||[])if(ISO.test(p.d)&&typeof p.kg==='number')f['w/'+p.d]=p.kg;
  for(const k of DAYK)for(const [d,v] of Object.entries(s[k]||{}))if(v!=null&&ISO.test(d))f[k+'/'+d]=JSON.stringify(v);
  return f;
}
/* Ana belge + ay belgeleri → S. Eski biçimdeki ana belge ile ay belgeleri birlikte varsa (eski bir uygulama
   ana belgeyi baştan yazdıysa) ikisi birleştirilir: yemek kayıtları id'ye göre, setler hareket hareket. */
function cpJoin(main,months){
  let s=blank();
  if(cpLegacy(main)){const o=jp(main.data);if(o&&typeof o==='object')s=Object.assign(blank(),o)}
  else if(main){
    s.t=main.t||0;
    const c=jp(main.cfg),fo=jp(main.foods),k=jp(main.kg);
    if(c&&typeof c==='object')s.cfg=c;
    if(Array.isArray(fo))s.foods=fo;
    if(k&&typeof k==='object')s.kg=k;
    const hp=jp(main.hplan);if(hp&&typeof hp==='object')s.hplan=hp;
    s.w=Object.entries(main.w||{}).filter(([,kg])=>typeof kg==='number').map(([d,kg])=>({d,kg})).sort((a,b)=>a.d<b.d?-1:1);
  }
  for(const m of months||[]){
    s.t=Math.max(s.t||0,m.t||0);
    for(const k of DAYK)for(const [d,x] of Object.entries(m[k]||{})){
      const v=jp(x);if(v==null)continue;
      s[k]=s[k]||{};const cur=s[k][d];
      if(cur==null)s[k][d]=v;
      else if(k==='log'&&Array.isArray(cur)&&Array.isArray(v)){const ids=new Set(cur.map(e=>e&&e.id));s[k][d]=v.filter(e=>e&&!ids.has(e.id)).concat(cur).sort((a,b)=>(a.t||0)-(b.t||0))}
      else if((k==='sets'||k==='body')&&typeof cur==='object'&&typeof v==='object')s[k][d]=Object.assign({},v,cur);
    }
  }
  return s;
}
const cpMirror=s=>{const o={t:s.t,w:s.w||[],sets:{},kg:s.kg||{},meals:{},log:{}};if(s.cfg)o.cfg=s.cfg;if(Array.isArray(s.foods))o.foods=s.foods;return JSON.stringify(o)};
/* İki düz liste arasındaki farkı yazılacak belgelere çevirir. DEL: alan silme işareti (FieldValue.delete()). */
function cpWrites(a,b,s,DEL){
  const main={},mon={};let mc=false;
  for(const key of new Set([...Object.keys(a),...Object.keys(b)])){
    if(a[key]===b[key])continue;
    const val=key in b?b[key]:DEL,i=key.indexOf('/');
    if(i<0){main[key]=val;mc=true;continue}
    const k=key.slice(0,i),d=key.slice(i+1);
    if(k==='w'){(main.w=main.w||{})[d]=val;mc=true;continue}
    const id=d.slice(0,7),m=mon[id]=mon[id]||{t:s.t};
    (m[k]=m[k]||{})[d]=val;
  }
  if(mc)Object.assign(main,{v:2,t:s.t,data:cpMirror(s)});
  return {main:mc?main:null,mon};
}
/* Eski biçimden tam geçiş: ana belge baştan (merge'siz) yazılır, tüm günler aylara eklenir.
   Eski JSON metni bir sürüm boyunca "eski" alanında saklanır. */
function cpFull(s,legacyMain){
  const w=cpWrites({},cpFlat(s),s,null);
  w.main=Object.assign({w:{}},w.main||{},{v:2,t:s.t,data:cpMirror(s)});
  if(legacyMain&&typeof legacyMain.data==='string')w.main.eski=legacyMain.data;
  w.full=true;return w;
}
async function cutRead(r){
  const [m,q]=await Promise.all([r.get(),r.collection('ay').get()]);
  const mons=[];q.forEach(d=>mons.push(d.data()));
  return m.exists||mons.length?cpJoin(m.exists?m.data():null,mons):null;
}

const cpSame=(a,b)=>{const ka=Object.keys(a);if(ka.length!==Object.keys(b).length)return false;for(const k of ka)if(a[k]!==b[k])return false;return true};
let cpMain,cpMon,cpBase={},cpMeta={main:{},mon:{}},cpFail=false;
/* Kayıt durumu: bekleyen yazma ve internet durumuna göre. Çevrimdışıyken başlık yanında her zaman görünür. */
function stNow(){
  if(!ref)return;
  if(cpMain===undefined||cpMon===undefined){st(navigator.onLine?'Yükleniyor…':'Çevrimdışı · yükleniyor…');return}
  const pend=cpMeta.main.hasPendingWrites||cpMeta.mon.hasPendingWrites;
  /* Sunucu yazmayı reddettiyse (değişiklik geri alınır) bir sonraki başarılı kayda kadar uyarı kalır */
  if(cpFail)st('Kaydedilemedi');
  else if(!navigator.onLine)st(pend?'Çevrimdışı · sonra gönderilecek':'Çevrimdışı');
  else st(pend?'Kaydediliyor…':'Kaydedildi');
  $('saveSt').classList.toggle('off',!navigator.onLine);
}
function cpSend(w){
  const b=db.batch();
  if(w.main){if(w.full)b.set(ref,w.main);else b.set(ref,w.main,{merge:true})}
  for(const [id,o] of Object.entries(w.mon))b.set(mref.doc(id),o,{merge:true});
  return b.commit();
}
/* Veri yüklenene kadar ekran dokunuşa kapalı (cpwait); yüklenmeden yapılan değişiklik kaybolurdu. */
const cpWait=on=>document.body.classList.toggle('cpwait',on);
function save(){
  if(ref&&(cpMain===undefined||cpMon===undefined)){st('Yükleniyor…');return}
  S.t=Date.now();renderAll();
  if(!ref)return;
  const next=cpFlat(S);
  const w=cpLegacy(cpMain)?cpFull(S,cpMain):cpWrites(cpBase,next,S,firebase.firestore.FieldValue.delete());
  cpBase=next;
  if(!w.main&&!Object.keys(w.mon).length)return;
  st(navigator.onLine?'Kaydediliyor…':'Çevrimdışı · sonra gönderilecek');
  cpSend(w).then(()=>{if(cpFail){cpFail=false;stNow()}},()=>{cpFail=true;stNow()});
}
function listen(uid){
  if(unsub)unsub();
  ref=db.collection('users').doc(uid).collection('apps').doc('cutplan');mref=ref.collection('ay');
  cpMain=undefined;cpMon=undefined;cpBase={};cpFail=false;cpWait(true);
  let srvMain=false,srvMon=false,lsDone=false,migrating=false,drawn=false;
  const upd=()=>{
    if(cpMain===undefined||cpMon===undefined)return;
    cpWait(false);
    /* Kendi yazmamızın yankısı ya da sadece "gönderildi" bilgisi (metadata) geldiyse veri değişmemiştir:
       ekranlar yeniden çizilmez (telefonda her dokunuşta 4–5 kez çizim yerine 1; yazılan kg ve odak kaybolmaz). */
    const nS=cpJoin(cpMain,Object.values(cpMon)),nb=cpFlat(nS),same=drawn&&cpSame(cpBase,nb);
    if(same)S.t=Math.max(S.t||0,nS.t||0);else S=nS;
    cpBase=nb;
    const both=srvMain&&srvMon;
    if(both&&!lsDone){
      lsDone=true;
      /* Eski sürümden (bu cihazda kalan) kayıtları bir kez taşı */
      if(cpMain===null&&!Object.keys(cpMon).length){
        try{const old=JSON.parse(localStorage.getItem('cutplan-v1')||'null');if(old&&old.t&&!localStorage.getItem('y-migrated')){localStorage.setItem('y-migrated','1');S=Object.assign(blank(),old);save();return}}catch(e){}
      }
    }
    if(both&&cpLegacy(cpMain)&&!migrating){
      migrating=true;
      cpSend(cpFull(S,cpMain)).catch(()=>{}).then(()=>{migrating=false});
    }
    stNow();
    if(same)return;
    drawn=true;renderAll();
  };
  const err=()=>st('Veriler okunamadı');
  const u1=ref.onSnapshot({includeMetadataChanges:true},snap=>{
    cpMain=snap.exists?snap.data():null;cpMeta.main=snap.metadata;if(!snap.metadata.fromCache)srvMain=true;upd();
  },err);
  const u2=mref.onSnapshot({includeMetadataChanges:true},qs=>{
    const m={};qs.forEach(d=>{m[d.id]=d.data()});cpMon=m;cpMeta.mon=qs.metadata;if(!qs.metadata.fromCache)srvMon=true;upd();
  },err);
  unsub=()=>{u1();u2()};
}

function renderDays(){
  const order=[1,2,3,4,5,6,0];
  $('days').innerHTML=order.map(d=>`<button data-d="${d}" class="${d===sel?'sel':''} ${PLAN_OF(d)?'tr':''}" aria-pressed="${d===sel}">${SHORT[d]}<small>${PLAN_OF(d)?esc(shortN(WK()[PLAN_OF(d)].n)):'Dinlen'}</small></button>`).join('');
}
function renderWorkout(){
  renderDays();
  const k=PLAN_OF(sel),date=dateFor(sel);$('sample').style.display=(S.cfg&&S.cfg.saved)?'none':'block';
  $('dayName').textContent=FULL[sel]+(sel===new Date().getDay()?' · bugün':'');
  if(!k){
    $('wName').textContent='Dinlenme';$('wTime').textContent='';$('prog').textContent='';$('barI').style.width='0';
    $('exList').dataset.key='';$('exList').innerHTML=`<div class="card rest"><h2>${sel===new Date().getDay()?'Bugün dinlen':'Dinlenme günü'}</h2><p class="mute" style="margin:0">Dinlenme günü. ${MODE(C())==='cut'?'8–10':'7–10'} bin adım at.</p></div>`;
    return;
  }
  const w=WK()[k];const done=(S.sets[date]||{});
  $('wName').textContent=w.n;$('wTime').innerHTML=esc(w.s)+'<br><span class="num">'+esc(C().times[sel]||'Saat ayarlanmadı')+'</span>';
  let tot=0,ok=0;
  /* Aynı antrenman ve gün zaten ekrandaysa liste yeniden çizilmez, sadece güncellenir:
     böylece yazılmakta olan kg silinmez ve kg yazdıktan hemen sonra basılan set butonu kaybolmaz. */
  const key=JSON.stringify([k,date,w.x]),L=$('exList');
  if(L.dataset.key===key){
    for(const b of L.querySelectorAll('button[data-ex]')){
      const n=w.x[+b.dataset.ex][0],on=!!(done[n]||[])[+b.dataset.s];
      tot++;if(on)ok++;b.classList.toggle('done',on);b.setAttribute('aria-pressed',on);
    }
    for(const i of L.querySelectorAll('input[data-kg]')){
      if(i===document.activeElement)continue;
      const n=w.x[+i.dataset.kg][0],kv=S.kg[n]!=null?String(S.kg[n]):'';if(i.value!==kv)i.value=kv;
    }
  }else{
  L.dataset.key=key;
  L.innerHTML=w.x.map(([n,s,r],i)=>{
    const a=done[n]||[];tot+=s;
    let b='';for(let j=0;j<s;j++){if(a[j])ok++;b+=`<button class="${a[j]?'done':''}" data-ex="${i}" data-s="${j}" aria-label="${esc(n)} set ${j+1}" aria-pressed="${!!a[j]}">${j+1}</button>`}
    const kv=S.kg[n]!=null?S.kg[n]:'';
    return `<div class="card ex"><div class="exh"><h3>${esc(n)}</h3><span class="num">${s} × ${esc(r)}</span></div><div class="exr"><label class="kg"><input type="text" inputmode="decimal" autocomplete="off" data-kg="${i}" value="${esc(kv)}" aria-label="${esc(n)} kg">kg</label><div class="sets">${b}</div></div></div>`;
  }).join('');
  }
  $('prog').textContent=`${ok} / ${tot} set tamamlandı`;
  $('barI').style.width=(tot?ok/tot*100:0)+'%';
}
$('days').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;sel=+b.dataset.d;renderWorkout()});
$('exList').addEventListener('click',e=>{
  const b=e.target.closest('button[data-ex]');if(!b)return;
  const w=WK()[PLAN_OF(sel)],date=dateFor(sel),n=w.x[+b.dataset.ex][0],j=+b.dataset.s;
  S.sets[date]=S.sets[date]||{};const a=S.sets[date][n]=S.sets[date][n]||[];a[j]=!a[j];
  save();
  if(a[j]&&sel===new Date().getDay())restStart();
});
/* Dinlenme sayacı: bugünün bir seti işaretlenince başlar. Süre cfg.rest (sn, 0 = kapalı; yoksa 90).
   Bitiş anı saklanır; ekran kapanıp açılsa da doğru süreyi gösterir. */
let restEnd=0,restTick=null,restHide=null;
const REST=()=>{const r=C().rest;return r==null?90:Math.max(0,Math.min(600,+r||0))};
function restShow(){
  const left=Math.max(0,Math.ceil((restEnd-Date.now())/1000));
  $('restN').textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
  if(left>0)return;
  clearInterval(restTick);restTick=null;restEnd=0;
  $('restT').classList.add('end');$('restT').firstChild.textContent='Dinlenme bitti';
  if(navigator.vibrate)navigator.vibrate([300,150,300]);
  restHide=setTimeout(restStop,4000);
}
function restStart(){
  const sec=REST();if(!sec)return;
  clearTimeout(restHide);restEnd=Date.now()+sec*1000;
  $('restT').classList.remove('end');$('restT').firstChild.textContent='Dinlen';$('restT').hidden=false;
  clearInterval(restTick);restTick=setInterval(restShow,250);restShow();
}
function restStop(){clearInterval(restTick);clearTimeout(restHide);restTick=null;restEnd=0;$('restT').hidden=true}
$('restAdd').addEventListener('click',()=>{if(!restEnd)return restStart();restEnd+=30000;restShow()});
$('restSkip').addEventListener('click',restStop);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&restEnd)restShow()});
$('exList').addEventListener('change',e=>{
  const i=e.target.dataset.kg;if(i==null)return;
  const n=WK()[PLAN_OF(sel)].x[+i][0];const v=parseFloat(String(e.target.value).replace(',','.'));
  if(isNaN(v))delete S.kg[n];else S.kg[n]=v;save();
});

let wAll=false;
function sortedW(){return S.w.slice().sort((a,b)=>a.d<b.d?-1:1)}
function avg7(list,idx){const end=new Date(list[idx].d);const xs=list.filter((p,i)=>i<=idx&&(end-new Date(p.d))/864e5<7);return xs.reduce((s,p)=>s+p.kg,0)/xs.length}
// Hedefe varış tahmini: son 4 haftanın 7 günlük ortalamalarına doğru uydurulur (en küçük kareler). Veri yazmaz.
function goalEta(L,c){
  if(!L.length)return '';
  const m=MODE(c),last=L[L.length-1],a=avg7(L,L.length-1);
  const tgt=m==='bulk'?c.goalLo:m==='koru'?(a>c.goalHi?c.goalHi:a<c.goalLo?c.goalLo:null):c.goalHi;
  if(tgt==null)return '';
  const need=tgt-a;if(m==='cut'&&need>=0||m==='bulk'&&need<=0)return '';
  const [y,mo,d]=today().split('-').map(Number),now=new Date(y,mo-1,d),[ly,lm,ld]=last.d.split('-').map(Number);
  if((now-new Date(ly,lm-1,ld))/864e5>14)return 'Tahmin için yeni bir tartı gir.';
  const end=new Date(last.d),pts=[];
  L.forEach((p,i)=>{const x=(end-new Date(p.d))/864e5;if(x<28)pts.push([-x,avg7(L,i)])});
  const span=-pts[0][0];
  if(pts.length<3||span<13)return 'Tahmin için en az 2 haftalık tartı gerekli.';
  const n=pts.length,mx=pts.reduce((s,p)=>s+p[0],0)/n,my=pts.reduce((s,p)=>s+p[1],0)/n;
  let sxy=0,sxx=0;pts.forEach(([x,v])=>{sxy+=(x-mx)*(v-my);sxx+=(x-mx)**2});
  const r=sxy/sxx,wk=r*7,hz='Son '+Math.round(span/7)+' hafta: haftada '+(wk>=0.05?'+':wk<=-0.05?'−':'')+nf(Math.abs(wk))+' kg.';
  if(r*need<=0||Math.abs(wk)<0.05)return hz+' Bu hızla hedefe yaklaşmıyorsun; ortalama '+(need<0?'düşmüyor.':'artmıyor.');
  const days=need/r;if(days>730)return hz+' Bu hızla hedefe varmak 2 yıldan uzun sürer.';
  const t=new Date(ly,lm-1,ld+Math.ceil(days)),wks=Math.max(1,Math.round((t-now)/6048e5));
  return hz+' Bu hızla hedefe tahmini varış: '+t.toLocaleDateString('tr-TR',Object.assign({day:'numeric',month:'long'},t.getFullYear()!==now.getFullYear()?{year:'numeric'}:{}))+' (yaklaşık '+wks+' hafta).';
}
function syncWDate(){const t=today(),i=$('wDate');i.max=t;if(!i.value||i.value>t)i.value=t}
function renderWeight(){
  syncWDate();const L=sortedW();
  if(!L.length){$('wEta').hidden=true;$('wMore').hidden=true;$('stLast').textContent='–';$('stAvg').textContent='–';$('stLeft').textContent='–';$('wList').innerHTML='';drawChart();return}
  const last=L[L.length-1].kg,a=avg7(L,L.length-1);
  $('stLast').textContent=nf(last);$('stAvg').textContent=nf(a);
  const c=C(),m=MODE(c),d=m==='bulk'?c.goalLo-a:m==='koru'?(a>c.goalHi?a-c.goalHi:c.goalLo-a):a-c.goalHi;
  $('stLeft').textContent=d<=0?'Hedefte':nf(d)+' kg';
  const eta=goalEta(L,c);$('wEta').textContent=eta;$('wEta').hidden=!eta;
  $('wMore').hidden=L.length<=14;$('wMore').textContent=wAll?'Sadece son 14 tartıyı göster':'Tüm tartıları göster ('+L.length+')';
  $('wList').innerHTML=(wAll?L:L.slice(-14)).reverse().map(p=>`<li><span>${esc(pretty(p.d))}</span><span><b class="num">${esc(nf(p.kg))} kg</b><button class="x" data-del="${esc(p.d)}" aria-label="Sil">×</button></span></li>`).join('');
  drawChart();
}
function drawChart(){
  const s=$('chart'),Wd=s.clientWidth,H=s.clientHeight;if(!Wd)return;
  const L=sortedW();
  if(L.length<2){s.innerHTML=`<text x="${Wd/2}" y="${H/2}" text-anchor="middle" fill="currentColor" style="font-size:15px;opacity:.6">Grafik için en az 2 tartı gir</text>`;return}
  const pl=34,pr=10,pt=10,pb=24;
  const t0=+new Date(L[0].d),t1=+new Date(L[L.length-1].d);
  const ks=L.map(p=>p.kg);const lo=Math.floor(Math.min(...ks,C().goalLo)-1),hi=Math.ceil(Math.max(...ks,C().goalHi)+1);
  const X=d=>pl+(new Date(d)-t0)/((t1-t0)||1)*(Wd-pl-pr),Y=v=>pt+(hi-v)/(hi-lo)*(H-pt-pb);
  const cg=C();let g=`<rect x="${pl}" y="${Y(cg.goalHi)}" width="${Wd-pl-pr}" height="${Math.max(0,Y(cg.goalLo)-Y(cg.goalHi))}" fill="var(--acc)" opacity=".14"/>`;
  const step=hi-lo>8?2:1;
  for(let v=lo;v<=hi;v+=step)g+=`<line x1="${pl}" x2="${Wd-pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${pl-6}" y="${Y(v)+4}" text-anchor="end" fill="var(--mute)" style="font-size:11px">${v}</text>`;
  g+=`<polyline fill="none" stroke="var(--mute)" stroke-width="1.5" stroke-dasharray="3 3" points="${L.map(p=>X(p.d)+','+Y(p.kg)).join(' ')}"/>`;
  g+=`<polyline fill="none" stroke="var(--acc)" stroke-width="3" stroke-linejoin="round" points="${L.map((p,i)=>X(p.d)+','+Y(avg7(L,i))).join(' ')}"/>`;
  g+=L.map(p=>`<circle cx="${X(p.d)}" cy="${Y(p.kg)}" r="3" fill="var(--ink)"/>`).join('');
  if(Wd>=360){g+=`<text x="${pl}" y="${H-6}" fill="var(--mute)" style="font-size:11px">${esc(pretty(L[0].d))}</text><text x="${Wd-pr}" y="${H-6}" text-anchor="end" fill="var(--mute)" style="font-size:11px">${esc(pretty(L[L.length-1].d))}</text>`}
  s.innerHTML=g;
}
const ro=new ResizeObserver(drawChart);ro.observe($('fig'));
$('wForm').addEventListener('submit',e=>{
  e.preventDefault();const v=parseFloat(String($('wIn').value).replace(',','.'));
  if(isNaN(v)){$('wErr').textContent='Kilonu sayı olarak yaz (örn. 78,4).';return}
  if(v<40||v>200){$('wErr').textContent='Kilo 40–200 kg arasında olmalı.';return}
  $('wErr').textContent='';
  syncWDate();const d=$('wDate').value;
  S.w=S.w.filter(p=>p.d!==d);S.w.push({d,kg:Math.round(v*10)/10});
  $('wIn').value='';$('wDate').value=today();save();
});
$('wMore').addEventListener('click',()=>{wAll=!wAll;renderWeight()});
$('wList').addEventListener('click',e=>{
  const b=e.target.closest('[data-del]');if(!b)return;
  const p=S.w.find(x=>x.d===b.dataset.del);if(!p)return;
  S.w=S.w.filter(x=>x!==p);save();
  undoBar(pretty(p.d)+' tartısı silindi.',()=>{S.w=S.w.filter(x=>x.d!==p.d);S.w.push(p);save()});
});

function renderLabels(){
  const c=C(),r=(a,b)=>a===b?nk(a):nk(a)+'–'+nk(b);
  const m=MODE(c),gr=hasRange(c,'gain');
  const L=sortedW(),avg=L.length?avg7(L,L.length-1):null;
  $('stLeftL').textContent='Hedefe ('+nk(m==='bulk'||(m==='koru'&&avg!=null&&avg<c.goalLo)?c.goalLo:c.goalHi)+' kg)';$('bandL').textContent=r(c.goalLo,c.goalHi)+' kg';
  $('planLead').textContent=m==='koru'?'Hedef: kilonu '+r(c.goalLo,c.goalHi)+' kg arasında korumak.'
    :m==='bulk'?'Hedef: '+r(c.goalLo,c.goalHi)+' kg, kas kazanarak'+(gr?' haftada '+r(c.gainLo,c.gainHi)+' kg artış.':' yavaşça kilo almak.')
    :'Hedef: '+r(c.goalLo,c.goalHi)+' kg'+(c.lossHi>0?', haftada '+r(c.lossLo,c.lossHi)+' kg kayıp.':'.');
  const rows=[['Kalori',r(c.kcalLo,c.kcalHi)+' kcal/gün'],['Protein',r(c.protLo,c.protHi)+' g/gün']];
  if(hasRange(c,'fat'))rows.push(['Yağ',r(c.fatLo,c.fatHi)+' g/gün']);
  if(hasRange(c,'carb'))rows.push(['Karbonhidrat',r(c.carbLo,c.carbHi)+' g/gün']);
  if(m==='cut')rows.push(['Kilo kaybı',c.lossHi>0?r(c.lossLo,c.lossHi)+' kg/hafta':'—']);
  if(m==='bulk')rows.push(['Kilo artışı',gr?r(c.gainLo,c.gainHi)+' kg/hafta':'—']);
  rows.push(['Antrenman',[1,2,3,4,5,6,0].filter(d=>c.days[d]).map(d=>SHORT[d]).join(', ')||'—'],['Adım',m==='cut'?'8–10 bin/gün':'7–10 bin/gün'],['Uyku','7–9 saat']);
  $('planT').innerHTML=rows.map(([a,b])=>`<tr><td>${esc(a)}</td><td class="num">${esc(b)}</td></tr>`).join('');
  const rules=m==='koru'?['2 haftalık ortalaman hedef aralığın dışına çıkarsa günde 100–150 kcal ayarla: artıyorsa azalt, düşüyorsa artır.','Proteini her gün hedefte tut; kasını korumanın en önemli kısmı bu.','Antrenmanda ağırlığı ya da tekrarı yavaş yavaş artır.','Ayda bir bel çevreni ölç ve aynı ışıkta fotoğraf çek.']
   :m==='bulk'?['2 hafta üst üste ortalama artmazsa: günde 100–150 kcal artır.','Haftada '+nk(gr?c.gainHi:0.3)+' kg\'dan hızlı artıyorsan ya da bel çevren hızla büyüyorsa: günde 100–150 kcal azalt.','Her antrenmanda ağırlığı ya da tekrarı biraz artırmaya çalış; kas büyümesinin ana sinyali bu.','Hedefe ulaşınca ya da bel çevren belirgin artınca 1–2 hafta koruma kalorisinde kal, sonra karar ver.','Ayda bir bel çevreni ölç ve aynı ışıkta fotoğraf çek.']
   :['2 hafta üst üste ortalama düşmezse: günde 150–200 kcal azalt ya da haftada 2–3 kez 20–30 dk tempolu kardiyo ekle.','Haftada '+nk(Math.max(1,c.lossHi))+' kg\'dan hızlı düşüyorsan ya da gücün belirgin azalıyorsa: günde 150–200 kcal artır.',nk(c.kcalLo)+' kcal\'nin altına inmeden önce adım ve kardiyoyu artır.','Hedefe ulaşınca 1–2 hafta koruma kalorisinde ara ver, sonra devam et ya da yavaşça kilo al.','Ayda bir bel çevreni ölç ve aynı ışıkta fotoğraf çek.'];
  $('planR').innerHTML=rules.map(t=>`<li>${esc(t)}</li>`).join('');
  /* Beslenme › Seçim kuralları ve antrenman notu hedef türüne göre */
  const fr=m==='bulk'?['Her öğünde bir protein olsun: tavuk, köfte, balık, yumurta, yoğurt, baklagil.','Ekmek, pilav, makarna, yulaf ve patatesi azaltma; antrenman günlerinde biraz artırabilirsin.','Doymakta zorlanıyorsan kuruyemiş, fıstık ezmesi, süt ya da kefir gibi yoğun kalorili şeyler ekle.','Hamur işi, kızartma ve tatlı haftada 1–2 kez; kaloriyi temiz yemeklerden almaya çalış.']
   :m==='koru'?['Önce protein seç: ızgara tavuk, köfte, balık, yumurta, baklagil.','Ekmek, pilav ve makarnada normal porsiyon, salata ve sebze serbest.','Hamur işi, kızartma ve tatlı haftada 1–2 kez.','Kola ve meyve suyu yerine su, maden suyu, ayran, şekersiz çay.']
   :['Önce protein seç: ızgara tavuk, köfte, balık, yumurta, baklagil.','Hamur işi, kızartma ve tatlı haftada en fazla 1–2 kez.','Ekmek, pilav ve makarnada yarım porsiyon, salata ve sebze serbest.','Kola ve meyve suyu yerine su, maden suyu, ayran, şekersiz çay.'];
  if($('fRules'))$('fRules').innerHTML=fr.map(t=>`<li>${esc(t)}</li>`).join('');
  if($('wNote'))$('wNote').textContent=m==='cut'?'Yağ verirken ağırlığı düşürme; tekrar düşerse set sayısını 1 azalt.':'Ağırlığı ya da tekrarı her hafta biraz artırmaya çalış.';
}
function renderAll(){renderLabels();renderWorkout();renderWeight();if(typeof renderFood==='function')renderFood();if(typeof renderHafta==='function')renderHafta();if(typeof renderVucut==='function')renderVucut();if(typeof tkRender==='function')tkRender()}

/* ---------- Plan ayarları ---------- */
let draftW={};
const wkOpts=()=>[['','Dinlenme']].concat(Object.keys(draftW).map(id=>[id,draftW[id].n||'Adsız antrenman']));
/* Antrenmanlar kapalı kart olarak listelenir; dokununca açılır. Açık kartlar yeniden çizimde açık kalır. */
let wkOpen=new Set();
const wkSum=(id,w)=>{const ds=[1,2,3,4,5,6,0].filter(d=>{const el=$('cDays').querySelector(`select[data-day="${d}"]`);return el&&el.value===id}).map(d=>SHORT[d]);
  return `<b>${esc(w.n||'Adsız antrenman')}</b><span class="mute">${w.x.length} hareket${ds.length?' · '+ds.join(', '):''}</span>`};
function wkRows(){
  $('cWk').innerHTML=Object.keys(draftW).map(id=>{const w=draftW[id];return `<details class="wk" data-w="${esc(id)}"${wkOpen.has(id)?' open':''}><summary>${wkSum(id,w)}</summary><div class="wkb">
   <div class="wh"><input data-wf="n" value="${esc(w.n)}" placeholder="Antrenman adı" aria-label="Antrenman adı"><input data-wf="s" value="${esc(w.s||'')}" placeholder="Odak (örn. Güç)" aria-label="Odak"></div>
   <div class="ehead"><span>Hareket</span><span>Set</span><span>Tekrar</span><span></span></div>
   ${w.x.map((e,i)=>`<div class="erow" data-e="${i}"><input data-ef="0" value="${esc(e[0])}" placeholder="Hareket adı (yaz ya da seç)" aria-label="Hareket adı" list="exLib" autocomplete="off"><div class="step"><button type="button" data-sm="-1" aria-label="Seti azalt">−</button><input data-ef="1" type="number" inputmode="numeric" min="1" max="10" value="${esc(e[1])}" placeholder="Set" aria-label="Set sayısı"><button type="button" data-sm="1" aria-label="Seti artır">+</button></div><input data-ef="2" value="${esc(e[2])}" placeholder="Tekrar (8–10)" aria-label="Tekrar" list="repLib" autocomplete="off"><button class="x" type="button" data-erm="${i}" aria-label="Hareketi sil">×</button></div>`).join('')}
   <div class="acts"><button class="ghost" type="button" data-eadd>+ Hareket ekle</button><button class="ghost" type="button" data-wrm style="color:var(--bad)">Antrenmanı sil</button></div>
  </div></details>`}).join('')||'<p class="mute" style="margin:0">Henüz antrenman yok.</p>';
}
const wkSums=()=>{for(const el of $('cWk').querySelectorAll('.wk')){const id=el.dataset.w;if(draftW[id])el.querySelector('summary').innerHTML=wkSum(id,draftW[id])}};
function dayRows(c){
  const cur={};for(const el of $('cDays').querySelectorAll('select'))cur[el.dataset.day]=el.value;
  const tim={};for(const el of $('cDays').querySelectorAll('input'))tim[el.dataset.time]=el.value;
  $('cDays').innerHTML=[1,2,3,4,5,6,0].map(d=>{const v=d in cur?cur[d]:(c.days[d]||''),t=d in tim?tim[d]:(c.times[d]||'');return `<div class="drow"><b>${SHORT[d]}</b><select data-day="${d}" aria-label="${FULL[d]} antrenmanı">${wkOpts().map(([id,l])=>`<option value="${esc(id)}"${(draftW[v]||!v?v:'')===id?' selected':''}>${esc(l)}</option>`).join('')}</select><input data-time="${d}" value="${esc(t)}" placeholder="Saat" aria-label="${FULL[d]} saati"></div>`}).join('');
}
$('cWk').addEventListener('input',e=>{
  const card=e.target.closest('.wk');if(!card)return;const w=draftW[card.dataset.w];
  if(e.target.dataset.wf){w[e.target.dataset.wf]=e.target.value;if(e.target.dataset.wf==='n')wkSums();return}
  const r=e.target.closest('.erow');if(r)w.x[+r.dataset.e][+e.target.dataset.ef]=e.target.value;
});
$('cWk').addEventListener('change',e=>{if(e.target.dataset.wf==='n'){dayRows(C());wkSums()}});
$('cWk').addEventListener('toggle',e=>{const id=e.target.dataset&&e.target.dataset.w;if(!id)return;if(e.target.open)wkOpen.add(id);else wkOpen.delete(id)},true);
$('cDays').addEventListener('change',wkSums);
$('cWk').addEventListener('click',e=>{
  const card=e.target.closest('.wk');if(!card)return;const id=card.dataset.w,w=draftW[id];
  const sm=e.target.closest('[data-sm]');
  if(sm){const r=sm.closest('.erow'),i=+r.dataset.e,v=Math.min(10,Math.max(1,(Math.round(+w.x[i][1])||1)+(+sm.dataset.sm)));w.x[i][1]=v;r.querySelector('input[data-ef="1"]').value=v;return}
  if(e.target.closest('[data-erm]')){w.x.splice(+e.target.closest('[data-erm]').dataset.erm,1);wkRows();wkSums()}
  else if(e.target.closest('[data-eadd]')){w.x.push(['',3,'8–12']);wkRows();wkSums();const rs=$('cWk').querySelectorAll(`.wk[data-w="${CSS.escape(id)}"] .erow input[data-ef="0"]`);if(rs.length)rs[rs.length-1].focus()}
  else if(e.target.closest('[data-wrm]')){delete draftW[id];wkRows();dayRows(C());wkSums()}
});
$('cAddWk').addEventListener('click',()=>{const id='W'+Date.now().toString(36);draftW[id]={n:'',s:'',x:[['',3,'8–12']]};wkOpen.add(id);wkRows();dayRows(C());wkSums();const ins=$('cWk').querySelectorAll('.wk input[data-wf="n"]');if(ins.length)ins[ins.length-1].focus()});
/* Hareket adı değişince kg ve set geçmişi yeni ada geçer. Eski ad başka bir antrenmanda hâlâ varsa kopyalanır, silinmez. */
function renameHistory(pairs,workouts){
  const used=new Set(Object.values(workouts).flatMap(w=>w.x.map(e=>e[0])));
  for(const [from,to] of pairs){
    if(from===to)continue;
    const keep=used.has(from);
    if(S.kg[from]!=null&&S.kg[to]==null)S.kg[to]=S.kg[from];
    if(!keep)delete S.kg[from];
    for(const d of Object.keys(S.sets||{})){
      const day=S.sets[d];if(!day||!day[from])continue;
      const nd=Object.assign({},day);if(!nd[to])nd[to]=nd[from];if(!keep)delete nd[from];
      S.sets[d]=nd;
    }
  }
}
function fillCfg(){
  const c=C();
  const set=(id,v)=>{$(id).value=v};
  set('cGLo',c.goalLo);set('cGHi',c.goalHi);set('cKLo',c.kcalLo);set('cKHi',c.kcalHi);set('cPLo',c.protLo);set('cPHi',c.protHi);
  const opt=k=>hasRange(c,k)?[c[k+'Lo'],c[k+'Hi']]:['',''];[$('cFLo').value,$('cFHi').value]=opt('fat');[$('cCLo').value,$('cCHi').value]=opt('carb');
  $('cMode').value=MODE(c);cfgMode();
  $('cRest').value=String(REST());if(!$('cRest').value){const o=document.createElement('option');o.value=o.textContent=String(REST());$('cRest').appendChild(o);$('cRest').value=o.value}
  /* Her satırın 4. alanı hareketin kayıtlı adı: kaydederken ad değiştiyse geçmiş (kg, setler) yeni ada taşınır */
  draftW=JSON.parse(JSON.stringify(WK()));for(const w of Object.values(draftW))for(const e of w.x)e[3]=e[0];
  wkOpen=new Set();$('cDays').innerHTML='';wkRows();dayRows(c);wkSums();
  if(!$('exLib').options.length&&typeof EX_NAMES!=='undefined')$('exLib').innerHTML=EX_NAMES.map(n=>`<option value="${esc(n)}">`).join('');
  $('cErr').textContent='';
}
/* Haftalık değişim satırı hedef türüne göre: yağ vermede kayıp, kas kazanmada artış, korumada gizli */
function cfgMode(){
  const m=$('cMode').value,c=C(),row=$('cLRow');
  row.hidden=m==='koru';$('cLLbl').textContent=m==='bulk'?'Haftalık artış (kg)':'Haftalık kayıp (kg)';
  const [lo,hi]=m==='bulk'?(hasRange(c,'gain')?[c.gainLo,c.gainHi]:[0.1,0.25]):(c.lossHi>0?[c.lossLo,c.lossHi]:[DEF.lossLo,DEF.lossHi]);
  $('cLLo').value=lo;$('cLHi').value=hi;
}
$('cMode').addEventListener('change',cfgMode);
/* Ayarlar formu ve hedef yardımcısı için ortak kontrol. v: {goalLo,…}; opt: boş bırakılabilen alanlar. Hata metni ya da '' döner. */
function cfgCheck(v,list,opt){
  for(const [a,b,l] of list){
    if(opt&&opt.includes(a)&&isNaN(v[a])&&isNaN(v[b])){delete v[a];delete v[b];continue}
    if(isNaN(v[a])||isNaN(v[b])||v[a]<0||v[b]<0)return l+' için iki sayı yaz.'+(opt&&opt.includes(a)?' İstemiyorsan ikisini de boş bırak.':'');
    if(v[a]>v[b])return l+': "en az", "en çok"tan büyük olamaz.';
  }
  if(v.goalLo<30||v.goalHi>250)return 'Hedef kilo 30–250 kg arasında olmalı.';
  return '';
}
const CFG_RANGES=[['goalLo','goalHi','Hedef kilo'],['kcalLo','kcalHi','Kalori'],['protLo','protHi','Protein'],['fatLo','fatHi','Yağ'],['carbLo','carbHi','Karbonhidrat']];
$('cfgForm').addEventListener('submit',e=>{
  e.preventDefault();
  const num=id=>{const x=String($(id).value).trim();return x===''?NaN:parseFloat(x.replace(',','.'))};
  const mode=$('cMode').value;
  const v={goalLo:num('cGLo'),goalHi:num('cGHi'),kcalLo:num('cKLo'),kcalHi:num('cKHi'),protLo:num('cPLo'),protHi:num('cPHi'),fatLo:num('cFLo'),fatHi:num('cFHi'),carbLo:num('cCLo'),carbHi:num('cCHi')};
  const ch=mode==='koru'?[]:[[mode==='bulk'?'gainLo':'lossLo',mode==='bulk'?'gainHi':'lossHi',mode==='bulk'?'Haftalık artış':'Haftalık kayıp']];
  if(ch.length){v[ch[0][0]]=num('cLLo');v[ch[0][1]]=num('cLHi')}
  const err=cfgCheck(v,CFG_RANGES.concat(ch),['fatLo','carbLo']);if(err){$('cErr').textContent=err;return}
  if(mode!=='cut'){v.lossLo=0;v.lossHi=0}
  v.mode=mode;v.rest=+$('cRest').value||0;
  const workouts={};
  for(const [id,w] of Object.entries(draftW)){
    const n=String(w.n||'').trim().slice(0,30);
    const x=w.x.filter(e=>String(e[0]).trim()).map(e=>[String(e[0]).trim().slice(0,40),Math.min(10,Math.max(1,Math.round(+e[1]||1))),String(e[2]||'').trim().slice(0,20)]);
    if(!n){$('cErr').textContent='Her antrenmana bir ad ver.';return}
    if(!x.length){$('cErr').textContent=n+' antrenmanına en az bir hareket ekle.';return}
    workouts[id]={n,s:String(w.s||'').trim().slice(0,30),x};
  }
  const days={},times={};
  for(const el of $('cDays').querySelectorAll('select'))days[el.dataset.day]=workouts[el.value]?el.value:'';
  for(const el of $('cDays').querySelectorAll('input'))times[el.dataset.time]=el.value.trim().slice(0,30);
  const meals=C().meals;
  renameHistory(Object.values(draftW).flatMap(w=>w.x.filter(e=>e[3]&&String(e[0]).trim()).map(e=>[e[3],String(e[0]).trim().slice(0,40)])),workouts);
  /* Bilinmeyen alanlar korunur; boş bırakılan isteğe bağlı hedefler silinir */
  const keep=Object.assign({},S.cfg||{});for(const k of ['fatLo','fatHi','carbLo','carbHi','gainLo','gainHi'])delete keep[k];
  S.cfg=Object.assign(keep,v,{days,times,meals,workouts,saved:true});
  save();navDone('bugun');
});
$('todayLbl').textContent=new Date().toLocaleDateString('tr-TR',{weekday:'long',day:'numeric',month:'long'});
