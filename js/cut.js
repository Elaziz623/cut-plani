'use strict';
/* Cut Planı uygulaması: veri, ekranlar, plan ayarları. */
/* ---------- Cut Planı ---------- */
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
const blank=()=>({t:0,w:[],sets:{},kg:{},meals:{}});
/* Varsayılan (örnek) plan: kullanıcı ayarlardan kaydedince S.cfg kullanılır */
const DEF={goalLo:72,goalHi:74,kcalLo:2200,kcalHi:2400,protLo:150,protHi:170,lossLo:0.5,lossHi:0.7,
 days:{0:'',1:'',2:'UA',3:'LA',4:'',5:'UB',6:'LB'},times:{2:'16:00–17:15',3:'11:00–12:15',5:'11:00–12:15',6:''},
 meals:[['Kahvaltı','3 yumurta, 2 dilim ekmek, 30 g peynir, domates-salatalık',460,31],['Öğle','Izgara tavuk (~150 g), salata, küçük porsiyon pilav',650,50],['Ara öğün','250 g süzme yoğurt, 1 muz',250,26],['Akşam','Izgara köfte, bol salata, yarım ekmek',650,32],['Gece','1 kutu ton balığı (suda), 1 dilim ekmek',250,27]]};
const C=()=>{const c=S.cfg||{};return Object.assign({},DEF,c,{days:Object.assign({},DEF.days,c.days||{}),times:Object.assign({},c.days?{}:DEF.times,c.times||{}),meals:Array.isArray(c.meals)?c.meals:DEF.meals})};
const WK=()=>(S.cfg&&S.cfg.workouts&&Object.keys(S.cfg.workouts).length)?S.cfg.workouts:W;
const PLAN_OF=d=>{const id=C().days[d];return id&&WK()[id]?id:null};
const shortN=n=>{n=String(n).replace(/\s+/g,'');return n.length>8?n.slice(0,7)+'…':n};
const nk=n=>Number(n).toLocaleString('tr-TR');
let S=blank(),sel=new Date().getDay(),ref=null,unsub=null;
const st=t=>{$('saveSt').textContent=t};

function save(){
  S.t=Date.now();renderAll();
  if(!ref)return;
  st(navigator.onLine?'Kaydediliyor…':'Çevrimdışı · sonra gönderilecek');
  ref.set({data:JSON.stringify(S),t:S.t}).catch(()=>st('Kaydedilemedi'));
}
function listen(uid){
  if(unsub)unsub();
  ref=db.collection('users').doc(uid).collection('apps').doc('cutplan');
  let first=true;
  unsub=ref.onSnapshot({includeMetadataChanges:true},snap=>{
    if(snap.exists){try{S=Object.assign(blank(),JSON.parse(snap.data().data))}catch(e){}}
    else if(first&&!snap.metadata.fromCache){
      /* Eski sürümden (bu cihazda kalan) kayıtları bir kez taşı */
      try{const old=JSON.parse(localStorage.getItem('cutplan-v1')||'null');if(old&&old.t&&!localStorage.getItem('y-migrated')){localStorage.setItem('y-migrated','1');S=Object.assign(blank(),old);save()}}catch(e){}
    }
    first=false;
    st(snap.metadata.hasPendingWrites?(navigator.onLine?'Kaydediliyor…':'Çevrimdışı · sonra gönderilecek'):(snap.metadata.fromCache&&!navigator.onLine?'Çevrimdışı':'Kaydedildi'));
    renderAll();
  },()=>st('Veriler okunamadı'));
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
    $('exList').innerHTML=`<div class="card rest"><h2>Bugün dinlen</h2><p class="mute" style="margin:0">Dinlenme günü. 8–10 bin adım at.</p></div>`;
    return;
  }
  const w=WK()[k];const done=(S.sets[date]||{});
  $('wName').textContent=w.n;$('wTime').innerHTML=esc(w.s)+'<br><span class="num">'+esc(C().times[sel]||'Saat ayarlanmadı')+'</span>';
  let tot=0,ok=0;
  $('exList').innerHTML=w.x.map(([n,s,r],i)=>{
    const a=done[n]||[];tot+=s;
    let b='';for(let j=0;j<s;j++){if(a[j])ok++;b+=`<button class="${a[j]?'done':''}" data-ex="${i}" data-s="${j}" aria-label="${esc(n)} set ${j+1}" aria-pressed="${!!a[j]}">${j+1}</button>`}
    const kv=S.kg[n]!=null?S.kg[n]:'';
    return `<div class="card ex"><div class="exh"><h3>${esc(n)}</h3><span class="num">${s} × ${esc(r)}</span></div><div class="exr"><label class="kg"><input type="text" inputmode="decimal" autocomplete="off" data-kg="${i}" value="${esc(kv)}" aria-label="${esc(n)} kg">kg</label><div class="sets">${b}</div></div></div>`;
  }).join('');
  $('prog').textContent=`${ok} / ${tot} set tamamlandı`;
  $('barI').style.width=(tot?ok/tot*100:0)+'%';
}
$('days').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;sel=+b.dataset.d;renderWorkout()});
$('exList').addEventListener('click',e=>{
  const b=e.target.closest('button[data-ex]');if(!b)return;
  const w=WK()[PLAN_OF(sel)],date=dateFor(sel),n=w.x[+b.dataset.ex][0],j=+b.dataset.s;
  S.sets[date]=S.sets[date]||{};const a=S.sets[date][n]=S.sets[date][n]||[];a[j]=!a[j];
  save();
});
$('exList').addEventListener('change',e=>{
  const i=e.target.dataset.kg;if(i==null)return;
  const n=WK()[PLAN_OF(sel)].x[+i][0];const v=parseFloat(String(e.target.value).replace(',','.'));
  if(isNaN(v))delete S.kg[n];else S.kg[n]=v;save();
});

