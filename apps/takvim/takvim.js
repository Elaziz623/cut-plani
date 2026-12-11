'use strict';
/* Y Takvim — Y'nin alt uygulaması: ay görünümü, liste ve arama, etkinlikler, resmi tatiller, hatırlatıcılar,
   .ics ile telefon takvimine aktarma / içe aktarma ve o günün Y Fit özeti.
   Ortak araçlar (core.js): $, esc, db, SUBS, undoBar. Y Fit verisi (cut.js/food.js: S, PLAN_OF, WK, C, fmt, today, dayLog, sums) sadece okunur.
   Firestore: users/{uid}/apps/takvim : {v:1, t, e:{<id>:"<JSON>"}, cfg?:"<JSON>"}
   Etkinlik (n ve d dışındaki her alan isteğe bağlı):
     n başlık, d başlangıç günü "YYYY-AA-GG", s/b başlangıç/bitiş saati "SS:DD" (yoksa tüm gün), de bitiş günü (çok günlü),
     yer konum, ll?:[enlem, boylam] haritadan seçilen nokta, not, c renk 0–5, h hatırlatma (başlangıçtan kaç dakika önce; tüm gün etkinlikte o gün 09:00'dan),
     r tekrar "g"|"h"|"a"|"y" (gün/hafta/ay/yıl), i her kaç (2–99), w haftalıkta günler [0–6, 0=Pazar],
     m aylıkta "n" (ayın N. X günü) | "s" (ayın son X günü), u tekrarın son günü, k tekrar sayısı (u ondan hesaplanır),
     x tekrardan çıkarılan günler.
   cfg: {ilk:1 (Pazartesi) | 0 (Pazar), tat:"TR"|"BA"|"" resmi tatiller (yoksa saat diliminden tahmin), fit:false ise Y Fit özeti gizli}
   Her etkinlik ana belgede ayrı bir alan olarak merge ile yazılır (silme: FieldValue.delete()):
   iki cihaz farklı etkinlikleri değiştirirse ikisi de kalır. Kurallar en fazla 2000 etkinliğe izin verir. */
const TK_VIEWS=['takvim','tkliste','etkinlik','tkayar'];
const TK_COL=['#7c3aed','#2563eb','#059669','#d97706','#dc2626','#db2777'];
const TK_COLN=['Mor','Mavi','Yeşil','Turuncu','Kırmızı','Pembe'];
const TK_FREQ={g:'günde',h:'haftada',a:'ayda',y:'yılda'};
const TK_EVERY={g:'Her gün',h:'Her hafta',a:'Her ay',y:'Her yıl'};
const TK_DAYS=['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi'];
const TK_DS=['Paz','Pzt','Sal','Çar','Per','Cum','Cmt'];
const TK_MAX=2000,TK_ISO=/^\d{4}-\d{2}-\d{2}$/,TK_HM=/^([01]\d|2[0-3]):[0-5]\d$/;
/* Firestore belgesi en fazla 1 MB olabilir: etkinliklerin toplamı bu sınırın altında tutulur */
const TK_BYTES=900000;
/* Hatırlatma seçenekleri: [dakika, saatli etkinlik metni, tüm gün etkinlik metni (varsa tüm günde de gösterilir)] */
const TK_REM=[[0,'Başladığında','O gün 09:00'],[5,'5 dk önce'],[10,'10 dk önce'],[15,'15 dk önce'],[30,'30 dk önce'],[60,'1 saat önce'],[1440,'1 gün önce','1 gün önce 09:00'],[10080,'1 hafta önce','1 hafta önce 09:00']];
const TK_TZ={'Europe/Sarajevo':'BA','Europe/Istanbul':'TR'};
let TK={},tkCfg={},tkRaw={e:{},cfg:null},tkRef=null,tkUnsub=null,tkMeta=null,tkLoaded=false,tkFail=false;
let tkMon=null,tkSel=null,tkEdit=null,tkCol=0,tkPend=null,tkLL=null;

/* ---------- Tarih yardımcıları ---------- */
const tkDate=d=>{const [y,m,dd]=d.split('-').map(Number);return new Date(y,m-1,dd)};
const tkN=d=>{const [y,m,dd]=d.split('-').map(Number);return Math.round(Date.UTC(y,m-1,dd)/864e5)};
const tkS=n=>new Date(n*864e5).toISOString().slice(0,10);
const tkAdd=(d,k)=>tkS(tkN(d)+k);
/* Gerçek bir gün mü (ör. 2026-02-31 değil) */
const tkOk=d=>typeof d==='string'&&TK_ISO.test(d)&&tkS(tkN(d))===d;
const tkDim=dt=>new Date(dt.getFullYear(),dt.getMonth()+1,0).getDate();
const tkMin=t=>+t.slice(0,2)*60+ +t.slice(3);
const tkHM=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const tkLong=d=>tkDate(d).toLocaleDateString('tr-TR',{weekday:'long',day:'numeric',month:'long'});
const tkShort=d=>tkDate(d).toLocaleDateString('tr-TR',{day:'numeric',month:'short'});
const tkC=e=>TK_COL[Number.isInteger(e.c)&&e.c>=0&&e.c<TK_COL.length?e.c:0];
const tkFirst=()=>tkCfg.ilk===0?0:1;
const tkTat=()=>{if(typeof tkCfg.tat==='string')return tkCfg.tat;try{return TK_TZ[Intl.DateTimeFormat().resolvedOptions().timeZone]||''}catch(e){return ''}};
const tkR5=x=>Math.round(x*1e5)/1e5;
const tkNth=d=>Math.ceil(tkDate(d).getDate()/7);

/* Veritabanından gelen etkinliği temizle: bilinmeyen/bozuk alanlar atılır */
function tkClean(e){
  if(!e||typeof e!=='object'||typeof e.n!=='string'||!tkOk(e.d))return null;
  const o={n:e.n.slice(0,80),d:e.d};
  if(TK_HM.test(e.s||''))o.s=e.s;
  if(tkOk(e.de)&&e.de>e.d&&tkN(e.de)-tkN(e.d)<=366)o.de=e.de;
  if(o.s&&TK_HM.test(e.b||'')&&(o.de||e.b>o.s))o.b=e.b;
  if(TK_FREQ[e.r]){
    o.r=e.r;
    if(Number.isInteger(e.i)&&e.i>1&&e.i<100)o.i=e.i;
    if(e.r==='h'&&Array.isArray(e.w)){const w=[...new Set(e.w.filter(x=>Number.isInteger(x)&&x>=0&&x<7))].sort();if(w.length)o.w=w}
    if(e.r==='a'&&(e.m==='n'||e.m==='s'))o.m=e.m;
    if(tkOk(e.u)&&e.u>=e.d)o.u=e.u;
    if(Number.isInteger(e.k)&&e.k>0&&e.k<1000)o.k=e.k;
    if(Array.isArray(e.x)){const x=[...new Set(e.x.filter(tkOk))].sort().slice(-500);if(x.length)o.x=x}
  }
  if(Number.isInteger(e.c)&&e.c>0&&e.c<TK_COL.length)o.c=e.c;
  if(Number.isInteger(e.h)&&TK_REM.some(r=>r[0]===e.h))o.h=e.h;
  if(typeof e.yer==='string'&&e.yer){
    o.yer=e.yer.slice(0,120);
    if(Array.isArray(e.ll)&&e.ll.length===2&&e.ll.every(Number.isFinite)&&Math.abs(e.ll[0])<=90&&Math.abs(e.ll[1])<=180)o.ll=e.ll.map(tkR5);
  }
  if(typeof e.not==='string'&&e.not)o.not=e.not.slice(0,500);
  return o;
}
const tkParse=m=>{const o={};for(const [id,x] of Object.entries((m&&m.e)||{})){let e=null;try{e=tkClean(JSON.parse(x))}catch(_){}if(e)o[id]=e}return o};

