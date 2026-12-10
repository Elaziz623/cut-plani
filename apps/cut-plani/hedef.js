'use strict';
/* Y Fit › Hedeflerimi hesapla (#v-hedef): birkaç soruyla kalori, protein, hedef kilo ve haftalık değişim önerir.
   İnternetsiz, kurallarla çalışır (Mifflin-St Jeor + aktivite katsayısı). Yapay zeka kullanmaz.
   Çıktı cfg alanlarına yazılır: mode, goalLo/goalHi, kcalLo/kcalHi, protLo/protHi, fatLo/fatHi, carbLo/carbHi, lossLo/lossHi (yağ verme), gainLo/gainHi (kas kazanma).
   Yaş/boy/cinsiyet buluta yazılmaz; sadece bu cihazda (localStorage) bir sonraki sefer için hatırlanır. */

const HQ=[
 {k:'sex',q:'Seni biraz tanıyalım',form:true},
 {k:'act',q:'Gün içinde ne kadar hareketlisin?',o:[[1.2,'Çoğunlukla oturarak','Masa başı iş, az yürüyüş, spor yok'],[1.375,'Biraz hareketli','Haftada 1–3 gün spor ya da bol yürüyüş'],[1.55,'Hareketli','Haftada 3–5 gün spor'],[1.725,'Çok hareketli','Haftada 6–7 gün spor ya da ayakta ağır iş']]},
 {k:'goal',q:'Hedefin ne?',o:[['cut','Yağ vermek','Kilo verirken kasını korumak'],['koru','Kilomu korumak','Aynı kiloda kalıp formumu geliştirmek'],['bulk','Kas kazanmak','Yavaşça kilo alarak kas yapmak']]},
 {k:'hiz',q:'Ne kadar hızlı?',o:a=>a.goal==='bulk'
   ?[[0,'Yavaş (önerilen)','Haftada 0,1–0,25 kg (ayda 0,5–1 kg); daha az yağ birikir'],[1,'Orta','Haftada 0,25–0,35 kg; deneyimli değilsen fazlası yağ olur']]
   :[[0,'Yavaş','Haftada kilonun %0,25–0,5\'i; kası korumak kolay'],[1,'Orta (önerilen)','Haftada kilonun %0,5–0,75\'i'],[2,'Hızlı','Haftada kilonun %0,75–1\'i; zor, kısa süre için']]}
];
const HSEX=[['e','Erkek'],['k','Kadın']];

const r50=x=>Math.round(x/50)*50,r5=x=>Math.round(x/5)*5,r1=x=>Math.round(x*10)/10,rk=x=>Math.round(x*2)/2;
/* a: {sex:'e'|'k', age, cm, kg, act, goal:'cut'|'koru'|'bulk', hiz:0|1|2}
   Döner: {bmr, tdee, v:{goalLo,goalHi,kcalLo,kcalHi,protLo,protHi,fatLo,fatHi,carbLo,carbHi,lossLo,lossHi,gainLo,gainHi}, weeks, warn:[]} */