function sortedW(){return S.w.slice().sort((a,b)=>a.d<b.d?-1:1)}
function avg7(list,idx){const end=new Date(list[idx].d);const xs=list.filter((p,i)=>i<=idx&&(end-new Date(p.d))/864e5<7);return xs.reduce((s,p)=>s+p.kg,0)/xs.length}
function renderWeight(){
  const L=sortedW();
  if(!L.length){$('stLast').textContent='–';$('stAvg').textContent='–';$('stLeft').textContent='–';$('wList').innerHTML='';drawChart();return}
  const last=L[L.length-1].kg,a=avg7(L,L.length-1);
  $('stLast').textContent=nf(last);$('stAvg').textContent=nf(a);
  const gh=C().goalHi;$('stLeft').textContent=a<=gh?'Hedefte':nf(a-gh)+' kg';
  $('wList').innerHTML=L.slice(-14).reverse().map(p=>`<li><span>${esc(pretty(p.d))}</span><span><b class="num">${esc(nf(p.kg))} kg</b><button class="x" data-del="${esc(p.d)}" aria-label="Sil">×</button></span></li>`).join('');
  drawChart();
}
function drawChart(){
  const s=$('chart'),Wd=s.clientWidth,H=s.clientHeight;if(!Wd)return;
  const L=sortedW();
  if(L.length<2){s.innerHTML=`<text x="${Wd/2}" y="${H/2}" text-anchor="middle" fill="currentColor" style="font-size:15px;opacity:.6">Grafik için en az 2 tartı gir</text>`;return}
  const pl=34,pr=10,pt=10,pb=24;
  const t0=+new Date(L[0].d),t1=+new Date(L[L.length-1].d);
  const ks=L.map(p=>p.kg);const lo=Math.floor(Math.min(...ks,C().goalLo)-1),hi=Math.ceil(Math.max(...ks)+1);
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
  if(isNaN(v)||v<40||v>200)return;
  const d=today();S.w=S.w.filter(p=>p.d!==d);S.w.push({d,kg:Math.round(v*10)/10});
  $('wIn').value='';save();
});
$('wList').addEventListener('click',e=>{const b=e.target.closest('[data-del]');if(!b)return;S.w=S.w.filter(p=>p.d!==b.dataset.del);save()});

function renderMeals(){
  const on=S.meals[today()]||[];let k=0,p=0;
  $('meals').innerHTML=C().meals.map(([n,d,kc,pr],i)=>{if(on[i]){k+=kc;p+=pr}return `<button class="meal ${on[i]?'on':''}" data-m="${i}" aria-pressed="${!!on[i]}"><span class="ck">${on[i]?'✓':''}</span><span style="flex:1"><span class="mt">${esc(n)}</span><span class="md">${esc(d)}</span></span><span class="num mute" style="font-size:14px;text-align:right">~${kc} kcal<br>~${pr} g</span></button>`}).join('');
  $('tK').textContent=k.toLocaleString('tr-TR');$('tP').textContent=p+' g';
}
$('meals').addEventListener('click',e=>{const b=e.target.closest('[data-m]');if(!b)return;const d=today();const a=S.meals[d]=S.meals[d]||[];a[+b.dataset.m]=!a[+b.dataset.m];save()});