/* ---------- Tekrar kuralları ---------- */
/* d günü bu etkinliğin bir tekrarının başlangıç günü mü (son gün ve çıkarılan günler dahil; noEnd: son günü yok say) */
function tkIsStart(e,d,noEnd){
  if(d<e.d||(!noEnd&&e.u&&d>e.u)||(e.x&&e.x.includes(d)))return false;
  if(!e.r)return d===e.d;
  const i=e.i||1,A=tkDate(e.d),B=tkDate(d);
  if(e.r==='g')return (tkN(d)-tkN(e.d))%i===0;
  if(e.r==='h'){
    const w=e.w||[A.getDay()];if(!w.includes(B.getDay()))return false;
    const wk=x=>Math.floor((tkN(x)+3)/7);return (wk(d)-wk(e.d))%i===0;
  }
  if(e.r==='a'){
    const md=(B.getFullYear()-A.getFullYear())*12+B.getMonth()-A.getMonth();if(md%i)return false;
    if(e.m==='n')return B.getDay()===A.getDay()&&Math.ceil(B.getDate()/7)===Math.ceil(A.getDate()/7);
    if(e.m==='s')return B.getDay()===A.getDay()&&B.getDate()+7>tkDim(B);
    return B.getDate()===A.getDate();
  }
  return (B.getFullYear()-A.getFullYear())%i===0&&B.getMonth()===A.getMonth()&&B.getDate()===A.getDate();
}
const tkLen=e=>e.de?tkN(e.de)-tkN(e.d):0;
/* d gününe düşen tekrarın başlangıç günü (çok günlü etkinlikler dahil) ya da null */
function tkOcc(e,d){const L=tkLen(e);for(let k=0;k<=L;k++){const s=tkAdd(d,-k);if(tkIsStart(e,s))return s}return null}
/* "X kez" → son tekrarın günü */
function tkCountEnd(e,k){let n=0;const st=tkN(e.d);for(let j=0;j<40000;j++){const d=tkS(st+j);if(tkIsStart(e,d,true)&&++n>=k)return d}return null}
/* Gün listesi: [{id, e, o:tekrarın başlangıcı}]; önceki günden süren ve tüm gün olanlar başta, sonra saate göre */
function tkDay(d){
  const out=[];
  for(const [id,e] of Object.entries(TK)){const o=tkOcc(e,d);if(o)out.push({id,e,o})}
  const key=x=>(x.o<d?'':x.e.s||'')+'\u0000'+x.e.n;
  return out.sort((p,q)=>key(p).localeCompare(key(q),'tr'));
}
function tkRepText(e){
  if(!e.r)return '';
  const i=e.i||1,A=tkDate(e.d);
  let t=i>1?`Her ${i} ${TK_FREQ[e.r]}`:TK_EVERY[e.r];
  if(e.r==='h')t+=' · '+(e.w||[A.getDay()]).slice().sort((a,b)=>(a+6)%7-(b+6)%7).map(x=>TK_DS[x]).join(', ');
  if(e.r==='a')t+=e.m==='n'?` · ayın ${tkNth(e.d)}. ${TK_DAYS[A.getDay()]}`:e.m==='s'?` · ayın son ${TK_DAYS[A.getDay()]}`:` · ayın ${A.getDate()}. günü`;
  if(e.k)t+=` · ${e.k} kez`;else if(e.u)t+=` · ${tkShort(e.u)} tarihine kadar`;
  return t;
}
function tkTimeText(x,d){
  const e=x.e,end=tkAdd(x.o,tkLen(e));
  if(e.de){
    if(d===x.o&&e.s)return esc(e.s)+'<br>başlar';
    if(d===end&&e.b)return esc(e.b)+'<br>biter';
    return 'Tüm gün';
  }
  return e.s?esc(e.s)+(e.b?'<br>'+esc(e.b):''):'Tüm gün';
}

/* ---------- Resmi tatiller (yıl yıl hesaplanır, önbellekte tutulur) ---------- */
const tkHolC={};
/* Paskalya: Gregoryen (Katolik) ve Jülyen (Ortodoks; 1900–2099 için +13 gün) */
function tkEaster(y,jul){
  if(jul){const a=y%4,b=y%7,c=y%19,d=(19*c+15)%30,e=(2*a+4*b-d+34)%7,m=Math.floor((d+e+114)/31),dd=(d+e+114)%31+1;return tkAdd(fmt(new Date(y,m-1,dd)),13)}
  const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mo=Math.floor((h+l-7*m+114)/31),da=(h+l-7*m+114)%31+1;
  return fmt(new Date(y,mo-1,da));
}
/* Ramazan (1 Şevval) ve Kurban (10 Zilhicce) bayramlarının ilk günü: Ümmülkura takvimi (2024–2027'de Diyanet ile aynı) */
function tkHijri(y){
  const out={};let f;
  try{f=new Intl.DateTimeFormat('en-u-ca-islamic-umalqura',{day:'numeric',month:'numeric'})}catch(e){return out}
  for(let n=tkN(y+'-01-01'),z=tkN(y+'-12-31');n<=z;n++){
    const p={};for(const x of f.formatToParts(new Date(n*864e5+12*36e5)))p[x.type]=x.value;
    if(p.month==='10'&&p.day==='1')out.ram=tkS(n);
    if(p.month==='12'&&p.day==='10')out.kur=tkS(n);
  }
  return out;
}
function tkHol(y){
  const c=tkTat(),key=c+y;if(!c)return {};
  if(tkHolC[key])return tkHolC[key];
  const o={},add=(d,n)=>{if(d&&d.startsWith(y+'-'))o[d]=o[d]?o[d]+' · '+n:n},md=(m,d)=>y+'-'+m+'-'+d,hj=tkHijri(y);
  if(c==='TR'){
    add(md('01','01'),'Yılbaşı');add(md('04','23'),'Ulusal Egemenlik ve Çocuk Bayramı');add(md('05','01'),'Emek ve Dayanışma Günü');
    add(md('05','19'),"Atatürk'ü Anma, Gençlik ve Spor Bayramı");add(md('07','15'),'Demokrasi ve Milli Birlik Günü');
    add(md('08','30'),'Zafer Bayramı');add(md('10','28'),'Cumhuriyet Bayramı arifesi');add(md('10','29'),'Cumhuriyet Bayramı');
    for(const [k,n,g] of [['ram','Ramazan Bayramı',3],['kur','Kurban Bayramı',4]])if(hj[k]){
      add(tkAdd(hj[k],-1),n+' arifesi');for(let j=0;j<g;j++)add(tkAdd(hj[k],j),n+' '+(j+1)+'. gün');
    }
  }else if(c==='BA'){
    add(md('01','01'),'Yeni Yıl');add(md('01','02'),'Yeni Yıl (2. gün)');add(md('01','07'),'Ortodoks Noeli');add(md('03','01'),'Bağımsızlık Günü');
    add(md('05','01'),'İşçi Bayramı');add(md('05','02'),'İşçi Bayramı (2. gün)');add(md('11','25'),'Devlet Günü');add(md('12','25'),'Katolik Noeli');
    add(tkEaster(y),'Katolik Paskalyası');add(tkEaster(y,true),'Ortodoks Paskalyası');
    if(hj.ram)add(hj.ram,'Ramazan Bayramı');if(hj.kur)add(hj.kur,'Kurban Bayramı');
  }
  return tkHolC[key]=o;
}
const tkHolOf=d=>tkHol(+d.slice(0,4))[d]||'';
async function tkRead(r){const s=await r.get();if(!s.exists)return null;const d=s.data();let cfg=null;try{cfg=JSON.parse(d.cfg||'null')}catch(e){}return {etkinlikler:tkParse(d),ayarlar:cfg}}

