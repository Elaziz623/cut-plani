'use strict';
/* Y Fit › Beslenme: yemek günlüğü, kendi yemeklerim, barkod (Open Food Facts), yapay zeka tahmini.
   Veri (S içinde): log{tarih:[{id,n,q,kcal,p,c,f,src,t}]} — değerler kaydın toplamıdır (porsiyon çarpılmış);
   foods[{id,n,d,kcal,p,c,f}] — 1 porsiyon değerleri. Eski meals{tarih:[bool]} işaretleri okunurken günlüğe çevrilir. */

const SRC={fav:'Yemeklerim',man:'Elle',bar:'Barkod',ai:'Yapay zeka',menu:'Menü',plan:'Haftalık plan'};
const pnum=v=>{const x=parseFloat(String(v==null?'':v).replace(',','.'));return isNaN(x)?NaN:x};
const r0=v=>Math.round(Number(v)||0);
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
let fDate=null,fPanel='',fEdit=null;

function foodsList(){
  if(Array.isArray(S.foods))return S.foods;
  return C().meals.map((m,i)=>({id:'m'+i,n:m[0],d:m[1]||'',kcal:+m[2]||0,p:+m[3]||0,c:null,f:null}));
}
function setFoods(list){S.foods=list}
function dayLog(d){
  if(S.log&&Array.isArray(S.log[d]))return S.log[d];
  const on=(S.meals||{})[d];
  if(Array.isArray(on)&&on.some(Boolean)){
    const ms=C().meals;
    return on.map((x,i)=>x&&ms[i]?{id:'old'+i,n:ms[i][0],q:1,kcal:+ms[i][2]||0,p:+ms[i][3]||0,c:null,f:null,src:'menu',t:0}:null).filter(Boolean);
  }
  return [];
}
function setDay(d,arr){
  S.log=S.log||{};S.log[d]=arr;
  if(S.meals&&S.meals[d])delete S.meals[d];
  if(!Array.isArray(S.foods))S.foods=foodsList();
  save();
}
function addEntries(list,src){
  const d=fDate||today(),arr=dayLog(d).slice(),t=Date.now();
  for(const e of list)arr.push({id:newId(),n:String(e.n).slice(0,60),q:e.q||1,kcal:r0(e.kcal),p:r0(e.p),c:e.c==null||isNaN(e.c)?null:r0(e.c),f:e.f==null||isNaN(e.f)?null:r0(e.f),src,t});
  setDay(d,arr);
}
/* b: barkod (isteğe bağlı), a: 1 porsiyonun g/ml miktarı (isteğe bağlı). Aynı barkodlu eski kayıt yenisiyle değişir. */
function saveFood(f){
  const b=f.b?String(f.b).replace(/\D/g,'').slice(0,14):'';
  const list=foodsList().filter(x=>!b||x.b!==b);
  const o={id:newId(),n:String(f.n).slice(0,60),d:String(f.d||'').slice(0,120),kcal:r0(f.kcal),p:r0(f.p),c:f.c==null||isNaN(f.c)?null:r0(f.c),f:f.f==null||isNaN(f.f)?null:r0(f.f)};
  if(b)o.b=b;
  if(f.a>0)o.a=Math.round(f.a*10)/10;
  list.push(o);
  setFoods(list);
}
function foodByCode(code){return foodsList().find(x=>x.b&&x.b===code)||null}