function renderLabels(){
  const c=C(),r=(a,b)=>a===b?nk(a):nk(a)+'–'+nk(b);
  $('stLeftL').textContent='Hedefe ('+nk(c.goalHi)+' kg)';$('bandL').textContent=r(c.goalLo,c.goalHi)+' kg';
  $('tKL').textContent='/ '+r(c.kcalLo,c.kcalHi)+' kcal';$('tPL').textContent='/ '+r(c.protLo,c.protHi)+' g protein';
  $('planLead').textContent='Hedef: '+r(c.goalLo,c.goalHi)+' kg, haftada '+r(c.lossLo,c.lossHi)+' kg kayıp.';
  const rows=[['Kalori',r(c.kcalLo,c.kcalHi)+' kcal/gün'],['Protein',r(c.protLo,c.protHi)+' g/gün'],['Kilo kaybı',r(c.lossLo,c.lossHi)+' kg/hafta'],['Antrenman',[1,2,3,4,5,6,0].filter(d=>c.days[d]).map(d=>SHORT[d]).join(', ')||'—'],['Adım','8–10 bin/gün'],['Uyku','7–9 saat']];
  $('planT').innerHTML=rows.map(([a,b])=>`<tr><td>${esc(a)}</td><td class="num">${esc(b)}</td></tr>`).join('');
  const rules=['2 hafta üst üste ortalama düşmezse: günde 150–200 kcal azalt ya da haftada 2–3 kez 20–30 dk tempolu kardiyo ekle.','Haftada '+nk(Math.max(1,c.lossHi))+' kg\'dan hızlı düşüyorsan ya da gücün belirgin azalıyorsa: günde 150–200 kcal artır.',nk(c.kcalLo)+' kcal\'nin altına inmeden önce adım ve kardiyoyu artır.','Hedefe ulaşınca 1–2 hafta koruma kalorisinde ara ver, sonra devam et ya da yavaşça kilo al.','Ayda bir bel çevreni ölç ve aynı ışıkta fotoğraf çek.'];
  $('planR').innerHTML=rules.map(t=>`<li>${esc(t)}</li>`).join('');
}
function renderAll(){renderLabels();renderWorkout();renderWeight();renderMeals()}