/* ---------- Kayıt ---------- */
function tkSt(){
  const el=$('tkSt');if(!tkRef){el.textContent='';return}
  if(!tkLoaded){el.textContent=navigator.onLine?'Yükleniyor…':'Çevrimdışı · yükleniyor…';return}
  const pend=tkMeta&&tkMeta.hasPendingWrites;
  if(tkFail){el.textContent='Kaydedilemedi';return}
  el.textContent=!navigator.onLine?(pend?'Çevrimdışı · sonra gönderilecek':'Çevrimdışı'):(pend?'Kaydediliyor…':'Kaydedildi');
}
function tkWrite(o){
  if(!tkRef)return;
  /* Sunucu reddederse (ör. belge çok büyük) değişiklik geri alınır; "Kaydedilemedi" bir sonraki başarılı kayda kadar kalır */
  tkRef.set(Object.assign({v:1,t:Date.now()},o),{merge:true}).then(()=>{if(tkFail){tkFail=false;tkSt()}},()=>{tkFail=true;tkSt()});
  tkSt();
}
/* Etkinliklerin belgede tutacağı yaklaşık bayt (değişiklikler uygulanmış hâliyle) */
function tkBytes(ch){
  const all=Object.assign({},TK,ch||{}),enc=new TextEncoder();let n=0;
  for(const [id,e] of Object.entries(all))if(e)n+=id.length+enc.encode(JSON.stringify(e)).length+8;
  return n;
}
/* Birden çok etkinliği tek yazmada değiştir: {id: etkinlik | null (sil)} */
function tkPutMany(ch){
  const e={},DEL=firebase.firestore.FieldValue.delete();
  for(const [id,v] of Object.entries(ch)){if(v){TK[id]=v;e[id]=tkRaw.e[id]=JSON.stringify(v)}else{delete TK[id];delete tkRaw.e[id];e[id]=DEL}}
  tkRender();tkWrite({e});
}
const tkPut=(id,e)=>tkPutMany({[id]:e});
const tkNewId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function tkSaveCfg(){tkRaw.cfg=JSON.stringify(tkCfg);tkWrite({cfg:tkRaw.cfg});tkRender()}
function tkStart(uid){
  tkStop();
  tkRef=db.collection('users').doc(uid).collection('apps').doc('takvim');
  tkUnsub=tkRef.onSnapshot({includeMetadataChanges:true},snap=>{
    const m=snap.exists?snap.data():null;
    /* Kendi yazmamızın yankısı ya da sadece "gönderildi" bilgisi geldiyse veri aynıdır: sadece durum yazısı güncellenir */
    if(tkLoaded&&tkSameRaw(m)){tkMeta=snap.metadata;tkSt();return}
    tkRaw={e:Object.assign({},(m&&m.e)||{}),cfg:(m&&m.cfg)||null};
    TK=tkParse(m);let c=null;try{c=JSON.parse((m&&m.cfg)||'null')}catch(e){}
    tkCfg=c&&typeof c==='object'?c:{};
    tkMeta=snap.metadata;tkLoaded=true;tkSt();tkRender();tkRemTick();
    if(location.hash==='#tkayar')tkFillCfg();
  },()=>{$('tkSt').textContent='Veriler okunamadı'});
  tkSt();
}
function tkSameRaw(m){
  const e=(m&&m.e)||{},a=tkRaw.e,k=Object.keys(e);
  if(((m&&m.cfg)||null)!==tkRaw.cfg||k.length!==Object.keys(a).length)return false;
  for(const id of k)if(e[id]!==a[id])return false;
  return true;
}
function tkStop(){if(tkUnsub)tkUnsub();tkUnsub=null;tkRef=null;tkRaw={e:{},cfg:null};tkMeta=null;tkLoaded=false;tkFail=false;TK={};tkCfg={};tkSt();tkRender();if(location.hash==='#tkayar')tkFillCfg()}
window.addEventListener('online',tkSt);window.addEventListener('offline',tkSt);

/* ---------- Y Fit özeti (sadece okunur) ---------- */
function tkFit(d){
  const out={sets:0,plan:null,kg:null,food:null};
  if(tkCfg.fit===false||typeof S!=='object'||!S)return out;
  const st=S.sets&&S.sets[d];
  if(st&&typeof st==='object')for(const v of Object.values(st))if(Array.isArray(v))out.sets+=v.filter(Boolean).length;
  const p=PLAN_OF(tkDate(d).getDay());if(p)out.plan=WK()[p];
  const w=(S.w||[]).find(x=>x.d===d);if(w)out.kg=w.kg;
  const l=dayLog(d);if(l.length)out.food=sums(l);
  return out;
}

/* ---------- Ay görünümü ---------- */
/* Takvim ekranı açık değilken çizilmez (Y Fit'te her kayıtta boşuna çizilmesin); açılınca open() çizer. */
const tkOn=()=>$('tk').classList.contains('on');
function tkRender(){
  if(!tkSel){tkSel=today();tkMon=tkSel.slice(0,7)}
  if(!tkOn())return;
  const [y,m]=tkMon.split('-').map(Number),first=new Date(y,m-1,1),t=today(),f0=tkFirst();
  $('tkMonth').textContent=first.toLocaleDateString('tr-TR',{month:'long',year:'numeric'});
  $('tkWd').innerHTML=[0,1,2,3,4,5,6].map(i=>`<span>${TK_DS[(i+f0)%7]}</span>`).join('');
  const off=(first.getDay()-f0+7)%7,cells=Math.ceil((off+tkDim(first))/7)*7;
  let h='';
  for(let i=0;i<cells;i++){
    const dt=new Date(y,m-1,1-off+i),d=fmt(dt),ev=tkDay(d),fit=tkFit(d).sets>0,hol=tkHolOf(d);
    const chips=(hol?[`<span class="ch hol">${esc(hol)}</span>`]:[]).concat(ev.map(x=>`<span class="ch" style="--c:${tkC(x.e)}">${esc(x.e.n)}</span>`));
    const more=chips.length>3?chips.length-2:0,show=more?chips.slice(0,2):chips;
    const lbl=dt.toLocaleDateString('tr-TR',{day:'numeric',month:'long',weekday:'long'})+(hol?', '+hol:'')+(ev.length?', '+ev.length+' etkinlik':'')+(fit?', antrenman yapıldı':'');
    h+=`<button type="button" data-tkd="${d}" class="${dt.getMonth()!==m-1?'out':''}${d===t?' now':''}${d===tkSel?' sel':''}${hol?' red':''}" aria-pressed="${d===tkSel}" aria-label="${esc(lbl)}"><span class="dn"><span class="num">${dt.getDate()}</span>${fit?'<b class="fit"></b>':''}</span>${show.join('')}${more?`<span class="more">+${more}</span>`:''}</button>`;
  }
  $('tkGrid').innerHTML=h;
  tkRenderDay();
  if(location.hash==='#tkliste')tkRenderList();
}
function tkEvBtn(x,d,list){
  const e=x.e,meta=[];
  if(e.de)meta.push(tkShort(x.o)+' – '+tkShort(tkAdd(x.o,tkLen(e))));
  if(e.r)meta.push(tkRepText(e));
  const tm=list?(e.s?esc(e.s):'Tüm gün'):tkTimeText(x,d);
  return `<button type="button" class="tkev" data-tke="${esc(x.id)}" data-tko="${x.o}" style="--c:${tkC(e)}"><span class="tm num">${tm}</span><span class="tb"><b>${esc(e.n)}</b>${e.yer?`<span class="mute">Konum: ${esc(e.yer)}</span>`:''}${e.not?`<span class="mute">${esc(e.not)}</span>`:''}${meta.length?`<small class="mute">${esc(meta.join(' · '))}</small>`:''}</span></button>`;
}
function tkRenderDay(){
  const d=tkSel,t=today(),hol=tkHolOf(d);
  $('tkDayH').textContent=tkLong(d)+(d===t?' · bugün':'');
  $('tkHolD').textContent=hol;$('tkHolD').hidden=!hol;
  const ev=tkDay(d);
  $('tkList').innerHTML=ev.length?ev.map(x=>tkEvBtn(x,d)).join(''):'<p class="mute tkempty">Bu gün için etkinlik yok. Eklemek için güne tekrar dokun.</p>';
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
  /* Seçili güne tekrar dokununca o güne yeni etkinlik */
  if(b.dataset.tkd===tkSel){tkEdit=null;location.hash='etkinlik';return}
  tkSel=b.dataset.tkd;tkMon=tkSel.slice(0,7);tkRender();
});
function tkShift(n){
  const [y,m]=tkMon.split('-').map(Number),d=new Date(y,m-1+n,1);
  tkMon=fmt(d).slice(0,7);const t=today();tkSel=t.slice(0,7)===tkMon?t:tkMon+'-01';tkRender();
}
$('tkPrev').addEventListener('click',()=>tkShift(-1));
$('tkNext').addEventListener('click',()=>tkShift(1));
$('tkToday').addEventListener('click',()=>{tkSel=today();tkMon=tkSel.slice(0,7);tkRender()});
/* Sağa/sola kaydırarak ay değiştir */
let tkTouch=null;
$('tkGrid').addEventListener('touchstart',e=>{const p=e.changedTouches[0];tkTouch=[p.clientX,p.clientY]},{passive:true});
$('tkGrid').addEventListener('touchend',e=>{
  if(!tkTouch)return;const p=e.changedTouches[0],dx=p.clientX-tkTouch[0],dy=p.clientY-tkTouch[1];tkTouch=null;
  if(Math.abs(dx)>60&&Math.abs(dy)<Math.abs(dx)/2)tkShift(dx<0?1:-1);
},{passive:true});
const tkOpenEv=b=>{if(!b||!TK[b.dataset.tke])return;tkEdit={id:b.dataset.tke,o:b.dataset.tko};location.hash='etkinlik'};
$('tkList').addEventListener('click',e=>tkOpenEv(e.target.closest('[data-tke]')));
$('tkAdd').addEventListener('click',()=>{tkEdit=null;location.hash='etkinlik'});
/* Y Fit satırına dokununca o günü Y Fit'te aç */
$('tkFitL').addEventListener('click',e=>{
  const b=e.target.closest('[data-tkgo]');if(!b)return;
  const go=b.dataset.tkgo,d=tkSel,dow=tkDate(d).getDay();
  if(go==='menu')fDate=d;
  if(go==='bugun'&&dateFor(dow)===d)sel=dow;
  if(go==='kilo')$('wDate').value=d;
  tkJump=d;renderAll();location.hash=go;
});
/* Takvimden açılan gün geçicidir: Y Fit'ten çıkınca Y Fit yine bugüne döner
   (yoksa ertesi sabah girilen kilo ya da yemek yanlışlıkla o eski güne yazılırdı). */