/* ---------- Özet, liste, hafta ---------- */
function sums(arr){return arr.reduce((a,e)=>({kcal:a.kcal+(e.kcal||0),p:a.p+(e.p||0),c:a.c+(e.c||0),f:a.f+(e.f||0),cf:a.cf||e.c!=null||e.f!=null}),{kcal:0,p:0,c:0,f:0,cf:false})}
function dayLabel(d){
  const t=today(),y=new Date();y.setDate(y.getDate()-1);
  return d===t?'Bugün':d===fmt(y)?'Dün':pretty(d);
}
function renderFood(){
  if(!fDate)fDate=today();
  const c=C(),arr=dayLog(fDate),s=sums(arr);
  $('fDay').textContent=dayLabel(fDate);
  $('fNext').disabled=fDate>=today();
  $('fK').textContent=nk(s.kcal)+' / '+nk(c.kcalHi)+' kcal';
  $('fKb').style.width=Math.min(100,s.kcal/Math.max(1,c.kcalHi)*100)+'%';
  $('fKb').classList.toggle('over',s.kcal>c.kcalHi);
  $('fKr').textContent=s.kcal>c.kcalHi?'Hedefin '+nk(s.kcal-c.kcalHi)+' kcal üstündesin.':'Kalan: '+nk(c.kcalHi-s.kcal)+' kcal (hedef '+nk(c.kcalLo)+'–'+nk(c.kcalHi)+')';
  $('fP').textContent=nk(s.p)+' / '+nk(c.protLo)+' g';
  $('fPb').style.width=Math.min(100,s.p/Math.max(1,c.protLo)*100)+'%';
  $('fPr').textContent=s.p>=c.protLo?'Protein hedefine ulaştın.':'Kalan: '+nk(c.protLo-s.p)+' g protein (hedef '+nk(c.protLo)+'–'+nk(c.protHi)+')';
  /* Yağ/karbonhidrat: hedef varsa kalori/protein gibi çubuk (aralık hedefi: altı "kalan", içi "aralıkta", üstü kırmızı).
     Hedef yoksa sadece toplam ve hedef ekleme bağlantısı. */
  const mac=[['carb','c','Karbonhidrat'],['fat','f','Yağ']].filter(([k])=>hasRange(c,k));
  $('fMac').innerHTML=mac.map(([k,x,l])=>{const v=s[x],lo=c[k+'Lo'],hi=c[k+'Hi'];
    const t=v>hi?'Hedefin '+nk(v-hi)+' g üstündesin.':v>=lo?'Hedef aralığındasın.':'Kalan: '+nk(lo-v)+' g (hedef '+nk(lo)+'–'+nk(hi)+')';
    return `<div class="frow" style="margin-top:12px"><span>${l}</span><b class="num" data-mac="${k}">${nk(v)} / ${nk(lo)}–${nk(hi)} g</b></div><div class="bar"><i class="${v>hi?'over':''}" style="width:${Math.min(100,v/Math.max(1,hi)*100)}%"></i></div><div class="fsub" data-macr="${k}">${esc(t)}</div>`}).join('');
  const miss=arr.filter(e=>e.c==null&&e.f==null).length;
  $('fCF').textContent=mac.length?(mac.length<2&&s.cf?(mac[0][0]==='carb'?'Yağ '+nk(s.f)+' g':'Karbonhidrat '+nk(s.c)+' g'):'')+(miss&&arr.length?(mac.length<2&&s.cf?' · ':'')+miss+' kayıtta yağ/karbonhidrat bilgisi yok.':'')
    :s.cf?'Karbonhidrat '+nk(s.c)+' g · Yağ '+nk(s.f)+' g':'';
  $('fMacGo').hidden=mac.length>0;
  $('fListH').textContent=fDate===today()?'Bugün yediklerin':dayLabel(fDate)+' yediklerin';
  $('fList').innerHTML=arr.length?arr.map(e=>`<li><div class="fl" data-fedit="${esc(e.id)}" role="button" tabindex="0" aria-label="${esc(e.n)}: porsiyonu değiştir"><b>${esc(e.n)}</b>${e.q&&e.q!==1?` <span class="mute">×${esc(nk(e.q))}</span>`:''}<div class="mute fsm">${nk(e.kcal)} kcal · ${nk(e.p)} g protein${e.c!=null?' · '+nk(e.c)+' g karb.':''}${e.f!=null?' · '+nk(e.f)+' g yağ':''} · ${esc(SRC[e.src]||'')}</div></div><button class="x" type="button" data-fdel="${esc(e.id)}" aria-label="${esc(e.n)} kaydını sil">×</button>${fEdit===e.id?`<div class="fedit">${qSelect('fQ',e.q||1)}<button class="btn" type="button" data-fq="${esc(e.id)}">Kaydet</button></div>`:''}</li>`).join('')
    :'<li class="mute fempty">Henüz bir şey eklemedin. Yukarıdaki butonlarla ekleyebilirsin.</li>';
  $('fHint').hidden=!arr.length;
  $('fOner').hidden=fDate!==today();
  if(fPanel==='oner'){if(fDate===today())onerRows();else openPanel('')}
  renderWeek();
}
function renderWeek(){
  const c=C(),days=[];
  for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const k=fmt(d);days.push([k,sums(dayLog(k))])}
  const max=Math.max(c.kcalHi*1.2,...days.map(([,s])=>s.kcal));
  $('fWeek').innerHTML=days.map(([k,s])=>{const [y,m,dd]=k.split('-').map(Number);const wd=SHORT[new Date(y,m-1,dd).getDay()];
    return `<div class="fwc"><span class="fwv num">${s.kcal?nk(s.kcal):''}</span><div class="fwb"><i class="${s.kcal>c.kcalHi?'over':''}" style="height:${s.kcal/max*100}%"></i><em style="bottom:${c.kcalHi/max*100}%"></em></div><span class="fwd">${wd}</span></div>`}).join('');
  const had=days.filter(([,s])=>s.kcal>0);
  $('fWeekT').textContent=had.length?'Kayıt olan '+had.length+' günün ortalaması: '+nk(Math.round(had.reduce((a,[,s])=>a+s.kcal,0)/had.length))+' kcal · '+nk(Math.round(had.reduce((a,[,s])=>a+s.p,0)/had.length))+' g protein. Çizgi: '+nk(c.kcalHi)+' kcal hedef.':'Henüz kayıt yok.';
}
$('fPrev').addEventListener('click',()=>{fEdit=null;const [y,m,d]=(fDate||today()).split('-').map(Number);fDate=fmt(new Date(y,m-1,d-1));renderFood()});
$('fNext').addEventListener('click',()=>{fEdit=null;const [y,m,d]=(fDate||today()).split('-').map(Number);const n=fmt(new Date(y,m-1,d+1));if(n<=today()){fDate=n;renderFood()}});
/* Kayda dokununca porsiyonu değiştirilebilir; değerler yeni porsiyona göre ölçeklenir */
function fScale(id,q){
  const arr=dayLog(fDate).slice(),i=arr.findIndex(x=>x.id===id);if(i<0||!(q>0))return;
  const e=arr[i],k=q/(e.q||1),sc=v=>v==null?null:r0(v*k);
  arr[i]=Object.assign({},e,{q,kcal:sc(e.kcal),p:sc(e.p),c:sc(e.c),f:sc(e.f)});
  fEdit=null;setDay(fDate,arr);
}
$('fList').addEventListener('keydown',e=>{const t=e.target.closest('[data-fedit]');if(t&&(e.key==='Enter'||e.key===' ')){e.preventDefault();t.click()}});
$('fList').addEventListener('click',e=>{
  const q=e.target.closest('[data-fq]');if(q){fScale(q.dataset.fq,+$('fQ').value);return}
  const ed=e.target.closest('[data-fedit]');if(ed){fEdit=fEdit===ed.dataset.fedit?null:ed.dataset.fedit;renderFood();return}
  const b=e.target.closest('[data-fdel]');if(!b)return;
  const d=fDate,arr=dayLog(d),i=arr.findIndex(x=>x.id===b.dataset.fdel);if(i<0)return;
  const gone=arr[i];setDay(d,arr.filter(x=>x!==gone));
  undoBar(gone.n+' silindi.',()=>{const a=dayLog(d).slice();a.splice(Math.min(i,a.length),0,gone);setDay(d,a)});
});