function hedefCalc(a){
  const m=a.cm/100,bmi=a.kg/(m*m),warn=[];
  const bmr=10*a.kg+6.25*a.cm-5*a.age+(a.sex==='k'?-161:5),tdee=bmr*a.act;
  /* Çok kilolularda protein, boya göre makul bir kiloya (VKİ 25) göre hesaplanır */
  const ref=bmi>27?25*m*m:a.kg;
  const minK=Math.max(a.sex==='k'?1200:1500,tdee*0.75);   // en düşük güvenli kalori: mutlak alt sınır ve harcamanın %75'i
  let mid,lossLo=0,lossHi=0,gLo,gHi,pLo=1.6,pHi=2,gain=null,weeks=null;
  if(a.goal==='cut'){
    if(bmi<18.5)warn.push('Kilon boyuna göre zaten düşük görünüyor. Kilo vermek yerine kilonu koruman ya da bir uzmana danışman daha doğru olur.');
    const pc=[[0.25,0.5],[0.5,0.75],[0.75,1]][a.hiz||0];
    lossLo=Math.max(0.1,r1(a.kg*pc[0]/100));lossHi=Math.max(lossLo,Math.floor(a.kg*pc[1]/10+1e-9)/10);   // üst sınır aşağı yuvarlanır: haftada kilonun %1'ini geçmesin
    mid=tdee-(lossLo+lossHi)/2*1100;                      // 1 kg yağ ≈ 7700 kcal → haftada 1 kg için günde ≈ 1100 kcal açık
    if(mid<minK){
      mid=minK;const lm=Math.max(0,(tdee-minK)/1100);
      lossLo=Math.max(0.1,r1(lm-0.1));lossHi=Math.max(lossLo,r1(lm+0.1));
      warn.push('Bu hız için gereken kalori çok düşük kalıyordu. Kaloriyi güvenli alt sınıra çektik; kilo kaybın daha yavaş olur. Daha hızlı ilerlemek için hareketi artır.');
    }
    if(a.hiz===2)warn.push('Hızlı kilo kaybı kas kaybını ve yorgunluğu artırır. Birkaç haftadan uzun sürdürme.');
    const t=Math.max(a.kg*0.92,21.5*m*m,18.5*m*m);
    gHi=rk(Math.min(t,a.kg-1)+0.5);gLo=Math.min(gHi,Math.max(rk(18.5*m*m),gHi-2));
    if(bmi>=18.5&&gHi<18.5*m*m)warn.push('Bu hedef kilo boyuna göre düşük kalıyor. Kilo vermek yerine kilonu koruyup kas kazanmayı düşün.');
    pLo=1.8;pHi=2.2;
    weeks=Math.max(1,Math.ceil((a.kg-gHi)/((lossLo+lossHi)/2)));
  }else if(a.goal==='bulk'){
    if(bmi>27)warn.push('Yağ oranın yüksekse önce biraz yağ verip sonra kas kazanmaya geçmek genelde daha iyi sonuç verir.');
    const s=[250,400][a.hiz||0];mid=tdee+s;
    gain=[[0.1,0.25],[0.25,0.35]][a.hiz||0];   // kg/hafta
    gLo=rk(a.kg+1);gHi=rk(a.kg+3);pHi=2.2;
  }else{
    mid=tdee;gLo=rk(a.kg-1);gHi=rk(a.kg+1);
  }
  let kcalLo=r50(mid-100),kcalHi=r50(mid+100);
  if(kcalLo<minK&&a.goal==='cut'){kcalLo=Math.ceil(minK/50)*50;kcalHi=Math.max(kcalHi,kcalLo+100)}
  const protLo=r5(ref*pLo),protHi=Math.max(protLo,r5(ref*pHi));
  const k=(kcalLo+kcalHi)/2,p=(protLo+protHi)/2;
  /* Yağ: kalorinin %25–30'u (en az 0,6 g/kg). Karbonhidrat: kalan kalori. */
  const fatLo=r5(Math.max(0.6*ref,kcalLo*0.25/9)),fatHi=Math.max(fatLo,r5(kcalHi*0.3/9)),fm=(fatLo+fatHi)/2;
  const carbLo=Math.max(0,r5((kcalLo-p*4-fm*9)/4)),carbHi=Math.max(carbLo,r5((kcalHi-p*4-fm*9)/4));
  if(a.age<18)warn.push('18 yaşından küçükler için bu hesap uygun değil.');
  return {bmr:Math.round(bmr),tdee:Math.round(tdee),bmi,v:{goalLo:gLo,goalHi:gHi,kcalLo,kcalHi,protLo,protHi,fatLo,fatHi,carbLo,carbHi,lossLo,lossHi,gainLo:gain?gain[0]:0,gainHi:gain?gain[1]:0},weeks,warn};
}

