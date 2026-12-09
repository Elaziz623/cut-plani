'use strict';
/* Cut Planı › Program oluştur (#v-program): hazır programlar ya da birkaç soruyla kişiye özel antrenman programı.
   Program kurallarla, internetsiz hazırlanır (progBuild). İsteğe bağlı olarak yapay zeka (js/ai.js → aiProgram) düzenler.
   Çıktı mevcut veri biçimindedir: cfg.workouts {id:{n,s,x:[[hareket,set,tekrar]]}} ve cfg.days {0–6: id|""}. */

/* Hareket kütüphanesi. eq: g=spor salonu, d=evde dambıl, b=ekipmansız. lv: en düşük seviye (0 yeni, 1 orta, 2 deneyimli).
   no: bu ağrı/sakatlıkta önerilmez (bel, diz, omuz). Her grup içinde sıra = öncelik. */
const EXL={
 squat:[['Leg press','g',0,'diz'],['Goblet squat','gd',0,'diz bel'],['Squat','g',1,'diz bel'],['Sandalyeye otur-kalk (squat)','b',0,'diz'],['Duvara yaslanma (wall sit)','b',0,'diz']],
 hinge:[['Romanian deadlift','g',1,'bel'],['Hip thrust','g',0,''],['Dambıl Romanian deadlift','d',0,'bel'],['Deadlift','g',2,'bel'],['Glute bridge','db',0,''],['Tek bacak glute bridge','b',1,'']],
 lunge:[['Bulgarian split squat','gd',1,'diz'],['Geri lunge','gdb',0,'diz'],['Step-up (basamak)','gdb',0,'diz'],['Kablo kick-back','g',0,'']],
 legx:[['Leg curl','g',0,''],['Leg extension','g',0,'diz'],['Kalça abduction makinesi','g',0,''],['Yan yatarak bacak kaldırma','db',0,'']],
 calf:[['Ayakta calf raise','g',0,''],['Dambıl calf raise','d',0,''],['Calf raise (basamakta)','b',0,'']],
 hpush:[['Chest press makinesi','g',0,''],['Dambıl bench press','gd',0,'omuz'],['Bench press','g',1,'omuz'],['Incline dumbbell press','gd',1,'omuz'],['Şınav','b',1,'omuz'],['Dizüstü şınav','b',0,'omuz'],['Duvarda şınav','b',0,'']],
 vpush:[['Oturarak dambıl omuz press','gd',0,'omuz'],['Overhead press','g',1,'omuz bel'],['Pike şınav','b',2,'omuz'],['Landmine press','g',1,'']],
 hpull:[['Seated cable row','g',0,''],['Tek kol dambıl row','gd',0,''],['Barbell row','g',1,'bel'],['Göğüs destekli dambıl row','d',0,''],['Ters row (sağlam masa altında)','b',1,''],['Superman','b',0,'bel']],
 vpull:[['Lat pulldown','g',0,''],['Destekli barfiks','g',0,''],['Barfiks','g',2,'omuz'],['Dambıl pullover','d',1,'omuz'],['Yerde Y-T kaldırma','b',0,'']],
 delt:[['Lateral raise','gd',0,''],['Face pull','g',0,''],['Ters dambıl fly (reverse fly)','gd',0,''],['Yerde Y-T kaldırma','b',0,'']],
 bi:[['Dambıl curl','gd',0,''],['Barbell curl','g',1,''],['Hammer curl','gd',0,''],['Havlu ile curl','b',0,'']],
 tri:[['Triceps pushdown','g',0,''],['Overhead triceps ext.','gd',0,'omuz'],['Dambıl kickback','d',0,''],['Sandalyede dips','b',1,'omuz'],['Dar şınav','b',2,'omuz']],
 core:[['Plank','gdb',0,''],['Dead bug','gdb',0,''],['Yan plank','gdb',0,''],['Hanging leg raise','g',2,'bel'],['Kablo crunch','g',1,'bel'],['Bird dog','gdb',0,'']],
 cardio:[['Kardiyo: tempolu yürüyüş, bisiklet ya da eliptik','gdb',0,'']]
};
/* Düzenleme ekranındaki öneri listesi için tüm hareket adları */
const EX_NAMES=[...new Set(Object.values(EXL).flat().map(e=>e[0]))].sort((a,b)=>a.localeCompare(b,'tr'));
const COMPOUND=new Set(['squat','hinge','lunge','hpush','vpush','hpull','vpull']);