/* ---------- Paneller ---------- */
const QOPTS=[0.5,1,1.5,2,3];
const qSelect=(id,v=1)=>`<select id="${id}" class="fsel" aria-label="Porsiyon">${(QOPTS.includes(v)?QOPTS:QOPTS.concat(v).sort((a,b)=>a-b)).map(q=>`<option value="${q}"${q===v?' selected':''}>${nk(q)} porsiyon</option>`).join('')}</select>`;
function panelHead(t){return `<div class="fph"><h3>${t}</h3><button class="x" type="button" data-close aria-label="Kapat">×</button></div>`}
function openPanel(kind,opt={}){
  stopCam();fPanel=kind;const P=$('fPanel');
  for(const b of document.querySelectorAll('.fadd button'))b.classList.toggle('on',b.dataset.add===kind);
  $('fOner').classList.toggle('on',kind==='oner');$('fOner').setAttribute('aria-expanded',String(kind==='oner'));
  if(kind!=='oner')onerMsg='';
  if(!kind){P.innerHTML='';return}
  if(kind==='oner'){
    P.innerHTML=`<div class="card fpan">${panelHead('Bugün ne yesem?')}<div id="onerB" aria-live="polite"></div></div>`;
    onerRows();
  }else if(kind==='fav'){
    P.innerHTML=`<div class="card fpan">${panelHead('Yemeklerim')}<input class="fin" id="favQ" type="search" placeholder="Ara" aria-label="Yemeklerimde ara"><ul class="favl" id="favL"></ul><button class="ghost" type="button" id="favNew" style="margin-top:8px">+ Yeni yemek kaydet</button></div>`;
    favRows();
  }else if(kind==='man'){
    P.innerHTML=`<div class="card fpan">${panelHead(opt.saveOnly?'Yeni yemek kaydet':'Elle gir')}
     <form id="manF" novalidate>
      <label class="fld">Ne yedin?<input id="mN" autocomplete="off" value="${esc(opt.n||'')}" placeholder="Örn. Tavuk döner"></label>
      <div class="f2"><label class="fld">Kalori (kcal)<input id="mK" inputmode="decimal" autocomplete="off"></label><label class="fld">Protein (g)<input id="mP" inputmode="decimal" autocomplete="off"></label></div>
      <div class="f2"><label class="fld">Karbonhidrat (g) <span class="mute">isteğe bağlı</span><input id="mC" inputmode="decimal" autocomplete="off"></label><label class="fld">Yağ (g) <span class="mute">isteğe bağlı</span><input id="mF" inputmode="decimal" autocomplete="off"></label></div>
      <p class="mute fsm" style="margin:0 0 8px">Değerleri 1 porsiyon için yaz.</p>
      ${opt.saveOnly?'':`<div class="f2" style="align-items:center">${qSelect('mQ')}<label class="ck2"><input type="checkbox" id="mS"${opt.b?' checked':''}> ${opt.b?'Yemeklerime kaydet (barkod tanınsın)':'Yemeklerime de kaydet'}</label></div>`}
      <p id="mErr" class="ferr" role="alert"></p>
      <button class="btn" type="submit">${opt.saveOnly?'Listeme kaydet':'Ekle'}</button>
     </form></div>`;
    $('manF').dataset.saveOnly=opt.saveOnly?'1':'';$('manF').dataset.b=opt.b||'';
    $('mN').focus();
  }else if(kind==='bar'){
    const can='BarcodeDetector' in window&&navigator.mediaDevices&&navigator.mediaDevices.getUserMedia;
    P.innerHTML=`<div class="card fpan">${panelHead('Barkod')}
      ${can?'<button class="btn" type="button" id="barScan">Kamerayla tara</button><div id="barCam" class="fcam" hidden><video id="barV" playsinline muted></video><p class="mute fsm">Barkodu çerçeveye getir.</p><button class="ghost" type="button" id="barStop">Kamerayı kapat</button></div>':'<p class="mute fsm">Bu cihaz kamerayla barkod okumayı desteklemiyor. Paketin üzerindeki numarayı yazabilirsin.</p>'}
      <form id="barF" class="f2" style="margin-top:10px" novalidate><input class="fin" id="barCode" inputmode="numeric" autocomplete="off" placeholder="Barkod numarası" aria-label="Barkod numarası"><button class="ghost" type="submit">Ara</button></form>
      <div id="barRes" aria-live="polite"></div></div>`;
  }else if(kind==='ai'){
    P.innerHTML=`<div class="card fpan">${panelHead('Yapay zeka ile ekle')}
      <label class="fld">Ne yedin? Ne kadar?<textarea id="aiT" rows="3" maxlength="500" placeholder="Örn. 5'li ćevapi, yarım somun, çoban salata, 1 ayran"></textarea></label>
      <div class="f2 fphoto"><label class="ghost ffile">Fotoğraf çek<input type="file" id="aiC" accept="image/*" capture="environment"></label><label class="ghost ffile">Galeriden seç<input type="file" id="aiF" accept="image/*"></label></div><span id="aiFn" class="mute fsm"></span>
      <img id="aiImg" class="faimg" alt="Eklenen fotoğraf" hidden>
      <button class="btn" type="button" id="aiGo" style="margin-top:10px">Tahmin et</button>
      <p class="mute fsm" style="margin:8px 0 0">Yazdığın metin ve fotoğraf, tahmin için Google'ın Gemini servisine gönderilir. Sonuçlar tahmindir, kaydetmeden önce kontrol et.</p>
      <p id="aiMsg" class="ferr" role="status"></p><div id="aiRes"></div></div>`;
  }
  P.scrollIntoView({block:'nearest'});
}
$('fOner').addEventListener('click',()=>openPanel(fPanel==='oner'?'':'oner'));
document.querySelector('.fadd').addEventListener('click',e=>{const b=e.target.closest('[data-add]');if(!b)return;openPanel(fPanel===b.dataset.add?'':b.dataset.add)});
$('fPanel').addEventListener('click',e=>{if(e.target.closest('[data-close]'))openPanel('')});