/* ---------- Ekran ---------- */
let hStep=0,hAns={},hRes=null;
const hKey=()=>'y-hedef-'+(typeof user!=='undefined'&&user?user.uid:'');
function hLastKg(){const w=S.w.slice().sort((a,b)=>a.d<b.d?-1:1);return w.length?w[w.length-1].kg:null}
function openHedef(){
  let saved={};try{saved=JSON.parse(localStorage.getItem(hKey())||'{}')||{}}catch(x){}
  hAns={sex:saved.sex||'',age:saved.age||'',cm:saved.cm||'',kg:hLastKg()||saved.kg||'',act:saved.act,goal:saved.goal,hiz:saved.hiz};
  hStep=1;hRes=null;hedefRender();
}
const hOpts=q=>typeof q.o==='function'?q.o(hAns):q.o;
const hSteps=()=>hAns.goal==='koru'?HQ.length-1:HQ.length;
function hedefRender(){
  const el=$('hBody');
  if(hStep>hSteps()){hedefResult();return}
  const q=HQ[hStep-1],n=hSteps();
  const head=`<div class="mute fsm">Soru ${hStep} / ${n}</div><div class="bar" style="margin:6px 0 14px"><i style="width:${hStep/n*100}%"></i></div><h3 style="font-size:22px;margin:0 0 10px">${esc(q.q)}</h3>`;
  if(q.form){
    el.innerHTML=`<div class="pq">${head}
      <div class="hsex" role="group" aria-label="Cinsiyet">${HSEX.map(([v,l])=>`<button type="button" class="card popt${hAns.sex===v?' on':''}" data-hsex="${v}" aria-pressed="${hAns.sex===v}"><b>${l}</b></button>`).join('')}</div>
      <div class="hnum"><label class="fld">Yaş<input id="hAge" type="number" inputmode="numeric" min="18" max="90" value="${esc(hAns.age)}"></label>
      <label class="fld">Boy (cm)<input id="hCm" type="number" inputmode="numeric" min="130" max="230" value="${esc(hAns.cm)}"></label>
      <label class="fld">Kilo (kg)<input id="hKg" type="text" inputmode="decimal" value="${esc(hAns.kg===''?'':String(hAns.kg).replace('.',','))}"></label></div>
      <p class="mute fsm" style="margin:0">Bu bilgiler sadece hesap için; buluta kaydedilmez.</p>
      <p id="hErr" class="ferr" role="alert"></p>
      <div class="sbar"><a class="ghost" href="#ayarlar" style="display:inline-flex;align-items:center;text-decoration:none">Vazgeç</a><button class="btn" type="button" data-hnext style="flex:1">Devam</button></div></div>`;
    return;
  }
  const cur=hAns[q.k];
  el.innerHTML=`<div class="pq">${head}<div class="plist">${hOpts(q).map(([v,l,d])=>{const on=cur===v;return `<button type="button" class="card popt${on?' on':''}" data-hv="${esc(v)}" aria-pressed="${on}"><b>${esc(l)}</b>${d?`<span class="mute">${esc(d)}</span>`:''}</button>`}).join('')}</div>
    <div class="sbar"><button class="ghost" type="button" data-hback>Geri</button></div></div>`;
}
/* Sonuç ekranındaki satırlar: [kimlik, alan, etiket]. Haftalık değişim satırı hedefe göre değişir. */
const HF=g=>[['G','goal','Hedef kilo (kg)'],['K','kcal','Kalori (kcal/gün)'],['P','prot','Protein (g/gün)'],['F','fat','Yağ (g/gün)'],['C','carb','Karbonhidrat (g/gün)']]
  .concat(g==='cut'?[['L','loss','Haftalık kayıp (kg)']]:g==='bulk'?[['L','gain','Haftalık artış (kg)']]:[]);