/* Antrenman şablonları: [grup, kaçıncı seçenek]. Sıra öncelik sırasıdır; kısa antrenmanda sondakiler düşer. */
const TPL={
 FA:['Tüm vücut A',[['squat',0],['hpush',0],['hpull',0],['hinge',0],['delt',0],['core',0],['bi',0]]],
 FB:['Tüm vücut B',[['hinge',1],['vpush',0],['vpull',0],['lunge',0],['core',1],['tri',0],['calf',0]]],
 FC:['Tüm vücut C',[['squat',1],['hpush',1],['hpull',1],['lunge',1],['core',2],['bi',2],['tri',2]]],
 UA:['Üst vücut A',[['hpush',0],['hpull',0],['vpush',0],['vpull',0],['tri',0],['bi',0],['core',0]]],
 LA:['Alt vücut A',[['squat',0],['hinge',0],['legx',0],['calf',0],['core',1],['lunge',2],['core',2]]],
 UB:['Üst vücut B',[['hpush',1],['vpull',1],['hpull',1],['delt',0],['tri',1],['bi',1],['delt',1]]],
 LB:['Alt vücut B',[['hinge',1],['lunge',0],['legx',1],['calf',0],['core',2],['squat',1],['core',0]]],
 PA:['İtiş A',[['hpush',0],['vpush',0],['hpush',1],['delt',0],['tri',0],['tri',1],['core',0]]],
 PL:['Çekiş A',[['vpull',0],['hpull',0],['hpull',1],['delt',1],['bi',0],['bi',2],['core',1]]],
 LG:['Bacak A',[['squat',0],['hinge',0],['lunge',0],['legx',0],['calf',0],['core',2],['legx',1]]],
 PB:['İtiş B',[['hpush',1],['vpush',1],['hpush',2],['delt',0],['tri',1],['tri',2],['core',0]]],
 PM:['Çekiş B',[['hpull',1],['vpull',1],['hpull',2],['delt',2],['bi',1],['bi',2],['core',1]]],
 LH:['Bacak B',[['hinge',1],['squat',1],['lunge',1],['legx',1],['calf',0],['core',0],['legx',0]]]
};
const SPLIT={2:['FA','FB'],3:['FA','FB','FC'],4:['UA','LA','UB','LB'],5:['UA','LA','UB','LB','FC'],6:['PA','PL','LG','PB','PM','LH']};
const DAYSET={2:[1,4],3:[1,3,5],4:[1,2,4,5],5:[1,2,3,5,6],6:[1,2,3,4,5,6]};

/* Sorular. Cevaplar: {goal, lv, n, eq, dur, inj:[]} */
const PQ=[
 {k:'goal',q:'Hedefin ne?',o:[['yag','Yağ yakmak','Kilo verirken kasını korumak'],['kas','Kas yapmak','Daha dolgun ve şekilli görünmek'],['guc','Güçlenmek','Daha ağır kaldırmak'],['saglik','Genel sağlık','Fit ve hareketli kalmak']]},
 {k:'lv',q:'Ne kadar süredir spor yapıyorsun?',o:[[0,'Hiç ya da çok az','Hareketleri yeni öğreneceğim'],[1,'1 yıldan az','Temel hareketleri biliyorum'],[2,'1 yıldan fazla','Düzenli antrenman yapıyorum']]},
 {k:'n',q:'Haftada kaç gün antrenman yapabilirsin?',o:[[2,'2 gün'],[3,'3 gün','Yeni başlayana en uygunu'],[4,'4 gün'],[5,'5 gün'],[6,'6 gün']]},
 {k:'eq',q:'Nerede antrenman yapacaksın?',o:[['g','Spor salonu','Makineler, halter, dambıl'],['d','Evde dambılla','Bir çift dambıl yeter'],['b','Evde ekipmansız','Sadece vücut ağırlığı']]},
 {k:'dur',q:'Bir antrenman ne kadar sürsün?',o:[[30,'30 dakika'],[45,'45 dakika'],[60,'1 saat'],[75,'1 saat 15 dakika']]},
 {k:'inj',q:'Ağrı ya da sakatlık var mı?',multi:true,o:[['bel','Bel'],['diz','Diz'],['omuz','Omuz']]}
];
const PGOAL={yag:'Yağ yakma',kas:'Kas yapma',guc:'Güç',saglik:'Genel sağlık'};
const PEQ={g:'spor salonu',d:'evde dambıl',b:'ekipmansız'};