/* Yemeklerim */
function favRows(){
  const q=($('favQ')&&$('favQ').value||'').toLocaleLowerCase('tr-TR').trim();
  const list=foodsList().filter(f=>!q||f.n.toLocaleLowerCase('tr-TR').includes(q));
  $('favL').innerHTML=list.length?list.map(f=>`<li data-fid="${esc(f.id)}"><div class="fl"><b>${esc(f.n)}</b><div class="mute fsm">${f.b?'Barkodlu · ':''}1 porsiyon · ${nk(f.kcal)} kcal · ${nk(f.p)} g protein${f.d?' · '+esc(f.d):''}</div></div><div class="favc">${qSelect('q-'+esc(f.id))}<button class="btn" type="button" data-fav-add>Ekle</button><button class="x" type="button" data-fav-del aria-label="${esc(f.n)} yemeğini listeden sil">×</button></div></li>`).join('')
    :`<li class="mute fempty">${q?'Bulunamadı.':'Listen boş. Sık yediklerini kaydet, tek dokunuşla ekle.'}</li>`;
}
$('fPanel').addEventListener('input',e=>{if(e.target.id==='favQ')favRows()});
$('fPanel').addEventListener('click',e=>{
  if(e.target.id==='favNew'){openPanel('man',{saveOnly:true});return}
  const li=e.target.closest('[data-fid]');if(!li)return;
  const f=foodsList().find(x=>x.id===li.dataset.fid);if(!f)return;
  if(e.target.closest('[data-fav-add]')){
    const q=+li.querySelector('select').value||1;
    addEntries([{n:f.n,q,kcal:f.kcal*q,p:f.p*q,c:f.c==null?null:f.c*q,f:f.f==null?null:f.f*q}],'fav');
    const b=e.target.closest('[data-fav-add]');b.textContent='Eklendi';setTimeout(()=>{if(b.isConnected)b.textContent='Ekle'},1200);
  }else if(e.target.closest('[data-fav-del]')){
    const b=e.target.closest('[data-fav-del]');
    if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Sil?';b.classList.add('sure');setTimeout(()=>{if(b.isConnected){b.dataset.sure='';b.textContent='×';b.classList.remove('sure')}},3000);return}
    setFoods(foodsList().filter(x=>x.id!==f.id));save();favRows();
  }
});

/* Elle gir */
$('fPanel').addEventListener('submit',e=>{
  if(e.target.id!=='manF')return;e.preventDefault();
  const n=$('mN').value.trim(),k=pnum($('mK').value),p=pnum($('mP').value),c=pnum($('mC').value),f=pnum($('mF').value);
  if(!n){$('mErr').textContent='Yemeğin adını yaz.';return}
  if(isNaN(k)||k<0||k>5000){$('mErr').textContent='Kaloriyi 0–5000 arasında bir sayı olarak yaz.';return}
  if(isNaN(p)||p<0||p>500){$('mErr').textContent='Proteini 0–500 g arasında bir sayı olarak yaz.';return}
  const base={n,kcal:k,p,c:isNaN(c)?null:c,f:isNaN(f)?null:f,b:e.target.dataset.b||''};
  if(e.target.dataset.saveOnly){saveFood(base);save();openPanel('fav');return}
  const q=+$('mQ').value||1;
  if($('mS').checked)saveFood(base);
  addEntries([{n,q,kcal:k*q,p:p*q,c:base.c==null?null:base.c*q,f:base.f==null?null:base.f*q}],'man');
  openPanel('');
});