/* ---------- Plan ayarları ---------- */
let draftW={};
const wkOpts=()=>[['','Dinlenme']].concat(Object.keys(draftW).map(id=>[id,draftW[id].n||'Adsız antrenman']));
function wkRows(){
  $('cWk').innerHTML=Object.keys(draftW).map(id=>{const w=draftW[id];return `<div class="wk" data-w="${esc(id)}">
   <div class="wh"><input data-wf="n" value="${esc(w.n)}" placeholder="Antrenman adı" aria-label="Antrenman adı"><input data-wf="s" value="${esc(w.s||'')}" placeholder="Odak (örn. Güç)" aria-label="Odak"></div>
   <div class="ehead"><span>Hareket</span><span>Set</span><span>Tekrar</span><span></span></div>
   ${w.x.map((e,i)=>`<div class="erow" data-e="${i}"><input data-ef="0" value="${esc(e[0])}" placeholder="Hareket adı" aria-label="Hareket adı"><input data-ef="1" type="number" inputmode="numeric" min="1" max="10" value="${esc(e[1])}" placeholder="Set" aria-label="Set sayısı"><input data-ef="2" value="${esc(e[2])}" placeholder="Tekrar (8–10)" aria-label="Tekrar"><button class="x" type="button" data-erm="${i}" aria-label="Hareketi sil">×</button></div>`).join('')}
   <div class="acts"><button class="ghost" type="button" data-eadd>+ Hareket ekle</button><button class="ghost" type="button" data-wrm style="color:var(--bad)">Antrenmanı sil</button></div>
  </div>`}).join('')||'<p class="mute" style="margin:0">Henüz antrenman yok.</p>';
}
function dayRows(c){
  const cur={};for(const el of $('cDays').querySelectorAll('select'))cur[el.dataset.day]=el.value;
  const tim={};for(const el of $('cDays').querySelectorAll('input'))tim[el.dataset.time]=el.value;
  $('cDays').innerHTML=[1,2,3,4,5,6,0].map(d=>{const v=d in cur?cur[d]:(c.days[d]||''),t=d in tim?tim[d]:(c.times[d]||'');return `<div class="drow"><b>${SHORT[d]}</b><select data-day="${d}" aria-label="${FULL[d]} antrenmanı">${wkOpts().map(([id,l])=>`<option value="${esc(id)}"${(draftW[v]||!v?v:'')===id?' selected':''}>${esc(l)}</option>`).join('')}</select><input data-time="${d}" value="${esc(t)}" placeholder="Saat" aria-label="${FULL[d]} saati"></div>`}).join('');
}
$('cWk').addEventListener('input',e=>{
  const card=e.target.closest('.wk');if(!card)return;const w=draftW[card.dataset.w];
  if(e.target.dataset.wf){w[e.target.dataset.wf]=e.target.value;return}
  const r=e.target.closest('.erow');if(r)w.x[+r.dataset.e][+e.target.dataset.ef]=e.target.value;
});
$('cWk').addEventListener('change',e=>{if(e.target.dataset.wf==='n')dayRows(C())});
$('cWk').addEventListener('click',e=>{
  const card=e.target.closest('.wk');if(!card)return;const id=card.dataset.w,w=draftW[id];
  if(e.target.closest('[data-erm]')){w.x.splice(+e.target.closest('[data-erm]').dataset.erm,1);wkRows()}
  else if(e.target.closest('[data-eadd]')){w.x.push(['',3,'8–12']);wkRows();const rs=$('cWk').querySelectorAll(`.wk[data-w="${CSS.escape(id)}"] .erow input[data-ef="0"]`);if(rs.length)rs[rs.length-1].focus()}
  else if(e.target.closest('[data-wrm]')){delete draftW[id];wkRows();dayRows(C())}
});
$('cAddWk').addEventListener('click',()=>{const id='W'+Date.now().toString(36);draftW[id]={n:'',s:'',x:[['',3,'8–12']]};wkRows();dayRows(C());const ins=$('cWk').querySelectorAll('.wk input[data-wf="n"]');if(ins.length)ins[ins.length-1].focus()});
let draftMeals=[];
function mealRows(){
  $('cMeals').innerHTML=draftMeals.map((m,i)=>`<div class="mrow" data-i="${i}"><input data-f="0" value="${esc(m[0])}" placeholder="Öğün adı" aria-label="Öğün adı"><input data-f="1" value="${esc(m[1])}" placeholder="Ne yenir" aria-label="Ne yenir"><div class="r2"><input data-f="2" type="number" inputmode="numeric" value="${esc(m[2])}" placeholder="kcal" aria-label="Kalori"><input data-f="3" type="number" inputmode="numeric" value="${esc(m[3])}" placeholder="Protein g" aria-label="Protein"><button class="x" type="button" data-rm="${i}" aria-label="Öğünü sil">×</button></div></div>`).join('')||'<p class="mute" style="margin:0">Henüz öğün yok.</p>';
}
function fillCfg(){
  const c=C();
  const set=(id,v)=>{$(id).value=v};
  set('cGLo',c.goalLo);set('cGHi',c.goalHi);set('cKLo',c.kcalLo);set('cKHi',c.kcalHi);set('cPLo',c.protLo);set('cPHi',c.protHi);set('cLLo',c.lossLo);set('cLHi',c.lossHi);
  draftW=JSON.parse(JSON.stringify(WK()));wkRows();
  $('cDays').innerHTML='';dayRows(c);
  draftMeals=c.meals.map(m=>m.slice());mealRows();$('cErr').textContent='';
}
$('cMeals').addEventListener('input',e=>{const r=e.target.closest('.mrow');if(!r)return;const f=+e.target.dataset.f;draftMeals[+r.dataset.i][f]=f>=2?e.target.value:e.target.value});
$('cMeals').addEventListener('click',e=>{const b=e.target.closest('[data-rm]');if(!b)return;draftMeals.splice(+b.dataset.rm,1);mealRows()});
$('cAddMeal').addEventListener('click',()=>{draftMeals.push(['','','','']);mealRows();const ins=$('cMeals').querySelectorAll('.mrow input[data-f="0"]');if(ins.length)ins[ins.length-1].focus()});
$('cfgForm').addEventListener('submit',e=>{
  e.preventDefault();
  const num=id=>parseFloat(String($(id).value).replace(',','.'));
  const v={goalLo:num('cGLo'),goalHi:num('cGHi'),kcalLo:num('cKLo'),kcalHi:num('cKHi'),protLo:num('cPLo'),protHi:num('cPHi'),lossLo:num('cLLo'),lossHi:num('cLHi')};
  for(const [a,b,l] of [['goalLo','goalHi','Hedef kilo'],['kcalLo','kcalHi','Kalori'],['protLo','protHi','Protein'],['lossLo','lossHi','Haftalık kayıp']]){
    if(isNaN(v[a])||isNaN(v[b])||v[a]<0||v[b]<0){$('cErr').textContent=l+' için iki sayı yaz.';return}
    if(v[a]>v[b]){$('cErr').textContent=l+': "en az", "en çok"tan büyük olamaz.';return}
  }
  if(v.goalLo<30||v.goalHi>250){$('cErr').textContent='Hedef kilo 30–250 kg arasında olmalı.';return}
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
  const meals=draftMeals.filter(m=>String(m[0]).trim()).map(m=>[String(m[0]).trim().slice(0,40),String(m[1]).trim().slice(0,120),Math.max(0,Math.round(+m[2]||0)),Math.max(0,Math.round(+m[3]||0))]);
  S.cfg=Object.assign(v,{days,times,meals,workouts,saved:true});
  save();location.hash='bugun';
});
$('todayLbl').textContent=new Date().toLocaleDateString('tr-TR',{weekday:'long',day:'numeric',month:'long'});
renderAll();