let tkJump=null;
window.addEventListener('hashchange',()=>{
  if(!tkJump)return;
  const s=subOf(location.hash.slice(1));if(s&&s.screen==='cut')return;
  const d=tkJump,t=today();tkJump=null;
  if(d===t)return;
  if(fDate===d)fDate=null;
  if($('wDate').value===d)$('wDate').value=t;
  if(sel===tkDate(d).getDay())sel=new Date().getDay();
  renderAll();
});

/* ---------- Liste ve arama ---------- */
function tkRenderList(){
  const q=$('tkQ').value.trim().toLocaleLowerCase('tr-TR'),t=today(),tn=tkN(t);
  const from=q?tn-730:tn,to=q?tn+730:tn+120,out=[];let n=0;
  const match=e=>!q||[e.n,e.yer,e.not].some(s=>s&&s.toLocaleLowerCase('tr-TR').includes(q));
  const evs=Object.entries(TK).filter(([,e])=>match(e));
  for(let k=from;k<=to&&n<150;k++){
    const d=tkS(k),hol=q?'':tkHolOf(d),items=[];
    /* Çok günlü etkinlik sadece başladığı gün (ya da listenin ilk günü) görünür */
    for(const [id,e] of evs){const o=tkOcc(e,d);if(o&&(o===d||k===from))items.push({id,e,o})}
    if(!items.length&&!hol)continue;
    items.sort((p,r)=>((p.e.s||'')+p.e.n).localeCompare((r.e.s||'')+r.e.n,'tr'));n+=items.length;
    out.push(`<h3 class="tklh${d<t?' past':''}">${esc(tkLong(d))}${d===t?' · bugün':''}</h3>${hol?`<p class="tkhol">${esc(hol)}</p>`:''}${items.map(x=>tkEvBtn(x,d,true)).join('')}`);
  }
  $('tkLst').innerHTML=out.length?out.join(''):`<p class="mute tkempty">${q?'Eşleşen etkinlik yok.':'Önümüzdeki 4 ayda etkinlik yok.'}</p>`;
  $('tkLstH').textContent=q?'Arama sonuçları (geçmiş ve gelecek 2 yıl)':'Önümüzdeki 4 ay';
}
$('tkQ').addEventListener('input',tkRenderList);
$('tkLst').addEventListener('click',e=>tkOpenEv(e.target.closest('[data-tke]')));