/* ---------- Barkod (Open Food Facts) ---------- */
let camStream=null,camTimer=null,barProd=null;
function stopCam(){
  if(camTimer){clearTimeout(camTimer);camTimer=null}
  if(camStream){for(const t of camStream.getTracks())t.stop();camStream=null}
  const box=$('barCam');if(box)box.hidden=true;
}
async function offLookup(code){
  const r=await fetch('https://world.openfoodfacts.org/api/v2/product/'+encodeURIComponent(code)+'.json?fields=product_name,brands,nutriments,serving_size,serving_quantity');
  if(r.status===404)return null;
  if(!r.ok)throw new Error('off '+r.status);
  const j=await r.json();
  if(j.status!==1||!j.product)return null;
  const P=j.product,N=P.nutriments||{};
  const g=k=>{const v=Number(N[k]);return isNaN(v)?null:v};
  let kcal=g('energy-kcal_100g');if(kcal==null&&g('energy_100g')!=null)kcal=g('energy_100g')/4.184;
  if(kcal==null)return {name:String(P.product_name||'Ürün'),missing:true};
  return {name:[P.product_name,P.brands].filter(Boolean).join(' · ').slice(0,60)||'Ürün',kcal,p:g('proteins_100g')||0,c:g('carbohydrates_100g'),f:g('fat_100g'),serving:Number(P.serving_quantity)||null,servingText:String(P.serving_size||'')};
}
let barCodeCur='',barBusy=false;
const baseName=n=>String(n||'').replace(/\s*\(\d+(?:[.,]\d+)?\s*(?:g|ml)\)$/,'').trim();
async function barSearch(code){
  code=String(code).replace(/\D/g,'');
  const R=$('barRes');if(!R)return;
  if(code.length<8){R.innerHTML='<p class="ferr">Barkod en az 8 rakam olmalı.</p>';return}
  $('barCode').value=code;barCodeCur=code;barProd=null;
  /* Önce Yemeklerim: daha önce kaydedilen barkod internetsiz de tanınır */
  const mine=foodByCode(code);
  if(mine){
    if(mine.a>0){barShow({name:baseName(mine.n),kcal:mine.kcal/mine.a*100,p:mine.p/mine.a*100,c:mine.c==null?null:mine.c/mine.a*100,f:mine.f==null?null:mine.f/mine.a*100,serving:mine.a,unit:/\bml\)$/.test(mine.n)?'ml':'g',src:'mine'});return}
    R.innerHTML=`<div class="fres" data-fid="${esc(mine.id)}"><b>${esc(mine.n)}</b><div class="mute fsm">Yemeklerimde kayıtlı · 1 porsiyon · ${nk(mine.kcal)} kcal · ${nk(mine.p)} g protein</div>
      <div class="f2" style="align-items:center;margin-top:8px">${qSelect('barQ')}<button class="btn" type="button" id="barAddQ">Ekle</button></div></div>`;
    return;
  }
  R.innerHTML='<p class="mute">Aranıyor…</p>';
  try{
    const p=await offLookup(code);
    if(!$('barRes')||barCodeCur!==code)return;
    if(!p){barMissing('<p>Bu ürün veritabanında yok.</p>','');return}
    if(p.missing){barMissing(`<p><b>${esc(p.name)}</b> bulundu ama besin değerleri eksik.</p>`,p.name);return}
    barShow(Object.assign(p,{src:'off'}));
  }catch(x){if($('barRes'))barMissing('<p class="ferr">Ürün veritabanına ulaşılamadı. İnternet bağlantını kontrol et.</p>','')}
}
/* Ürün bulunamadı: etiket fotoğrafı (yapay zeka) ya da elle giriş; ikisi de barkodla kaydedilir */
function barMissing(head,name){
  barProd={name};
  $('barRes').innerHTML=`${head}<p class="mute fsm">Paketin arkasındaki besin tablosunun fotoğrafını çek, yapay zeka değerleri okusun. Ya da elle gir. Kaydedince bu barkod bir dahakine tanınır.</p>
    <div class="f2 fphoto"><label class="btn ffile">Etiketi fotoğrafla<input type="file" id="barLblC" accept="image/*" capture="environment"></label><label class="ghost ffile">Galeriden seç<input type="file" id="barLblF" accept="image/*"></label></div>
    <button class="ghost" type="button" id="barMan" style="margin-top:8px">Elle gir</button>
    <p id="barMsg" class="ferr" role="status"></p>
    <p class="mute fsm" style="margin:4px 0 0">Fotoğraf, okumak için Google'ın Gemini servisine gönderilir.</p>`;
}
function barShow(p){
  barProd=p;
  const amt=p.serving||100,u=p.unit==='ml'?'ml':'g',ai=p.src==='ai';
  const per=ai?`<label class="fld" style="margin-top:8px">Ürün adı<input id="barN" autocomplete="off" maxlength="50" value="${esc(p.name)}"></label>
      <p class="mute fsm" style="margin:0 0 4px">Etiketten okunan değerler (100 ${u} için). Kontrol et, gerekirse düzelt.</p>
      <div class="ai4"><label>kcal<input id="b1k" inputmode="decimal" value="${esc(nk(p.kcal))}"></label><label>Protein<input id="b1p" inputmode="decimal" value="${esc(nk(p.p))}"></label><label>Karb.<input id="b1c" inputmode="decimal" value="${esc(p.c==null?'':nk(p.c))}"></label><label>Yağ<input id="b1f" inputmode="decimal" value="${esc(p.f==null?'':nk(p.f))}"></label></div>
      ${p.note?`<p class="mute fsm">${esc(p.note)}</p>`:''}`
    :`<b>${esc(p.name)}</b><div class="mute fsm">${p.src==='mine'?'Yemeklerimde kayıtlı · ':''}100 ${u}: ${nk(r0(p.kcal))} kcal · ${nk(Math.round(p.p*10)/10)} g protein${p.servingText?' · Porsiyon: '+esc(p.servingText):''}</div>`;
  $('barRes').innerHTML=`<div class="fres">${per}
      <label class="fld" style="margin-top:8px">Ne kadar? (${u})<input id="barAmt" inputmode="decimal" autocomplete="off" value="${esc(nk(amt))}"></label>
      <p id="barCalc" class="fcalc num"></p>
      ${p.src==='mine'?'':`<label class="ck2"><input type="checkbox" id="barSave"${ai?' checked':''}> Bu miktarı yemeklerime kaydet (barkod tanınsın)</label>`}
      <p id="barErr" class="ferr" role="status"></p>
      ${p.src==='mine'?'<button class="btn" type="button" id="barAdd">Ekle</button>':'<div class="f2"><button class="ghost" type="button" id="barFav">Yemeklerime kaydet</button><button class="btn" type="button" id="barAdd">Ekle</button></div>'}</div>`;
  barCalc();
}
function barVals(){const a=pnum($('barAmt').value);if(!barProd||isNaN(barProd.kcal)||isNaN(barProd.p)||isNaN(a)||a<=0||a>5000)return null;const k=a/100;return {a,kcal:barProd.kcal*k,p:barProd.p*k,c:barProd.c==null||isNaN(barProd.c)?null:barProd.c*k,f:barProd.f==null||isNaN(barProd.f)?null:barProd.f*k}}
function barCalc(){const v=barVals();$('barCalc').textContent=v?nk(r0(v.kcal))+' kcal · '+nk(r0(v.p))+' g protein':'Miktarı yaz.'}
const B1={b1k:'kcal',b1p:'p',b1c:'c',b1f:'f'};
$('fPanel').addEventListener('input',e=>{
  if(e.target.id==='barAmt')barCalc();
  else if(B1[e.target.id]&&barProd){const v=e.target.value.trim(),k=B1[e.target.id];barProd[k]=v===''&&(k==='c'||k==='f')?null:pnum(v);barCalc()}
});
$('fPanel').addEventListener('submit',e=>{if(e.target.id!=='barF')return;e.preventDefault();stopCam();barSearch($('barCode').value)});
$('fPanel').addEventListener('change',async e=>{
  if((e.target.id!=='barLblF'&&e.target.id!=='barLblC')||barBusy)return;
  const file=e.target.files&&e.target.files[0];if(!file)return;
  const code=barCodeCur,msg=t=>{if($('barMsg'))$('barMsg').textContent=t};
  if(!navigator.onLine){msg('İnternet bağlantısı yok. Bağlanınca tekrar dene ya da elle gir.');return}
  barBusy=true;msg('Etiket okunuyor…');
  try{
    const b64=await fileToJpegB64(file,1600);
    const r=await aiLabel(b64);
    if(!$('barRes')||barCodeCur!==code)return;
    if(r.kcal==null){msg('Besin tablosu okunamadı. Tabloyu yakından, net ve düz çekip tekrar dene ya da elle gir.'+(r.not?' ('+r.not+')':''));return}
    barShow({name:r.ad||(barProd&&barProd.name)||'Ürün',kcal:r.kcal,p:r.p,c:r.c,f:r.f,serving:r.paket||null,unit:r.birim,src:'ai',note:r.not});
  }catch(x){msg(/Fotoğraf okunamadı/.test(String(x&&x.message))?'Fotoğraf okunamadı. Başka bir fotoğraf dene.':aiErrMsg(x))}
  finally{barBusy=false;e.target.value=''}
});
$('fPanel').addEventListener('click',async e=>{
  const id=e.target.id;
  if(id==='barMan'){openPanel('man',{n:barProd&&barProd.name||'',b:barCodeCur});return}
  if(id==='barAddQ'){
    const f=foodByCode(barCodeCur);if(!f)return;
    const q=+$('barQ').value||1;
    addEntries([{n:f.n,q,kcal:f.kcal*q,p:f.p*q,c:f.c==null?null:f.c*q,f:f.f==null?null:f.f*q}],'bar');openPanel('');return;
  }
  if(id==='barAdd'||id==='barFav'){
    const v=barVals();if(!v){$('barErr').className='ferr';$('barErr').textContent=barProd&&(isNaN(barProd.kcal)||isNaN(barProd.p))?'Kalori ve proteini sayı olarak yaz.':'Miktarı 1–5000 arasında yaz.';return}
    if($('barN'))barProd.name=$('barN').value.trim()||'Ürün';
    const n=(baseName(barProd.name).slice(0,48)+' ('+nk(Math.round(v.a))+' '+(barProd.unit==='ml'?'ml':'g')+')');
    const fav=()=>saveFood({n,kcal:v.kcal,p:v.p,c:v.c,f:v.f,b:barCodeCur,a:v.a});
    /* Sadece Yemeklerime kaydet: günlüğe eklemez, panel açık kalır; istenirse ardından Ekle'ye basılır */
    if(id==='barFav'){fav();save();$('barErr').className='mute fsm';$('barErr').textContent='Yemeklerime kaydedildi: '+n;if($('barSave'))$('barSave').checked=false;return}
    if($('barSave')&&$('barSave').checked)fav();
    addEntries([{n,q:1,kcal:v.kcal,p:v.p,c:v.c,f:v.f}],'bar');openPanel('');return;
  }
  if(id==='barStop'){stopCam();return}
  if(id==='barScan'){
    try{
      camStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});
      const v=$('barV');if(!v){stopCam();return}
      v.srcObject=camStream;$('barCam').hidden=false;await v.play();
      const det=new BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e']});
      const tick=async()=>{
        if(!camStream)return;
        try{const r=await det.detect(v);if(r.length){const code=r[0].rawValue;stopCam();barSearch(code);return}}catch(x){}
        camTimer=setTimeout(tick,300);
      };
      tick();
    }catch(x){stopCam();$('barRes').innerHTML='<p class="ferr">Kameraya erişilemedi. İzin vermediysen tarayıcı ayarlarından izin ver ya da numarayı yaz.</p>'}
  }
});
window.addEventListener('hashchange',()=>{if(location.hash!=='#menu')stopCam()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')stopCam()});

/* ---------- Yapay zeka ---------- */
let aiImgB64=null,aiItems=[],aiBusy=false;
$('fPanel').addEventListener('change',async e=>{
  if(e.target.id!=='aiF'&&e.target.id!=='aiC')return;
  const file=e.target.files&&e.target.files[0];e.target.value='';if(!file)return;
  $('aiMsg').textContent='Fotoğraf hazırlanıyor…';
  try{aiImgB64=await fileToJpegB64(file);$('aiImg').src='data:image/jpeg;base64,'+aiImgB64;$('aiImg').hidden=false;$('aiFn').textContent='Fotoğraf eklendi';$('aiMsg').textContent=''}
  catch(x){aiImgB64=null;$('aiMsg').textContent='Fotoğraf okunamadı. Başka bir fotoğraf dene.'}
});
function aiRows(note){
  const t=sums(aiItems);
  $('aiRes').innerHTML=aiItems.length?`<ul class="favl">${aiItems.map((it,i)=>`<li class="airow" data-ai="${i}"><input class="fin" data-k="n" value="${esc(it.n)}" aria-label="Ad"><div class="ai4"><label>kcal<input data-k="kcal" inputmode="decimal" value="${esc(it.kcal)}"></label><label>Protein<input data-k="p" inputmode="decimal" value="${esc(it.p)}"></label><label>Karb.<input data-k="c" inputmode="decimal" value="${esc(it.c)}"></label><label>Yağ<input data-k="f" inputmode="decimal" value="${esc(it.f)}"></label></div><div class="mute fsm">${esc(it.miktar)}</div><button class="x" type="button" data-ai-rm aria-label="Çıkar">×</button></li>`).join('')}</ul>
    <p class="fcalc num" id="aiTot">Toplam: ${nk(r0(t.kcal))} kcal · ${nk(r0(t.p))} g protein</p>
    ${note?`<p class="mute fsm">${esc(note)}</p>`:''}
    <button class="btn" type="button" id="aiAdd">Hepsini ekle</button>`:(note?`<p class="mute">${esc(note)}</p>`:'');
}
$('fPanel').addEventListener('input',e=>{
  const row=e.target.closest('[data-ai]');if(!row)return;
  const it=aiItems[+row.dataset.ai],k=e.target.dataset.k;
  it[k]=k==='n'?e.target.value:pnum(e.target.value);
  const t=sums(aiItems.map(x=>({kcal:+x.kcal||0,p:+x.p||0})));if($('aiTot'))$('aiTot').textContent='Toplam: '+nk(r0(t.kcal))+' kcal · '+nk(r0(t.p))+' g protein';
});
$('fPanel').addEventListener('click',async e=>{
  if(e.target.closest('[data-ai-rm]')){aiItems.splice(+e.target.closest('[data-ai]').dataset.ai,1);aiRows('');return}
  if(e.target.id==='aiAdd'){
    const ok=aiItems.filter(i=>String(i.n).trim()&&!isNaN(i.kcal)&&!isNaN(i.p));
    if(!ok.length){$('aiMsg').textContent='Eklenecek geçerli bir kalem yok.';return}
    addEntries(ok.map(i=>({n:String(i.n).trim(),q:1,kcal:i.kcal,p:i.p,c:isNaN(i.c)?null:i.c,f:isNaN(i.f)?null:i.f})),'ai');
    aiItems=[];aiImgB64=null;openPanel('');return;
  }
  if(e.target.id!=='aiGo'||aiBusy)return;
  const text=$('aiT').value.trim();
  if(!text&&!aiImgB64){$('aiMsg').textContent='Ne yediğini yaz ya da fotoğraf ekle.';return}
  if(!navigator.onLine){$('aiMsg').textContent='İnternet bağlantısı yok. Bağlanınca tekrar dene.';return}
  aiBusy=true;$('aiGo').disabled=true;$('aiMsg').textContent='Tahmin ediliyor…';$('aiRes').innerHTML='';
  try{
    const r=await aiEstimate(text,aiImgB64);
    if(!$('aiRes'))return;
    aiItems=r.items;$('aiMsg').textContent=r.items.length?'':'Yiyecek bulunamadı.';
    aiRows(r.not);
  }catch(x){if($('aiMsg'))$('aiMsg').textContent=aiErrMsg(x)}
  finally{aiBusy=false;if($('aiGo'))$('aiGo').disabled=false}
});

/* ---------- Bugün ne yesem? ----------
   Yapay zekâ yok, internet gerekmez: günün kalan kalori/protein (ve varsa yağ/karbonhidrat) hedefine göre
   Yemeklerim'deki her yemek için en uygun porsiyon bulunur, puanlanır, en iyileri önerilir. */
const ONER_Q=[0.5,1,1.5,2];
let onerList=[],onerMsg='';
/* Kalan öğün sayısı saate göre tahmin edilir; kalan hedef bu sayıya bölünür (sabah tek yemekle günü doldurmasın) */
function mealsLeft(h){return h<11?3:h<16?2:1}
/* Kalanlar: kcal = üst sınıra kadar, kt = hedef türüne göre ulaşılmak istenen (yağ verme/koruma: aralığın ortası, kas kazanma: üst sınır),
   p = protein alt sınırına kadar, pHi = üst sınıra kadar; fHi/cHi sadece hedef varsa */
function onerRem(c,s){
  const m=MODE(c),r={mode:m,kcal:c.kcalHi-s.kcal,kt:(m==='bulk'?c.kcalHi:(c.kcalLo+c.kcalHi)/2)-s.kcal,p:c.protLo-s.p,pHi:c.protHi-s.p};
  if(hasRange(c,'fat'))r.fHi=c.fatHi-s.f;
  if(hasRange(c,'carb'))r.cHi=c.carbHi-s.c;
  return r;
}
function suggestFoods(rem,foods,n){
  n=Math.max(1,n||1);
  if(rem.kcal<80)return [];
  const T=Math.min(rem.kcal,Math.max(150,rem.kt/n)),Pm=Math.max(0,rem.p)/n,pw=rem.mode==='cut'?1.5:1;
  const out=[];
  for(const f of foods){
    if(!(f.kcal>0))continue;
    let best=null;
    for(const q of ONER_Q){
      const k=f.kcal*q,p=(f.p||0)*q;
      if(k>rem.kcal+30)continue;
      let sc=Math.abs(k-T)/T+(q===1?0:0.05);
      if(Pm>0)sc+=pw*Math.max(0,Pm-p)/Pm;
      if(p>Math.max(0,rem.pHi)+10)sc+=(p-Math.max(0,rem.pHi))/60;
      for(const [x,h] of [['f','fHi'],['c','cHi']])if(rem[h]!=null&&f[x]!=null){const over=f[x]*q-Math.max(0,rem[h]);if(over>0)sc+=over/15}
      if(!best||sc<best.sc)best={food:f,q,sc,kcal:r0(k),p:r0(p),c:f.c==null?null:r0(f.c*q),f:f.f==null?null:r0(f.f*q)};
    }
    if(best)out.push(best);
  }
  return out.sort((a,b)=>a.sc-b.sc).slice(0,4);
}
function onerRows(){
  const B=$('onerB');if(!B)return;
  const c=C(),s=sums(dayLog(today())),rem=onerRem(c,s),foods=foodsList(),n=mealsLeft(new Date().getHours());
  const g=v=>nk(Math.max(0,r0(v)));
  const head=`<p class="fcalc num" id="onerRem">Kalan: ${g(rem.kcal)} kcal · ${rem.p>0?g(rem.p)+' g protein':'protein tamam'}${rem.cHi!=null?' · karb. en çok '+g(rem.cHi)+' g':''}${rem.fHi!=null?' · yağ en çok '+g(rem.fHi)+' g':''}</p>`;
  const msg=onerMsg?`<p class="mute fsm" id="onerOk">${esc(onerMsg)}</p>`:'';
  /* Haftalık plan varsa bugünkü (henüz eklenmemiş) öğünleri önce gösterilir */
  const pl=typeof hpTodayLeft==='function'?hpTodayLeft():[];
  const plan=pl.length?`<h4 class="hpg">Haftalık planına göre bugün</h4><ul class="favl" id="onerPl">${pl.map(({m,k})=>`<li data-onpl="${k}"><div class="fl"><span class="mute fsm">${esc(m.o)}</span><br><b>${esc(m.n)}</b><div class="mute fsm">${nk(m.kcal)} kcal · ${nk(m.p)} g protein</div></div><div class="favc"><button class="btn" type="button" data-onpl-add>Ekle</button></div></li>`).join('')}</ul><h4 class="hpg">Yemeklerimden</h4>`:'';
  if(rem.kcal<80){
    onerList=[];
    B.innerHTML=head+msg+`<p id="onerNone">Bugünkü kalori hedefini doldurdun. Acıkırsan salata, sebze, su ya da şekersiz çay iyi gelir.${rem.p>0?' Proteinin '+g(rem.p)+' g eksik; az kalorili bir protein (süzme yoğurt, ton balığı, yumurta akı) seçebilirsin.':''}</p>`;
    return;
  }
  if(!foods.length){
    onerList=[];
    B.innerHTML=head+msg+plan+'<p id="onerNone">Yemeklerim listen boş. Sık yediklerini kaydet, sana onlardan öneri yapayım.</p><button class="ghost" type="button" id="onerFav">Yemeklerime git</button>';
    return;
  }
  onerList=suggestFoods(rem,foods,n);
  if(!onerList.length){
    B.innerHTML=head+msg+plan+`<p id="onerNone">Yemeklerindeki hiçbir şey kalan ${g(rem.kcal)} kcal'ye sığmıyor. Salata, sebze ya da hafif bir protein ile tamamla.</p>`;
    return;
  }
  const why=n>1?`<p class="mute fsm" style="margin:0">Günün kalan ${n} öğününe bölerek, bu öğün için yaklaşık ${nk(r0(Math.min(rem.kcal,Math.max(150,rem.kt/n))))} kcal${rem.p>0?' ve '+g(rem.p/n)+' g protein':''} hedefledim.</p>`:'';
  B.innerHTML=head+msg+plan+why+`<ul class="favl onl" id="onerL">${onerList.map((o,i)=>{
    const ak=rem.kcal-o.kcal,ap=rem.p-o.p;
    return `<li data-oner="${i}"><div class="fl"><b>${esc(o.food.n)}</b>${o.q!==1?` <span class="mute">×${esc(nk(o.q))}</span>`:''}<div class="mute fsm">${nk(o.kcal)} kcal · ${nk(o.p)} g protein${o.c!=null?' · '+nk(o.c)+' g karb.':''}${o.f!=null?' · '+nk(o.f)+' g yağ':''}</div></div><div class="favc"><span class="mute fsm">Sonra kalan: ${g(ak)} kcal · ${ap>0?g(ap)+' g protein':'protein tamam'}</span><button class="btn" type="button" data-oner-add>Ekle</button></div></li>`}).join('')}</ul>
    <p class="mute fsm" style="margin:8px 0 0">Öneriler Yemeklerim listenden, internetsiz hesaplanır.</p>`;
}
$('fPanel').addEventListener('click',e=>{
  if(e.target.id==='onerFav'){openPanel('fav');return}
  const pa=e.target.closest('[data-onpl-add]');
  if(pa){const x=hpTodayLeft().find(o=>o.k===+pa.closest('[data-onpl]').dataset.onpl);if(x){onerMsg='Eklendi: '+x.m.n;hpAddMeal(x.m)}return}
  const b=e.target.closest('[data-oner-add]');if(!b)return;
  const o=onerList[+b.closest('[data-oner]').dataset.oner];if(!o)return;
  const f=o.food,q=o.q;
  onerMsg='Eklendi: '+f.n+(q!==1?' ×'+nk(q):'');
  fDate=today();
  addEntries([{n:f.n,q,kcal:f.kcal*q,p:f.p*q,c:f.c==null?null:f.c*q,f:f.f==null?null:f.f*q}],'fav');
});