function hedefResult(){
  const R=hRes=hedefCalc(hAns),v=R.v,f=x=>String(x).replace('.',',');
  const rows=HF(hAns.goal).map(([id,k,l])=>`<div class="pair"><span>${l}</span><input id="h${id}Lo" type="text" inputmode="decimal" value="${f(v[k+'Lo'])}" aria-label="${l} en az"><input id="h${id}Hi" type="text" inputmode="decimal" value="${f(v[k+'Hi'])}" aria-label="${l} en çok"></div>`).join('');
  const what=hAns.goal==='cut'?`Haftada ${f(v.lossLo)}–${f(v.lossHi)} kg vererek hedefe yaklaşık ${R.weeks} haftada ulaşırsın.`
    :hAns.goal==='bulk'?`Haftada ${f(v.gainLo)}–${f(v.gainHi)} kg almayı hedefle. Daha hızlı alıyorsan kaloriyi biraz azalt.`
    :'Kilon 2 hafta boyunca aynı kalmıyorsa kaloriyi 100–150 kcal ayarla.';
  $('hBody').innerHTML=`<h3 style="font-size:22px;margin:0 0 4px">Önerilen hedeflerin</h3>
    <p class="mute" style="margin:0 0 10px">Dinlenirken yaktığın: ~${nk(R.bmr)} kcal · Günlük harcaman: ~${nk(R.tdee)} kcal</p>
    <div class="card"><div class="pair"><span></span><span>En az</span><span>En çok</span></div>${rows}
      <p class="mute fsm" style="margin:6px 0 0">${esc(what)}</p>
</div>
    ${R.warn.map(t=>`<p class="hwarn" role="note">${esc(t)}</p>`).join('')}
    <p class="mute fsm" style="margin:10px 0 0">Bu hesap bilinen formüllere (Mifflin-St Jeor) dayanan bir tahmindir, tıbbi tavsiye değildir. 2–3 hafta kilonu izleyip gerekirse ayarla. Sağlık sorunun, hamileliğin ya da yeme bozukluğu geçmişin varsa önce doktoruna danış.</p>
    <p id="hErr" class="ferr" role="alert"></p>
    <div class="sbar"><button class="ghost" type="button" data-hback>Geri</button><button class="btn" type="button" id="hUse" style="flex:1">Bu hedefleri kullan</button></div>`;
}
/* Kutulardaki değerleri okur; ayarlar formuyla aynı kurallar (cfgCheck). Hata metni ya da değer nesnesi döner. */
function hedefRead(){
  const num=id=>{const el=$(id);return el&&String(el.value).trim()!==''?parseFloat(String(el.value).replace(',','.')):NaN};
  const F=HF(hAns.goal),v={};for(const [id,k] of F){v[k+'Lo']=num('h'+id+'Lo');v[k+'Hi']=num('h'+id+'Hi')}
  const err=cfgCheck(v,F.map(([,k,l])=>[k+'Lo',k+'Hi',l.replace(/ \(.*/,'')]),['fatLo','carbLo']);if(err)return err;
  if(v.kcalLo<800||v.kcalHi>6000)return 'Kalori 800–6000 kcal arasında olmalı.';
  if(hAns.goal!=='cut'){v.lossLo=0;v.lossHi=0}
  v.mode=hAns.goal;
  return v;
}
function hedefApply(){
  const v=hedefRead();if(typeof v==='string'){$('hErr').textContent=v;return}
  const old=S.cfg?JSON.parse(JSON.stringify(S.cfg)):null,nc=Object.assign({},old||{});
  for(const k of ['fatLo','fatHi','carbLo','carbHi','gainLo','gainHi'])delete nc[k];
  S.cfg=Object.assign(nc,v);save();
  window.addEventListener('hashchange',()=>undoBar('Yeni hedeflerin kaydedildi.',()=>{if(old)S.cfg=old;else delete S.cfg;save()}),{once:true});
  location.hash='ayarlar';
}
$('hBody').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.hsex){hAns.sex=t.dataset.hsex;for(const b of $('hBody').querySelectorAll('[data-hsex]')){const on=b===t;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}return}
  if(t.hasAttribute('data-hback')){if(hStep<=1){location.hash='ayarlar';return}hStep=hStep>hSteps()?hSteps():hStep-1;hedefRender();return}
  if(t.hasAttribute('data-hnext')){
    const age=parseInt($('hAge').value,10),cm=parseFloat(String($('hCm').value).replace(',','.')),kg=parseFloat(String($('hKg').value).replace(',','.'));
    const err=!hAns.sex?'Cinsiyetini seç (formül için gerekli).':!(age>=18&&age<=90)?'Bu hesap 18–90 yaş için. Yaşını yaz.':!(cm>=130&&cm<=230)?'Boyunu cm olarak yaz (130–230).':!(kg>=35&&kg<=250)?'Kilonu yaz (35–250 kg).':'';
    if(err){$('hErr').textContent=err;return}
    Object.assign(hAns,{age,cm,kg});hStep++;hedefRender();window.scrollTo(0,0);return;
  }
  if(t.dataset.hv!=null){
    const q=HQ[hStep-1],o=hOpts(q).find(o=>String(o[0])===t.dataset.hv);hAns[q.k]=o[0];
    if(q.k==='goal'&&hAns.goal!=='koru'&&!hOpts(HQ[3]).some(o=>o[0]===hAns.hiz))hAns.hiz=hAns.goal==='bulk'?0:1;
    hStep++;
    if(hStep>hSteps())try{localStorage.setItem(hKey(),JSON.stringify({sex:hAns.sex,age:hAns.age,cm:hAns.cm,kg:hAns.kg,act:hAns.act,goal:hAns.goal,hiz:hAns.hiz}))}catch(x){}
    hedefRender();window.scrollTo(0,0);return;
  }
  if(t.id==='hUse')hedefApply();
});