/* ---------- Etkinlik formu ---------- */
function tkColUI(){for(const b of document.querySelectorAll('#tkCols [data-tkc]')){const on=+b.dataset.tkc===tkCol;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}}
$('tkCols').innerHTML=TK_COL.map((c,i)=>`<button type="button" data-tkc="${i}" style="background:${c}" aria-label="${TK_COLN[i]}"></button>`).join('');
$('tkCols').addEventListener('click',e=>{const b=e.target.closest('[data-tkc]');if(b){tkCol=+b.dataset.tkc;tkColUI()}});
$('tkWdays').innerHTML=[1,2,3,4,5,6,0].map(i=>`<button type="button" data-tkw="${i}" aria-pressed="false" aria-label="${TK_DAYS[i]}">${TK_DS[i]}</button>`).join('');
$('tkWdays').addEventListener('click',e=>{const b=e.target.closest('[data-tkw]');if(b)b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true')});
const tkAllDay=()=>$('tkAll').checked;
function tkRemUI(keep){
  const all=tkAllDay(),v=keep!=null?keep:$('tkH').value;
  $('tkH').innerHTML='<option value="">Yok</option>'+TK_REM.filter(r=>!all||r[2]).map(r=>`<option value="${r[0]}">${esc(all?r[2]:r[1])}</option>`).join('');
  $('tkH').value=[...$('tkH').options].some(o=>o.value===String(v))?String(v):'';
}
function tkFormUI(){
  const all=tkAllDay(),r=$('tkR').value,end=$('tkUE').value,d=$('tkD').value;
  $('tkS').hidden=all;$('tkB').hidden=all;
  $('tkRepW').hidden=!r;
  $('tkIL').textContent=r?TK_FREQ[r]+' bir':'';
  $('tkWdays').hidden=r!=='h';$('tkMW').hidden=r!=='a';
  /* Haftalık tekrarda başlangıç günü her zaman dahildir: işaretli göster */
  if(r==='h'&&TK_ISO.test(d)){const b=document.querySelector(`#tkWdays [data-tkw="${tkDate(d).getDay()}"]`);if(b&&!document.querySelector('#tkWdays [aria-pressed=true]'))b.setAttribute('aria-pressed','true')}
  $('tkU').hidden=end!=='u';$('tkKW').hidden=end!=='k';
  if(TK_ISO.test(d)){
    const A=tkDate(d),n=tkNth(d),last=A.getDate()+7>tkDim(A),cur=$('tkM').value;
    $('tkM').innerHTML=`<option value="">Ayın ${A.getDate()}. günü</option>`+(n<5?`<option value="n">Ayın ${n}. ${TK_DAYS[A.getDay()]}</option>`:'')+(last?`<option value="s">Ayın son ${TK_DAYS[A.getDay()]}</option>`:'');
    $('tkM').value=[...$('tkM').options].some(o=>o.value===cur)?cur:'';
  }
}
for(const id of ['tkR','tkUE'])$(id).addEventListener('change',tkFormUI);
$('tkAll').addEventListener('change',()=>{
  if(!tkAllDay()&&!$('tkS').value){const [s,b]=tkNextHour();$('tkS').value=s;$('tkB').value=b}
  tkFormUI();tkRemUI();
});
/* Başlangıç değişince bitiş de aynı kadar kayar (süre korunur) */
let tkPrevD='';
$('tkD').addEventListener('focus',()=>{tkPrevD=$('tkD').value});
$('tkD').addEventListener('change',()=>{
  const d=$('tkD').value,de=$('tkDE').value;
  if(TK_ISO.test(d)){
    if(TK_ISO.test(tkPrevD)&&TK_ISO.test(de)&&de>=tkPrevD)$('tkDE').value=tkAdd(d,tkN(de)-tkN(tkPrevD));
    else if(!TK_ISO.test(de)||de<d)$('tkDE').value=d;
  }
  tkPrevD=d;tkFormUI();
});
$('tkS').addEventListener('change',()=>{const s=$('tkS').value,b=$('tkB').value;if(TK_HM.test(s)&&(!b||b<=s)&&$('tkDE').value===$('tkD').value)$('tkB').value=tkHM(Math.min(tkMin(s)+60,1439))});
function tkNextHour(){const h=new Date().getHours()+1;return h>23?['23:00','23:59']:[tkHM(h*60),tkHM(Math.min(h*60+60,1439))]}
/* Formu doldur. tkEdit: null (yeni) | {id, o:açılan tekrarın günü} | {copy:etkinlik} */
function tkOpenForm(){
  let e=null;
  if(tkEdit&&tkEdit.copy)e=tkEdit.copy;
  else if(tkEdit){e=TK[tkEdit.id];if(!e)tkEdit=null}
  const edit=!!(tkEdit&&tkEdit.id);
  $('tkFormH').textContent=edit?'Etkinliği düzenle':tkEdit&&tkEdit.copy?'Kopya etkinlik':'Yeni etkinlik';
  const d=e?(edit&&TK_ISO.test(tkEdit.o||'')?tkEdit.o:e.d):(tkSel||today());
  $('tkN').value=e?e.n:'';$('tkD').value=d;$('tkDE').value=e?tkAdd(d,tkLen(e)):d;tkPrevD=d;
  $('tkAll').checked=!!e&&!e.s;
  if(e){$('tkS').value=e.s||'';$('tkB').value=e.b||''}else{const [s,b]=tkNextHour();$('tkS').value=s;$('tkB').value=b}
  $('tkR').value=e&&e.r||'';$('tkI').value=e&&e.i||1;
  for(const b of document.querySelectorAll('#tkWdays [data-tkw]'))b.setAttribute('aria-pressed',!!(e&&e.r==='h'&&(e.w||[tkDate(e.d).getDay()]).includes(+b.dataset.tkw)));
  $('tkUE').value=e&&e.k?'k':e&&e.u?'u':'';$('tkU').value=e&&e.u||'';$('tkK').value=e&&e.k||10;
  $('tkYer').value=e&&e.yer||'';tkLL=e&&e.ll||null;tkYerUI();$('tkNot').value=e&&e.not||'';tkCol=e&&e.c||0;
  $('tkErr').textContent='';$('tkScope').hidden=true;tkPend=null;
  tkFormUI();$('tkM').value=e&&e.m||'';tkRemUI(e&&e.h!=null?e.h:'');tkColUI();tkRemNote();
  $('tkEditW').hidden=!edit;
}
/* Formdan etkinlik nesnesi; hata varsa metin döner */
function tkFromForm(){
  const n=$('tkN').value.trim(),d=$('tkD').value,de=$('tkDE').value,all=tkAllDay(),s=$('tkS').value,b=$('tkB').value,r=$('tkR').value;
  if(!n)return 'Bir başlık yaz.';
  if(!TK_ISO.test(d))return 'Başlangıç tarihini seç.';
  if(!TK_ISO.test(de)||de<d)return 'Bitiş tarihi başlangıçtan önce olamaz.';
  if(tkN(de)-tkN(d)>366)return 'Etkinlik en fazla 1 yıl sürebilir.';
  if(!all&&!TK_HM.test(s))return "Başlangıç saatini seç ya da Tüm gün'ü aç.";
  if(!all&&b&&de===d&&b<=s)return 'Bitiş saati başlangıçtan sonra olmalı.';
  const e={n:n.slice(0,80),d};
  if(de>d)e.de=de;
  if(!all){e.s=s;if(TK_HM.test(b))e.b=b}
  if(r){
    e.r=r;const i=+$('tkI').value;
    if(!Number.isInteger(i)||i<1||i>99)return 'Tekrar aralığı 1 ile 99 arasında olmalı.';
    if(i>1)e.i=i;
    if(r==='h'){
      const dow=tkDate(d).getDay(),w=[...document.querySelectorAll('#tkWdays [aria-pressed=true]')].map(x=>+x.dataset.tkw);
      const all7=[...new Set(w.concat(dow))].sort();
      if(all7.length>1)e.w=all7;
    }
    if(r==='a'&&$('tkM').value)e.m=$('tkM').value;
    const gap={g:1,h:7,a:28,y:365}[r]*(e.i||1);
    if(tkLen(e)>0&&tkLen(e)>=(e.w?1:gap))return 'Çok günlü etkinlik, bir sonraki tekrarından önce bitmeli.';
    const end=$('tkUE').value;
    if(end==='u'){const u=$('tkU').value;if(!TK_ISO.test(u))return 'Tekrarın son gününü seç.';if(u<d)return 'Tekrarın son günü başlangıçtan önce olamaz.';e.u=u}
    if(end==='k'){const k=+$('tkK').value;if(!Number.isInteger(k)||k<1||k>999)return 'Tekrar sayısı 1 ile 999 arasında olmalı.';e.k=k;const u=tkCountEnd(e,k);if(u)e.u=u}
  }
  if(tkCol)e.c=tkCol;
  if($('tkH').value!=='')e.h=+$('tkH').value;
  const yer=$('tkYer').value.trim(),not=$('tkNot').value.trim();
  if(yer){e.yer=yer.slice(0,120);if(tkLL)e.ll=tkLL}
  if(not)e.not=not.slice(0,500);
  return e;
}
/* Takvime dön; geri al çubuğu adres değiştikten sonra gösterilir (core.js adres değişince çubuğu gizler) */
function tkDone(sel,msg,undo){
  tkSel=sel;tkMon=sel.slice(0,7);tkEdit=null;tkPend=null;
  const go=()=>{if(msg)undoBar(msg,undo)};
  if(location.hash==='#takvim'){tkRender();go()}else{window.addEventListener('hashchange',go,{once:true});navDone('takvim',['takvim','tkliste'])}
}
$('tkForm').addEventListener('submit',ev=>{
  ev.preventDefault();
  const e=tkFromForm();
  if(typeof e==='string'){$('tkErr').textContent=e;return}
  $('tkErr').textContent='';
  if(e.h!=null)tkAskNotify();
  const id=tkEdit&&tkEdit.id,old=id&&TK[id];
  if(!old&&Object.keys(TK).length>=TK_MAX){$('tkErr').textContent='En fazla '+TK_MAX+' etkinlik kaydedebilirsin. Eskileri sil.';return}
  if(tkBytes({[id||'yeni']:e})>TK_BYTES){$('tkErr').textContent='Takvim dolu: notları uzun eski etkinlikleri silip tekrar dene.';return}
  if(old&&old.r){tkPend={k:'kaydet',e};tkScopeUI('Değişiklik hangi tekrarlara uygulansın?');return}
  tkPut(old?id:tkNewId(),e);
  tkDone(e.d,old?'Etkinlik güncellendi.':null,old?()=>tkPut(id,old):null);
});
/* Tekrarlanan etkinlik: kapsam seçimi (sadece bu / bu ve sonrakiler / tümü) */
function tkScopeUI(q){
  const old=TK[tkEdit.id],o=TK_ISO.test(tkEdit.o||'')?tkEdit.o:old.d;
  $('tkScopeQ').textContent=q;$('tkSc2').hidden=o===old.d;$('tkScope').hidden=false;
  $('tkScope').scrollIntoView({block:'nearest'});
}
$('tkScope').addEventListener('click',ev=>{
  const b=ev.target.closest('[data-tksc]');if(!b||!tkPend||!tkEdit)return;
  const sc=b.dataset.tksc;if(sc==='iptal'){tkPend=null;$('tkScope').hidden=true;return}
  const id=tkEdit.id,old=TK[id];if(!old){tkPend=null;return}
  const o=TK_ISO.test(tkEdit.o||'')?tkEdit.o:old.d,p=tkPend,ch={},undo={[id]:old};
  const exc=Object.assign({},old,{x:(old.x||[]).filter(x=>x!==o).concat(o).sort()});
  const stop=Object.assign({},old,{u:tkAdd(o,-1)});delete stop.k;
  if(stop.x){stop.x=stop.x.filter(x=>x<o);if(!stop.x.length)delete stop.x}
  const later=sc==='sonra'&&o!==old.d;
  if(p.k==='sil'){
    ch[id]=sc==='bu'?exc:later?stop:null;
    tkPutMany(ch);
    tkDone(o,sc==='bu'?'Sadece bu gün silindi.':later?'Bu ve sonraki tekrarlar silindi.':'Etkinlik silindi.',()=>tkPutMany(undo));
    return;
  }
  const e=p.e;
  if(sc==='bu'){
    const one=Object.assign({},e),nid=tkNewId();for(const k of ['r','i','w','m','u','k','x'])delete one[k];
    ch[id]=exc;ch[nid]=one;undo[nid]=null;
  }else if(later){
    const ne=Object.assign({},e),nid=tkNewId();
    if(old.k&&ne.k){delete ne.k;if(old.u)ne.u=old.u}
    if(old.x&&ne.r){const x=old.x.filter(x=>x>=ne.d);if(x.length)ne.x=x}
    ch[id]=stop;ch[nid]=ne;undo[nid]=null;
  }else{
    /* Tümü: tarih değiştiyse tüm seri aynı gün sayısı kadar kayar */
    const shift=tkN(e.d)-tkN(o),ne=Object.assign({},e,{d:tkAdd(old.d,shift)});
    if(ne.de)ne.de=tkAdd(ne.d,tkN(e.de)-tkN(e.d));
    if(ne.k){const u=tkCountEnd(ne,ne.k);if(u)ne.u=u}
    if(ne.u&&ne.u<ne.d)delete ne.u;
    if(old.x&&ne.r&&!shift)ne.x=old.x.slice();
    ch[id]=ne;
  }
  tkPutMany(ch);
  tkDone(e.d,'Etkinlik güncellendi.',()=>tkPutMany(undo));
});
$('tkDel').addEventListener('click',()=>{
  const id=tkEdit&&tkEdit.id,old=id&&TK[id];if(!old)return;
  if(old.r){tkPend={k:'sil'};tkScopeUI('Hangi tekrarlar silinsin?');return}
  tkPutMany({[id]:null});
  tkDone(old.d,'Etkinlik silindi.',()=>tkPut(id,old));
});
$('tkCopy').addEventListener('click',()=>{
  const id=tkEdit&&tkEdit.id,old=id&&TK[id];if(!old)return;
  const c=Object.assign({},old);delete c.x;
  if(!c.r&&TK_ISO.test(tkEdit.o||'')){c.d=tkEdit.o;if(old.de)c.de=tkAdd(c.d,tkLen(old))}
  tkEdit={copy:c};tkOpenForm();window.scrollTo(0,0);
});
$('tkIcs1').addEventListener('click',()=>{
  const id=tkEdit&&tkEdit.id,e=id&&TK[id];if(!e)return;
  tkDownload(tkIcs({[id]:e}),(e.n.replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'').slice(0,40)||'etkinlik')+'.ics');
  $('tkIcsMsg').textContent='Dosya indirildi. Açınca telefonunun takvimine eklenir; hatırlatmayı da o takvim verir.';
});
/* Yol tarifi: haritadan seçilmiş nokta varsa ona, yoksa yazılan adrese (telefonun harita uygulaması ya da Google Haritalar açılır) */
$('tkMap').addEventListener('click',()=>{
  const v=$('tkYer').value.trim();if(!v)return;
  window.open('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(tkLL?tkLL.join(','):v),'_blank','noopener');
});
function tkYerUI(){$('tkMap').hidden=!$('tkYer').value.trim()}
/* Konum metni silinirse haritadaki nokta da unutulur */
$('tkYer').addEventListener('input',()=>{if(!$('tkYer').value.trim())tkLL=null;tkYerUI()});

/* ---------- Haritadan konum seçme ----------
   Leaflet (apps/takvim/leaflet, BSD-2) ilk açılışta yüklenir. Harita: OpenStreetMap; arama ve adres bulma: Nominatim.
   İkisi de ücretsiz; kullanım kurallarına uymak için arama sadece Ara'ya basınca yapılır (yazarken değil) ve
   istekler arasında en az 1,1 sn beklenir. Seçilen yerin adı ve [enlem, boylam] etkinliğe yazılır. */
let tkLeafP=null,tkMapObj=null,tkMk=null,tkPickLL=null,tkPickName='',tkNomT=0,tkMapHist=false;
const TK_NOM='https://nominatim.openstreetmap.org/';
function tkLoadLeaflet(){
  if(window.L&&window.L.map)return Promise.resolve();
  return tkLeafP||(tkLeafP=new Promise((ok,no)=>{
    const l=document.createElement('link');l.rel='stylesheet';l.href='apps/takvim/leaflet/leaflet.css';document.head.appendChild(l);
    const sc=document.createElement('script');sc.src='apps/takvim/leaflet/leaflet.js';
    sc.onload=()=>ok();sc.onerror=()=>{tkLeafP=null;sc.remove();no(new Error('leaflet'))};document.head.appendChild(sc);
  }));
}
async function tkNom(path){
  const w=1100-(Date.now()-tkNomT);if(w>0)await new Promise(r=>setTimeout(r,w));
  tkNomT=Date.now();
  const r=await fetch(TK_NOM+path+'&format=jsonv2&addressdetails=1&accept-language=tr',{headers:{Accept:'application/json'}});
  if(!r.ok)throw new Error('nominatim '+r.status);
  return r.json();
}
/* Nominatim sonucundan kısa ad: "Yer adı (ya da cadde + no), şehir" */
function tkPlaceName(x){
  const a=x.address||{},parts=String(x.display_name||'').split(', ');
  const first=x.name||[a.road,a.house_number].filter(Boolean).join(' ')||parts[0]||'';
  const city=a.city||a.town||a.village||a.suburb||a.county||'';
  return (first+(city&&city!==first?', '+city:'')).slice(0,120);
}
const tkMapMsg=t=>{$('tkMapSel').textContent=t};
function tkSetPin(ll,name){
  tkPickLL=[tkR5(ll[0]),tkR5(ll[1])];tkPickName=name||'';
  if(tkMk)tkMk.setLatLng(ll);else tkMk=L.marker(ll,{icon:L.divIcon({className:'tkpin',iconSize:[26,26],iconAnchor:[13,26]}),keyboard:false}).addTo(tkMapObj);
  tkMapMsg(name?'Seçilen: '+name:'Seçilen nokta: '+tkPickLL.join(', '));
}
async function tkReverse(ll){
  tkSetPin(ll,'');tkMapMsg('Adres bulunuyor…');
  const want=tkPickLL.join();
  try{const x=await tkNom(`reverse?lat=${ll[0]}&lon=${ll[1]}&zoom=18`);if(want!==tkPickLL.join())return;tkSetPin(ll,x&&!x.error?tkPlaceName(x):'')}
  catch(e){if(want===tkPickLL.join())tkSetPin(ll,'')}
}
async function tkMapSearch(q){
  const box=$('tkMapR');q=q.trim();if(q.length<2){box.innerHTML='';return}
  $('tkMapGo').disabled=true;box.innerHTML='<p class="mute tknote">Aranıyor…</p>';
  try{
    const b=tkMapObj.getBounds(),vb=[b.getWest(),b.getNorth(),b.getEast(),b.getSouth()].map(x=>x.toFixed(4)).join(',');
    const list=await tkNom('search?q='+encodeURIComponent(q)+'&limit=6&viewbox='+vb);
    tkRes=Array.isArray(list)?list.filter(x=>Number.isFinite(+x.lat)&&Number.isFinite(+x.lon)):[];
    box.innerHTML=tkRes.length?tkRes.map((x,i)=>`<button type="button" class="tkmapi" data-tkr="${i}"><b>${esc(tkPlaceName(x))}</b><span class="mute">${esc(String(x.display_name||'').slice(0,140))}</span></button>`).join(''):'<p class="mute tknote">Sonuç bulunamadı. Başka bir şekilde yaz ya da haritaya dokun.</p>';
  }catch(e){box.innerHTML='<p class="tknote" style="color:var(--bad)">Arama yapılamadı. İnternet bağlantını kontrol et.</p>'}
  $('tkMapGo').disabled=false;
}
let tkRes=[];
$('tkMapR').addEventListener('click',e=>{
  const b=e.target.closest('[data-tkr]');if(!b)return;const x=tkRes[+b.dataset.tkr];if(!x)return;
  const ll=[+x.lat,+x.lon];tkMapObj.setView(ll,17);tkSetPin(ll,tkPlaceName(x));$('tkMapR').innerHTML='';
});
$('tkMapF').addEventListener('submit',e=>{e.preventDefault();$('tkMapQ').blur();tkMapSearch($('tkMapQ').value)});
$('tkPick').addEventListener('click',async()=>{
  const w=$('tkMapW');w.hidden=false;document.body.classList.add('tknoscroll');
  /* Telefonun geri tuşu önce haritayı kapatsın (adres değişmez, form korunur) */
  history.pushState({tkmap:1},'');tkMapHist=true;
  const yer=$('tkYer').value.trim();
  $('tkMapQ').value=tkLL?'':yer;$('tkMapR').innerHTML='';tkPickLL=null;tkPickName='';
  tkMapMsg('Harita yükleniyor…');
  try{await tkLoadLeaflet()}catch(e){tkMapMsg('Harita yüklenemedi. İnternet bağlantını kontrol et.');return}
  if(w.hidden)return;
  const tat=tkTat(),def=tat==='BA'?[[43.8563,18.4131],13]:tat==='TR'?[[41.0082,28.9784],11]:[[44,18],4];
  if(!tkMapObj){
    tkMapObj=L.map('tkMapM',{zoomControl:true,attributionControl:true});
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(tkMapObj);
    tkMapObj.attributionControl.setPrefix(false);
    tkMapObj.on('click',ev=>tkReverse([ev.latlng.lat,ev.latlng.lng]));
  }
  if(tkMk){tkMk.remove();tkMk=null}
  tkMapObj.invalidateSize();
  if(tkLL){tkMapObj.setView(tkLL,17);tkSetPin(tkLL,yer)}
  else{tkMapObj.setView(def[0],def[1]);tkMapMsg('Haritaya dokunarak ya da arayarak bir yer seç.');if(yer)tkMapSearch(yer)}
  setTimeout(()=>tkMapObj&&tkMapObj.invalidateSize(),200);
});
function tkMapClose(){$('tkMapW').hidden=true;document.body.classList.remove('tknoscroll')}
function tkMapBack(){if(tkMapHist){tkMapHist=false;history.back()}else tkMapClose()}
window.addEventListener('popstate',()=>{if(tkMapHist||!$('tkMapW').hidden){tkMapHist=false;tkMapClose()}});
window.addEventListener('hashchange',()=>{tkMapHist=false;tkMapClose()});
$('tkMapX').addEventListener('click',tkMapBack);
$('tkMapOk').addEventListener('click',()=>{
  if(!tkPickLL){tkMapMsg('Önce haritaya dokunarak ya da arayarak bir yer seç.');return}
  tkLL=tkPickLL;$('tkYer').value=tkPickName||$('tkYer').value.trim()||tkPickLL.join(', ');tkYerUI();
  tkMapBack();
});
$('tkMapMe').addEventListener('click',()=>{
  if(!navigator.geolocation){tkMapMsg('Bu cihazda konum bulunamıyor.');return}
  tkMapMsg('Konumun bulunuyor…');
  navigator.geolocation.getCurrentPosition(p=>{const ll=[p.coords.latitude,p.coords.longitude];if(tkMapObj){tkMapObj.setView(ll,17);tkReverse(ll)}},
    ()=>tkMapMsg('Konumun alınamadı. Telefonun konum iznini kontrol et ya da haritaya dokun.'),{enableHighAccuracy:true,timeout:15000,maximumAge:60000});
});
$('tkH').addEventListener('change',tkRemNote);
function tkRemNote(){$('tkRemNote').hidden=$('tkH').value===''}

/* ---------- Hatırlatıcılar ----------
   Y açıkken (ekranda ya da arka planda) her 30 sn bakılır; zamanı gelen hatırlatma bildirim olarak gösterilir
   (izin yoksa sadece uygulama içinde). Uygulama kapalıyken bildirim için sunucu gerekir (ücretsiz planda yok):
   bunun yerine etkinlik .ics ile telefonun kendi takvimine eklenir, hatırlatmayı o takvim verir. */
function tkFired(){try{return JSON.parse(localStorage.getItem('y-tk-fired')||'{}')||{}}catch(e){return {}}}
function tkRemTick(){
  if(!tkLoaded)return;
  const now=Date.now(),t=today(),fired=tkFired();let ch=false;
  for(const [k,v] of Object.entries(fired))if(now-v>9*864e5){delete fired[k];ch=true}
  for(const [id,e] of Object.entries(TK)){
    if(e.h==null)continue;
    for(let j=-1;j<=8;j++){
      const d=tkAdd(t,j);if(!tkIsStart(e,d))continue;
      const at=tkDate(d).getTime()+(e.s?tkMin(e.s):540)*6e4-e.h*6e4,key=id+'|'+d;
      if(now>=at&&now-at<15*6e4&&!fired[key]){fired[key]=now;ch=true;tkNotify(e,d)}
    }
  }
  if(ch)try{localStorage.setItem('y-tk-fired',JSON.stringify(fired))}catch(e){}
}
function tkNotify(e,d){
  const body=(d===today()?'Bugün':tkLong(d))+(e.s?' '+e.s:'')+(e.yer?' · '+e.yer:'');
  $('tkToastT').textContent=e.n+' · '+body;$('tkToast').hidden=false;
  try{
    if(window.Notification&&Notification.permission==='granted'){
      /* Bildirime dokununca Y takvimde açılır (service worker'daki notificationclick) */
      const o={body,tag:'y-tk-'+d+'-'+e.n,icon:'icon-192.png',data:{hash:'takvim'}};
      if(navigator.serviceWorker&&navigator.serviceWorker.controller)navigator.serviceWorker.ready.then(r=>r.showNotification(e.n,o)).catch(()=>{});
      else{const n=new Notification(e.n,o);n.onclick=()=>{try{window.focus()}catch(x){}location.hash='takvim';n.close()}}
    }
  }catch(x){}
  try{if(navigator.vibrate)navigator.vibrate([200,100,200])}catch(x){}
}
$('tkToastX').addEventListener('click',()=>{$('tkToast').hidden=true});
function tkAskNotify(){try{if(window.Notification&&Notification.permission==='default')Notification.requestPermission().then(tkNotifUI).catch(()=>{})}catch(e){}}
setInterval(tkRemTick,30000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')tkRemTick()});

/* ---------- .ics (iCalendar): telefon takvimine aktar / içe aktar ---------- */
const tkIE=s=>String(s).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');
const tkID=d=>d.replace(/-/g,'');
function tkFold(l){const out=[];let s=l;while(s.length>72){out.push(s.slice(0,72));s=' '+s.slice(72)}out.push(s);return out.join('\r\n')}
function tkIcs(evs){
  const L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Y//Y Takvim//TR','CALSCALE:GREGORIAN'],stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
  const dt=(d,t)=>t?`:${tkID(d)}T${t.replace(':','')}00`:`;VALUE=DATE:${tkID(d)}`;
  for(const [id,e] of Object.entries(evs)){
    const end=e.de||e.d;
    L.push('BEGIN:VEVENT','UID:'+id+'@y-takvim','DTSTAMP:'+stamp,'DTSTART'+dt(e.d,e.s));
    if(e.s)L.push('DTEND'+dt(end,e.b||(end===e.d?tkHM(Math.min(tkMin(e.s)+60,1439)):e.s)));
    else L.push('DTEND'+dt(tkAdd(end,1)));
    L.push('SUMMARY:'+tkIE(e.n));
    if(e.yer)L.push('LOCATION:'+tkIE(e.yer));
    if(e.ll)L.push('GEO:'+e.ll[0]+';'+e.ll[1]);
    if(e.not)L.push('DESCRIPTION:'+tkIE(e.not));
    if(e.r){
      const A=tkDate(e.d),BD=['SU','MO','TU','WE','TH','FR','SA'];
      let r='RRULE:FREQ='+{g:'DAILY',h:'WEEKLY',a:'MONTHLY',y:'YEARLY'}[e.r];
      if(e.i)r+=';INTERVAL='+e.i;
      if(e.r==='h'&&e.w)r+=';BYDAY='+e.w.map(x=>BD[x]).join(',');
      if(e.r==='a'&&e.m)r+=';BYDAY='+(e.m==='s'?-1:tkNth(e.d))+BD[A.getDay()];
      if(e.k)r+=';COUNT='+e.k;else if(e.u)r+=';UNTIL='+tkID(e.u)+(e.s?'T235959':'');
      L.push(r);
      for(const x of e.x||[])L.push('EXDATE'+dt(x,e.s));
    }
    if(e.h!=null){
      const m=e.s?e.h:e.h-540,tr=m>0?'-PT'+m+'M':'PT'+(-m)+'M';
      L.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+tkIE(e.n),'TRIGGER:'+tr,'END:VALARM');
    }
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(tkFold).join('\r\n')+'\r\n';
}
function tkDownload(text,name){
  const url=URL.createObjectURL(new Blob([text],{type:'text/calendar;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}
const tkIU=s=>s.replace(/\\n/gi,'\n').replace(/\\([\\;,])/g,'$1');
/* iCalendar tarih/saat → {d, s?}; "Z" ile biten UTC saatler bu cihazın saatine çevrilir */
function tkIDt(v,p){
  const m=/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(String(v).trim());if(!m)return null;
  if(!m[4]||/VALUE=DATE(?!-)/i.test(p))return {d:`${m[1]}-${m[2]}-${m[3]}`};
  if(m[7]){const dt=new Date(Date.UTC(+m[1],m[2]-1,+m[3],+m[4],+m[5]));return {d:fmt(dt),s:tkHM(dt.getHours()*60+dt.getMinutes())}}
  return {d:`${m[1]}-${m[2]}-${m[3]}`,s:`${m[4]}:${m[5]}`};
}
function tkIcsParse(text){
  const lines=text.replace(/\r\n|\r/g,'\n').replace(/\n[ \t]/g,'').split('\n'),out=[];let ev=null,alarm=false;
  for(const ln of lines){
    const i=ln.indexOf(':');if(i<0)continue;
    const head=ln.slice(0,i),val=ln.slice(i+1),name=head.split(';')[0].toUpperCase(),par=head.slice(name.length);
    if(name==='BEGIN'&&val==='VEVENT'){ev={};continue}
    if(!ev)continue;
    if(name==='BEGIN'&&val==='VALARM'){alarm=true;continue}
    if(name==='END'&&val==='VALARM'){alarm=false;continue}
    if(name==='END'&&val==='VEVENT'){out.push(ev);ev=null;continue}
    if(alarm){if(name==='TRIGGER'&&ev.trig==null)ev.trig=val;continue}
    if(name==='EXDATE')(ev.EXDATE=ev.EXDATE||[]).push(...val.split(',').map(v=>tkIDt(v,par)).filter(Boolean));
    else if(name==='DTSTART'||name==='DTEND'||name==='RECURRENCE-ID')ev[name]=tkIDt(val,par);
    else ev[name]=val;
  }
  const res=[],BD=['SU','MO','TU','WE','TH','FR','SA'];
  /* Tekrarın tek bir günü değiştirilmiş ya da iptal edilmişse (Google/Apple takvimi böyle verir: aynı UID + RECURRENCE-ID)
     o gün seriden çıkarılır; değiştirilmiş hâli ayrı bir etkinlik olur. Seri silinmez. */
  const ovr={};
  for(const v of out)if(v['RECURRENCE-ID'])(ovr[v.UID||'']=ovr[v.UID||'']||[]).push(v['RECURRENCE-ID'].d);
  for(const v of out){
    if(!v.DTSTART||!v.SUMMARY||(v.STATUS||'').toUpperCase()==='CANCELLED')continue;
    const rid=v['RECURRENCE-ID'];
    const st=v.DTSTART,e={n:tkIU(v.SUMMARY).slice(0,80)||'Etkinlik',d:st.d};
    if(st.s)e.s=st.s;
    if(v.DTEND){
      const en=v.DTEND;
      if(!en.s||!st.s){const last=en.s?en.d:tkAdd(en.d,-1);if(last>e.d)e.de=last}
      else{if(en.d>e.d)e.de=en.d;if(en.d>e.d||en.s>e.s)e.b=en.s}
    }
    if(v.LOCATION)e.yer=tkIU(v.LOCATION).slice(0,120);
    if(v.GEO){const g=v.GEO.split(/[;,]/).map(Number);if(g.length===2)e.ll=g}
    if(v.DESCRIPTION)e.not=tkIU(v.DESCRIPTION).slice(0,500);
    if(v.RRULE){
      const R=Object.fromEntries(v.RRULE.split(';').map(x=>x.split('=')));
      const f={DAILY:'g',WEEKLY:'h',MONTHLY:'a',YEARLY:'y'}[R.FREQ];
      if(f){
        e.r=f;const iv=parseInt(R.INTERVAL,10);if(iv>1&&iv<100)e.i=iv;
        if(f==='h'&&R.BYDAY){const w=[...new Set(R.BYDAY.split(',').map(x=>BD.indexOf(x.slice(-2))).filter(x=>x>=0).concat(tkDate(e.d).getDay()))].sort();if(w.length>1)e.w=w}
        if(f==='a'&&R.BYDAY){const n=parseInt(R.BYDAY,10);if(n)e.m=n<0?'s':'n'}
        if(R.UNTIL){const u=tkIDt(R.UNTIL,'');if(u)e.u=u.d}
        const k=parseInt(R.COUNT,10);if(k>0&&k<1000){e.k=k;const u=tkCountEnd(e,k);if(u)e.u=u}
        const x=(v.EXDATE||[]).map(x=>x.d).concat(ovr[v.UID||'']||[]);if(x.length)e.x=x;
      }
    }
    if(v.trig){
      const m=/^(-)?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(v.trig.trim());
      if(m){
        let min=((+m[2]||0)*10080+(+m[3]||0)*1440+(+m[4]||0)*60+(+m[5]||0))*(m[1]?1:-1);if(!e.s)min+=540;
        const opts=TK_REM.filter(r=>e.s||r[2]);e.h=opts.reduce((a,r)=>Math.abs(r[0]-min)<Math.abs(a[0]-min)?r:a)[0];
      }
    }
    const c=tkClean(e);if(c)res.push([v.UID?v.UID+(rid?'|'+rid.d:''):'',c]);
  }
  return res;
}
const tkHash=s=>{let h=5381;for(let i=0;i<s.length;i++)h=(Math.imul(h,33)^s.charCodeAt(i))>>>0;return h.toString(36)};
$('tkImp').addEventListener('change',async()=>{
  const f=$('tkImp').files[0];$('tkImp').value='';if(!f)return;
  const msg=$('tkIoMsg');
  if(f.size>3e6){msg.textContent='Dosya çok büyük (en fazla 3 MB).';return}
  let list=[];try{list=tkIcsParse(await f.text())}catch(e){}
  if(!list.length){msg.textContent='Dosyada etkinlik bulunamadı. .ics (iCalendar) dosyası seç.';return}
  const ch={};let n=0,skip=0,size=tkBytes();const enc=new TextEncoder();
  /* Aynı dosya iki kez aktarılırsa etkinlikler çoğalmaz: kimlik dosyadaki UID'den türetilir */
  for(const [uid,e] of list){
    const id=uid?'i'+tkHash(uid):tkNewId()+n,cur=ch[id]||TK[id];
    const add=id.length+enc.encode(JSON.stringify(e)).length+8-(cur?id.length+enc.encode(JSON.stringify(cur)).length+8:0);
    if((!cur&&Object.keys(TK).length+n>=TK_MAX)||size+add>TK_BYTES){skip++;continue}
    if(!cur)n++;
    size+=add;ch[id]=e;
  }
  if(Object.keys(ch).length)tkPutMany(ch);
  msg.textContent=`${Object.keys(ch).length} etkinlik aktarıldı.`+(skip?` ${skip} etkinlik, takvim dolduğu için alınmadı (en fazla ${TK_MAX} etkinlik).`:'');
});
$('tkExp').addEventListener('click',()=>{
  const msg=$('tkIoMsg');
  if(!Object.keys(TK).length){msg.textContent='Henüz etkinlik yok.';return}
  tkDownload(tkIcs(TK),'y-takvim-'+today()+'.ics');msg.textContent='Dosya indirildi. Açınca etkinlikler telefonunun takvimine eklenir.';
});

/* ---------- Ayarlar ---------- */
function tkNotifUI(){
  const ok=window.Notification&&Notification.permission;
  $('tkNotifSt').textContent=!ok?'Bu tarayıcı bildirimleri desteklemiyor; hatırlatmalar sadece uygulama içinde görünür.':ok==='granted'?'Bildirimler açık.':ok==='denied'?'Bildirimler engelli. Telefon ayarlarından Y için bildirimlere izin ver.':'Bildirim izni henüz verilmedi.';
  $('tkNotifGo').hidden=ok!=='default';
}
/* Veri yüklenmeden ayar değişirse ilk gelen kayıt onu ezerdi: yüklenene kadar ayarlar kapalı */
function tkFillCfg(){$('tkIlk').value=String(tkFirst());$('tkTat').value=tkTat();$('tkFitOn').checked=tkCfg.fit!==false;for(const id of ['tkIlk','tkTat','tkFitOn','tkImp'])$(id).disabled=!tkLoaded;tkNotifUI()}
$('tkIlk').addEventListener('change',()=>{tkCfg=Object.assign({},tkCfg,{ilk:+$('tkIlk').value});tkSaveCfg()});
$('tkTat').addEventListener('change',()=>{tkCfg=Object.assign({},tkCfg,{tat:$('tkTat').value});tkSaveCfg()});
$('tkFitOn').addEventListener('change',()=>{tkCfg=Object.assign({},tkCfg,{fit:$('tkFitOn').checked});tkSaveCfg()});
$('tkNotifGo').addEventListener('click',()=>{try{Notification.requestPermission().then(tkNotifUI)}catch(e){}});

SUBS.push({screen:'tk',views:TK_VIEWS,
  open(h){
    const sub=h==='etkinlik'||h==='tkayar';
    $('tkBack').href=sub?'#takvim':'#ana';
    $('tkBack').setAttribute('aria-label',sub?'Takvime dön':'Ana menü');
    $('tkAdd').hidden=sub;$('tkSet').hidden=sub;$('tkTabs').hidden=sub;
    for(const a of document.querySelectorAll('#tkTabs a')){const on=a.dataset.v===h;a.classList.toggle('on',on);a.setAttribute('aria-current',on?'page':'false')}
    if(h==='etkinlik')tkOpenForm();
    else if(h==='tkayar')tkFillCfg();
    else if(h==='tkliste')tkRenderList();
    else tkRender();
    tkRemTick();
  },
  start(uid){tkStart(uid)},
  stop(){tkStop()},
  day(prev,d){if(tkSel===prev){tkSel=d;tkMon=d.slice(0,7)}tkRender()}
});