/* Hazır programlar: bir cevap seti + açıklama */
const PRESETS=[
 {n:'Yeni başlayan: tüm vücut',d:'Haftada 3 gün, spor salonu, 45 dk',a:{goal:'saglik',lv:0,n:3,eq:'g',dur:45,inj:[]}},
 {n:'Yağ yakma',d:'Haftada 3 gün, salon + kardiyo, 45 dk',a:{goal:'yag',lv:0,n:3,eq:'g',dur:45,inj:[]}},
 {n:'Üst / alt vücut',d:'Haftada 4 gün, spor salonu, 1 saat',a:{goal:'kas',lv:1,n:4,eq:'g',dur:60,inj:[]}},
 {n:'İtiş / çekiş / bacak',d:'Haftada 6 gün, deneyimli, 1 saat',a:{goal:'kas',lv:2,n:6,eq:'g',dur:60,inj:[]}},
 {n:'Güç',d:'Haftada 4 gün, ağır temel hareketler, 1 saat',a:{goal:'guc',lv:1,n:4,eq:'g',dur:60,inj:[]}},
 {n:'Evde dambılla',d:'Haftada 3 gün, bir çift dambıl, 45 dk',a:{goal:'kas',lv:0,n:3,eq:'d',dur:45,inj:[]}},
 {n:'Evde ekipmansız',d:'Haftada 3 gün, sadece vücut ağırlığı, 30 dk',a:{goal:'saglik',lv:0,n:3,eq:'b',dur:30,inj:[]}}
];

/* Bir gruptan uygun hareketler: ekipman, seviye ve sakatlığa göre süzülür. */
function exOpts(g,a){
  const inj=a.inj||[];
  const ok=EXL[g].filter(([,eq,lv,no])=>eq.includes(a.eq)&&lv<=a.lv&&!inj.some(i=>no.split(' ').includes(i)));
  /* Deneyimliye önce serbest ağırlık/zor hareketler (sıralama kararlıdır) */
  return a.lv>0?ok.slice().sort((x,y)=>y[2]-x[2]):ok;
}
function reps(g,a,name){
  if(g==='core')return /plank|wall sit/i.test(name)?'30–45 sn':'10–15';
  if(/wall sit/i.test(name))return '30–45 sn';
  if(g==='cardio')return a.dur>=60?'20–25 dk':'15–20 dk';
  if(g==='calf')return '12–15';
  const big=COMPOUND.has(g);
  if(a.eq==='b')return big?(a.goal==='guc'?'6–10':'10–15'):'12–15';
  if(a.goal==='guc')return big?(a.lv>0?'5–6':'8–10'):'8–10';
  if(a.goal==='kas')return big?'8–10':'10–12';
  if(a.goal==='yag')return big?'8–12':'12–15';
  return big?'10–12':'12–15';
}
function sets(g,a,i){
  if(g==='cardio')return 1;
  let s=a.lv===0?3:(i<2&&COMPOUND.has(g)?4:3);
  if(a.dur<=30)s=Math.min(s,3)-(i>1?1:0);
  if(a.goal==='guc'&&a.lv>0&&i===0)s=5;
  return Math.max(2,s);
}
/* Kural tabanlı program: {workouts:{id:{n,s,x}}, days:{0–6:id|""}} */
function progBuild(a){
  a=Object.assign({goal:'saglik',lv:0,n:3,eq:'g',dur:45,inj:[]},a);
  const n=Math.min(6,Math.max(2,+a.n||3));
  const count={30:4,45:5,60:6,75:7}[a.dur]||5;
  const fat=a.goal==='yag'&&a.dur>=45;
  const workouts={},days={0:'',1:'',2:'',3:'',4:'',5:'',6:''};
  SPLIT[n].forEach((tid,wi)=>{
    const [name,slots]=TPL[tid],used=new Set(),x=[];
    for(const [g,k] of slots){
      if(x.length>=count-(fat?1:0))break;
      const ops=exOpts(g,a).filter(e=>!used.has(e[0]));if(!ops.length)continue;
      const e=ops[Math.min(k,ops.length-1)];used.add(e[0]);
      x.push([e[0],sets(g,a,x.length),reps(g,a,e[0])]);
    }
    if(fat)x.push([EXL.cardio[0][0],1,reps('cardio',a)]);
    const id='P'+(wi+1);
    workouts[id]={n:name,s:PGOAL[a.goal]+(a.eq!=='g'?' · '+PEQ[a.eq]:''),x};
    days[DAYSET[n][wi]]=id;
  });
  return {workouts,days};
}

/* ---------- Ekran ---------- */
let pStep=0,pAns={},pProg=null,pAi=false;
function openProgram(){pStep=0;pAns={inj:[]};pProg=null;pAi=false;progRender()}
function progRender(){
  const el=$('pBody');
  if(pStep===0){
    el.innerHTML=`<p class="mute" style="margin:0 0 12px">Hazır bir program seç ya da birkaç soruya cevap ver, sana özel hazırlayalım. Sonra istediğin gibi değiştirebilirsin.</p>
      <button class="btn" type="button" data-pstart style="width:100%">Bana özel hazırla (6 soru)</button>
      <h3 style="font-size:20px;margin:18px 0 8px">Hazır programlar</h3>
      <div class="plist">${PRESETS.map((p,i)=>`<button type="button" class="card popt" data-preset="${i}"><b>${esc(p.n)}</b><span class="mute">${esc(p.d)}</span></button>`).join('')}</div>`;
    return;
  }
  if(pStep<=PQ.length){
    const q=PQ[pStep-1],cur=pAns[q.k];
    el.innerHTML=`<div class="pq"><div class="mute fsm">Soru ${pStep} / ${PQ.length}</div><div class="bar" style="margin:6px 0 14px"><i style="width:${pStep/PQ.length*100}%"></i></div>
      <h3 style="font-size:22px;margin:0 0 10px">${esc(q.q)}</h3>
      <div class="plist">${q.multi?`<button type="button" class="card popt${cur.length?'':' on'}" data-pnone aria-pressed="${!cur.length}"><b>Yok</b></button>`:''}${q.o.map(([v,l,d])=>{const on=q.multi?cur.includes(v):cur===v;return `<button type="button" class="card popt${on?' on':''}" data-pv="${esc(v)}" aria-pressed="${on}"><b>${esc(l)}</b>${d?`<span class="mute">${esc(d)}</span>`:''}</button>`}).join('')}</div>
      <div class="sbar"><button class="ghost" type="button" data-pback>Geri</button>${q.multi?'<button class="btn" type="button" data-pnext style="flex:1">Programı hazırla</button>':''}</div></div>`;
    return;
  }
  progPreview();
}
function progPreview(msg){
  const P=pProg,ids=Object.keys(P.workouts);
  const dayL=[1,2,3,4,5,6,0].map(d=>`<span class="pday${P.days[d]?' on':''}"><b>${SHORT[d]}</b>${P.days[d]?esc(shortN(P.workouts[P.days[d]].n)):'Dinlen'}</span>`).join('');
  $('pBody').innerHTML=`<h3 style="font-size:22px;margin:0 0 4px">Programın hazır</h3>
    <p class="mute" style="margin:0 0 10px">${pAi?'Yapay zeka düzenledi. ':''}Kontrol et; beğenmezsen sonra Planımı düzenle'den değiştirebilirsin.</p>
    <div class="pdays">${dayL}</div>
    ${ids.map(id=>{const w=P.workouts[id];return `<div class="card pw"><div class="exh"><h3>${esc(w.n)}</h3><span class="mute fsm">${esc(w.s||'')}</span></div><ol>${w.x.map(e=>`<li><span>${esc(e[0])}</span><span class="num">${esc(e[1])} × ${esc(e[2])}</span></li>`).join('')}</ol></div>`}).join('')}
    <p class="mute fsm" style="margin:6px 0 12px">İlk haftalarda hafif başla, hareketi doğru yapmayı öğren. Ağrı olursa hareketi bırak. Sağlık sorunun varsa önce doktoruna danış.</p>
    <div class="card"><label class="fld" style="margin:0">Değiştirmek istediğin bir şey var mı?<textarea id="pNote" rows="2" maxlength="300" placeholder="Örn. karın hareketi ekle, squat yerine başka hareket"></textarea></label>
    <button class="ghost" type="button" id="pAiGo" style="margin-top:8px;width:100%">Yapay zeka ile düzenle</button><p id="pMsg" class="ferr" role="status">${esc(msg||'')}</p></div>
    <div class="sbar"><button class="ghost" type="button" data-prestart>Baştan</button><button class="btn" type="button" id="pUse" style="flex:1">Bu programı kullan</button></div>`;
}
/* Programı kaydeder. Eski antrenmanlar ve günler geri alınabilir. */
function progApply(P){
  const old=S.cfg?JSON.parse(JSON.stringify(S.cfg)):null,c=C();
  const times={};for(const d of Object.keys(P.days))if(P.days[d]&&c.times[d])times[d]=c.times[d];
  const base={goalLo:c.goalLo,goalHi:c.goalHi,kcalLo:c.kcalLo,kcalHi:c.kcalHi,protLo:c.protLo,protHi:c.protHi,lossLo:c.lossLo,lossHi:c.lossHi,meals:c.meals};
  S.cfg=Object.assign({},old||{},base,{workouts:P.workouts,days:P.days,times,saved:true});
  sel=new Date().getDay();save();
  window.addEventListener('hashchange',()=>undoBar('Yeni programın kaydedildi.',()=>{if(old)S.cfg=old;else delete S.cfg;save()}),{once:true});
  location.hash='bugun';
}
$('pBody').addEventListener('click',async e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.preset!=null){pAns=JSON.parse(JSON.stringify(PRESETS[+t.dataset.preset].a));pProg=progBuild(pAns);pAi=false;pStep=PQ.length+1;progRender();window.scrollTo(0,0);return}
  if(t.hasAttribute('data-pstart')){pStep=1;progRender();return}
  if(t.hasAttribute('data-prestart')){openProgram();window.scrollTo(0,0);return}
  if(t.hasAttribute('data-pback')){pStep--;progRender();return}
  const q=PQ[pStep-1];
  if(t.hasAttribute('data-pnone')){pAns.inj=[];progRender();return}
  if(t.hasAttribute('data-pnext')||(t.dataset.pv!=null&&!q.multi)){
    if(t.dataset.pv!=null){const o=q.o.find(o=>String(o[0])===t.dataset.pv);pAns[q.k]=o[0]}
    pStep++;if(pStep>PQ.length){pProg=progBuild(pAns);pAi=false}
    progRender();window.scrollTo(0,0);return;
  }
  if(t.dataset.pv!=null&&q.multi){const v=t.dataset.pv,a=pAns[q.k];pAns[q.k]=a.includes(v)?a.filter(x=>x!==v):a.concat(v);progRender();return}
  if(t.id==='pUse'){progApply(pProg);return}
  if(t.id==='pAiGo'){
    const note=$('pNote').value.trim();
    if(!note){$('pMsg').textContent='Ne değişsin, kısaca yaz.';return}
    t.disabled=true;t.textContent='Düzenleniyor…';$('pMsg').textContent='';
    try{
      const r=await aiProgram(pAns,pProg,note);
      if(!r){$('pMsg').textContent='Yapay zeka geçerli bir program vermedi. Notunu değiştirip tekrar dene.';t.disabled=false;t.textContent='Yapay zeka ile düzenle';return}
      pProg=r.prog;pAi=true;progPreview(r.not);
    }catch(x){$('pMsg').textContent=aiErrMsg(x);t.disabled=false;t.textContent='Yapay zeka ile düzenle'}
  }
});
