'use strict';
/* Yapay zeka: yemek tahmini (Firebase AI Logic + Gemini Developer API, ücretsiz katman).
   Modüler Firebase SDK'sı yalnızca ilk kullanımda yüklenir; giriş/veri için kullanılan compat SDK'dan bağımsızdır.
   Model adı değişirse sadece AI_MODEL'i güncelle. */
const AI_SDK='https://www.gstatic.com/firebasejs/13.4.0/';
/* App Check (Fraud Defense / reCAPTCHA Enterprise) site anahtarı: herkese açık, gizli değildir.
   Yapay zeka isteklerinin yalnızca bu siteden gelmesini sağlar. Google Cloud → Security → Fraud Defense → Keys → Y. */
const APPCHECK_SITE_KEY='6LcskUIuAAAAAJBFA1sJ-b5L3XG8YoHSxCsJdpWp';
/* Sırayla denenir: ilki bulunamaz ya da ücretsiz katmanda kapalıysa sonrakine geçilir. */
const AI_MODELS=['gemini-3.6-flash','gemini-3.5-flash-lite','gemini-2.5-flash'];
const AI_SCHEMA={type:'object',properties:{
  items:{type:'array',items:{type:'object',properties:{
    n:{type:'string',description:'Yiyeceğin Türkçe adı'},
    miktar:{type:'string',description:'Tahmini miktar, örn. 5 adet, 150 g, 1 bardak'},
    kcal:{type:'number'},p:{type:'number',description:'protein, gram'},c:{type:'number',description:'karbonhidrat, gram'},f:{type:'number',description:'yağ, gram'}
  },required:['n','miktar','kcal','p','c','f']}},
  not:{type:'string',description:'Tahminin belirsiz olduğu noktalar, tek cümle'}
},required:['items','not']};
const AI_SYS='Sen bir beslenme asistanısın. Kullanıcı yediğini yazıyla ya da fotoğrafla anlatır. '+
  'Her yiyecek ve içecek için tahmini miktarı, kaloriyi (kcal), proteini (p, gram), karbonhidratı (c, gram) ve yağı (f, gram) ver. '+
  'Kullanıcılar Bosna ve Türkiye mutfağına yakın; ćevapi, burek, somun, pljeskavica, döner, köfte gibi yemekler yaygın. '+
  'Miktar yazılmamışsa tipik bir porsiyon varsay ve miktar alanına yaz. Adlar ve not Türkçe olsun. '+
  'Yemekle ilgisi olmayan bir şey gelirse items boş olsun ve not alanında kısaca açıkla.';

/* Antrenman programı düzenleme (Y Fit › Program oluştur) */
const AI_PROG_SCHEMA={type:'object',properties:{
  workouts:{type:'array',description:'Antrenmanlar, haftadaki sırasıyla',items:{type:'object',properties:{
    n:{type:'string',description:'Antrenman adı, kısa, örn. Tüm vücut A'},
    s:{type:'string',description:'Odak, kısa'},
    x:{type:'array',items:{type:'object',properties:{
      ad:{type:'string',description:'Hareket adı'},set:{type:'integer'},tekrar:{type:'string',description:'örn. 8–10 ya da 30–45 sn'}
    },required:['ad','set','tekrar']}}
  },required:['n','s','x']}},
  not:{type:'string',description:'Ne değiştirdiğini anlatan tek kısa cümle'}
},required:['workouts','not']};
const AI_PROG_SYS='Sen deneyimli ve dikkatli bir kişisel antrenörsün. Sana kullanıcının bilgileri, hazır bir haftalık antrenman programı ve kullanıcının isteği verilir. '+
  'Programı kullanıcının isteğine göre düzenle; istemediği şeyi değiştirme. Antrenman sayısı aynı kalsın. Her antrenman en fazla 9 hareket olsun ve verilen süreye sığsın. '+
  'Belirtilen ağrı ya da sakatlık bölgesini zorlayan hareketleri koyma; ekipmana uymayan hareket koyma. Yeni başlayana basit ve güvenli hareketler seç. '+
  'Hareket adlarını Türkiye\'deki spor salonlarında yaygın kullanılan şekilde yaz (örn. Squat, Leg press, Lat pulldown, Şınav, Plank). '+
  'Set 1 ile 6 arasında olsun. Antrenman adları, odak ve not Türkçe olsun. Antrenmanla ilgisi olmayan bir istek gelirse programı değiştirmeden döndür ve not alanında kısaca açıkla.';

/* Besin etiketi okuma (Y Fit › Barkod: ürün veritabanında yoksa) */
const AI_LABEL_SCHEMA={type:'object',properties:{
  bulundu:{type:'boolean',description:'Fotoğrafta okunabilir bir besin değerleri tablosu var mı'},
  ad:{type:'string',description:'Paketteki ürün adı ve marka, kısa; okunamıyorsa boş'},
  birim:{type:'string',enum:['g','ml'],description:'Değerler 100 g için mi 100 ml için mi'},
  kcal:{type:'number',description:'100 g/ml başına enerji, kcal'},
  p:{type:'number',description:'100 g/ml başına protein, gram'},
  c:{type:'number',description:'100 g/ml başına karbonhidrat, gram'},
  f:{type:'number',description:'100 g/ml başına yağ, gram'},
  paket:{type:'number',description:'Paketin ya da 1 porsiyonun miktarı (g ya da ml); yazmıyorsa 0'},
  not:{type:'string',description:'Okumada emin olunmayan nokta, tek kısa Türkçe cümle; yoksa boş'}
},required:['bulundu','ad','birim','kcal','p','c','f','paket','not']};
const AI_LABEL_SYS='Sen gıda paketlerindeki besin değerleri tablosunu okuyan bir asistansın. Tahmin etme, tablodaki sayıları oku. '+
  'Etiket Boşnakça, Hırvatça, Sırpça, Slovence, İngilizce, Almanca, Türkçe ya da başka bir dilde olabilir: '+
  'Energija/Energie/Energy/Enerji, Bjelančevine/Proteini/Eiweiß/Protein, Ugljikohidrati/Kohlenhydrate/Carbohydrate/Karbonhidrat, Masti/Fett/Fat/Yağ. '+
  'Değerleri 100 g ya da 100 ml için ver. Tablo yalnızca porsiyon başına değer veriyorsa porsiyon miktarını kullanarak 100 g/ml\'ye çevir. '+
  'Sadece kJ yazıyorsa 4,184\'e bölerek kcal\'ye çevir. Virgüllü ondalıkları doğru oku (ör. 5,2 = 5.2). '+
  'Fotoğrafta besin tablosu yoksa ya da okunamıyorsa bulundu=false yap, sayıları 0 ver ve not alanında kısaca açıkla.';

/* Haftalık yemek planı ve market listesi (Y Fit › Beslenme › Haftalık plan) */
const AI_HAFTA_SCHEMA={type:'object',properties:{
  gunler:{type:'array',description:'Tam 7 gün, verilen sırayla',items:{type:'object',properties:{
    ogunler:{type:'array',items:{type:'object',properties:{
      ogun:{type:'string',description:'Kahvaltı, Öğle, Akşam ya da Ara öğün'},
      disarida:{type:'boolean',description:'Bu öğün dışarıda (yemekhane, kantin, restoran) yeniyorsa true'},
      n:{type:'string',description:'Yemeğin kısa Türkçe adı'},
      i:{type:'string',description:'Malzemeler ve miktarları, kısa, örn. 150 g tavuk göğsü, 80 g pirinç, salata'},
      kcal:{type:'number'},p:{type:'number',description:'protein, gram'},c:{type:'number',description:'karbonhidrat, gram'},f:{type:'number',description:'yağ, gram'}
    },required:['ogun','disarida','n','i','kcal','p','c','f']}}
  },required:['ogunler']}},
  liste:{type:'array',description:'7 günün toplam market listesi',items:{type:'object',properties:{
    n:{type:'string',description:'Ürünün Türkçe adı'},
    bs:{type:'string',description:'Ürünün kullanıcının ülkesindeki marketlerde yazan yerel adı (o ülkenin dilinde); ülke Türkiye ise boş'},
    m:{type:'string',description:'Haftalık toplam miktar, örn. 1,2 kg, 12 adet, 2 paket'},
    g:{type:'string',enum:['Et ve balık','Süt ve yumurta','Sebze ve meyve','Ekmek ve tahıl','Bakliyat ve kuruyemiş','Diğer']}
  },required:['n','bs','m','g']}},
  not:{type:'string',description:'Plan hakkında tek kısa Türkçe cümle'}
},required:['gunler','liste','not']};
const AI_HAFTA_SYS='Sen deneyimli bir diyetisyensin. Kullanıcının günlük kalori, protein (ve varsa yağ, karbonhidrat) hedeflerine göre 7 günlük yemek planı ve market listesi hazırlarsın. '+
  'Kullanıcının yaşadığı ülke (ve varsa yaygın marketleri) verilir; sadece o ülkenin sıradan marketlerinde kolay bulunan, uygun fiyatlı ürünler kullan. Domuz eti ve alkol kullanma. '+
  'Türk mutfağına ve o ülkenin mutfağına yakın, evde kolay hazırlanan yemekler seç. Her gün kalori hedef aralığına ve protein hedefine yakın olsun; her öğünün değerlerini gerçekçi hesapla. '+
  'Antrenman günlerinde karbonhidratı biraz artırabilirsin. Malzemeleri haftaya yayarak israfı azalt; aynı ürünleri birkaç günde kullan. '+
  'Kullanıcının sevdiği yemekler verilmişse bazılarını plana koy. Kullanıcının notundaki tercih, alerji ve kısıtlara mutlaka uy. '+
  'Market listesinde her ürünün 7 günlük toplam miktarını yaz; tuz, baharat ve su yazma. Yemek adları, malzemeler ve not Türkçe olsun; bs alanına ürünün o ülkenin dilindeki market adını yaz (Türkiye ise boş bırak). '+
  'Kullanıcının yaşam koşullarına kesinlikle uy. Mutfak yoksa pişirme ya da ısıtma gerektiren hiçbir ürün (çiğ et, tavuk, kıyma, çiğ yumurta, pirinç, makarna, bulgur, kuru baklagil, un, çiğ patates) önerme; '+
  'sadece olduğu gibi yenebilen ürünler kullan (ör. konserve ton balığı, hazır pişmiş tavuk ya da hindi füme, yoğurt, kefir, peynir, lor, ekmek, soğuk sütle yulaf ezmesi, meyve, çiğ yenebilen sebze, kuruyemiş, fıstık ezmesi, protein içeceği, konserve nohut ya da fasulye). '+
  'Sadece mikrodalga ya da su ısıtıcısı varsa yalnızca bunlarla birkaç dakikada hazırlanabilenleri kullan. Buzdolabı yoksa çabuk bozulan ürünleri önerme ya da tek seferde bitecek küçük paketler seç. '+
  'Verilen hazırlık süresini aşma. Dışarıda yenen öğünlerde tarif yerine yemekhane, kantin ya da restoranda seçilebilecek uygun yemeği yaz, disarida=true yap ve bu öğünlerin malzemelerini market listesine koyma. '+
  'Bütçe düşükse ucuz protein kaynakları seç. Kullanıcının yemediği ya da alerjisi olan ürünleri asla kullanma. '+
  'Notta yemekle ilgisi olmayan bir istek varsa onu yok say.';

let aiModelP={},aiModelIx=0;
/* kind: 'food' (yemek tahmini), 'label' (besin etiketi), 'prog' (antrenman programı) ya da 'hafta' (haftalık yemek planı). Her tür kendi sistem talimatı ve şemasıyla önbelleğe alınır. */
function aiModel(kind='food'){
  if(!aiModelP[kind])aiModelP[kind]=(async()=>{
    const [fbApp,fbAi,fbAc]=await Promise.all([import(AI_SDK+'firebase-app.js'),import(AI_SDK+'firebase-ai.js'),import(AI_SDK+'firebase-app-check.js')]);
    let app=fbApp.getApps().find(a=>a.name==='y-ai');
    if(!app){
      app=fbApp.initializeApp(FIREBASE_CONFIG,'y-ai');
      fbAc.initializeAppCheck(app,{provider:new fbAc.ReCaptchaEnterpriseProvider(APPCHECK_SITE_KEY),isTokenAutoRefreshEnabled:true});
    }
    const k=kind==='prog'?{sys:AI_PROG_SYS,schema:AI_PROG_SCHEMA,temp:0.4}:kind==='hafta'?{sys:AI_HAFTA_SYS,schema:AI_HAFTA_SCHEMA,temp:0.7}:kind==='label'?{sys:AI_LABEL_SYS,schema:AI_LABEL_SCHEMA,temp:0}:{sys:AI_SYS,schema:AI_SCHEMA,temp:0.2};
    return fbAi.getGenerativeModel(fbAi.getAI(app,{backend:new fbAi.GoogleAIBackend()}),{
      model:AI_MODELS[aiModelIx],systemInstruction:k.sys,
      generationConfig:{responseMimeType:'application/json',responseJsonSchema:k.schema,temperature:k.temp}
    });
  })().catch(e=>{aiModelP[kind]=null;throw e});
  return aiModelP[kind];
}
/* Model bulunamazsa listedeki sonraki modele geçerek dener */
async function aiGen(kind,parts){
  /* Misafirler yapay zekayı kullanamaz (ücretsiz kota); hesap oluşturunca açılır */
  if(typeof isGuest==='function'&&isGuest())throw Object.assign(new Error('Misafir'),{code:'y/guest'});
  for(;;){
    try{return await (await aiModel(kind)).generateContent(parts)}
    catch(e){
      const st=aiStatus(e);
      if((st===404||(st===400&&/model/i.test(String(e&&e.message))))&&aiModelIx<AI_MODELS.length-1){aiModelIx++;aiModelP={};continue}
      throw e;
    }
  }
}

/* Tahmin: {items:[{n,miktar,kcal,p,c,f}], not}. Değerler temizlenir ve sınırlanır. */
async function aiEstimate(text,imageB64){
  const parts=[];
  if(imageB64)parts.push({inlineData:{mimeType:'image/jpeg',data:imageB64}});
  parts.push({text:text||'Fotoğraftaki yiyecekleri ve içecekleri tahmin et.'});
  const r=await aiGen('food',parts);
  const j=JSON.parse(r.response.text());
  const num=v=>Math.min(5000,Math.max(0,Math.round(Number(v)||0)));
  return {
    not:String(j.not||'').slice(0,300),
    items:(Array.isArray(j.items)?j.items:[]).slice(0,15).map(i=>({n:String(i.n||'Yiyecek').slice(0,60),miktar:String(i.miktar||'').slice(0,40),kcal:num(i.kcal),p:num(i.p),c:num(i.c),f:num(i.f)}))
  };
}

/* Besin etiketi fotoğrafından 100 g/ml değerleri: {ad, birim, kcal, p, c, f, paket, not} ya da okunamazsa {not} */
async function aiLabel(imageB64){
  const r=await aiGen('label',[{inlineData:{mimeType:'image/jpeg',data:imageB64}},{text:'Bu paketin besin değerleri tablosunu oku.'}]);
  const j=JSON.parse(r.response.text());
  const num=(v,max)=>{const n=Number(v);return isNaN(n)?0:Math.min(max,Math.max(0,Math.round(n*10)/10))};
  const o={not:String(j.not||'').slice(0,200)};
  if(!j.bulundu||!(Number(j.kcal)>0||Number(j.p)>0))return o;
  return Object.assign(o,{ad:String(j.ad||'').trim().slice(0,50),birim:j.birim==='ml'?'ml':'g',kcal:num(j.kcal,900),p:num(j.p,100),c:num(j.c,100),f:num(j.f,100),paket:num(j.paket,5000)});
}

function aiStatus(e){const m=String(e&&e.message||'').match(/\[(\d{3})/);return m?+m[1]:0}
function aiErrMsg(e){
  if(e&&e.code==='y/guest')return 'Yapay zeka için hesap gerekiyor. Hesap ekranından ücretsiz hesap oluşturabilirsin; verilerin korunur.';
  const msg=String(e&&e.message||e||''),code=String(e&&e.code||''),st=aiStatus(e);
  const detail=' (Ayrıntı: '+(code?code+' ':'')+(st?st+' ':'')+msg.replace(/https?:\/\/\S+/g,'').replace(/\s+/g,' ').slice(0,140).trim()+')';
  let t;
  if(/app.?check|appCheck/i.test(msg+code))t='Uygulama doğrulaması (App Check) başarısız oldu. Sayfayı yenileyip tekrar dene; sürerse sorunu bildir.';
  else if(/api-not-enabled|SERVICE_DISABLED|has not been used|is disabled/i.test(msg+code))t='Yapay zeka henüz açılmamış. Uygulamanın sahibi Firebase\'de yapay zeka özelliğini açmalı.';
  else if(st===403||/PERMISSION_DENIED|referer|API_KEY/i.test(msg))t='Yapay zeka isteği reddedildi (izin ya da API anahtarı kısıtlaması).';
  else if(st===429||/quota|RESOURCE_EXHAUSTED/i.test(msg))t='Yapay zekanın ücretsiz kullanım sınırı şimdilik doldu. Biraz sonra tekrar dene ya da elle gir.';
  else if(st===404)t='Yapay zeka modeli bulunamadı.';
  else if(st===400)t='Yapay zeka isteği kabul etmedi.';
  else if(st>=500)t='Yapay zeka servisi şu an yanıt vermiyor. Biraz sonra tekrar dene.';
  else if(!navigator.onLine||/Failed to fetch|NetworkError|Load failed|dynamically imported|import/i.test(msg))t='Yapay zekaya ulaşılamadı. İnternet bağlantını kontrol et.';
  else t='Tahmin yapılamadı. Tekrar dene ya da elle gir.';
  return t+detail;
}

/* Fotoğrafı en fazla 1024 px JPEG'e küçültür, base64 döner. */
function fileToJpegB64(file,max=1024){
  return new Promise((res,rej)=>{
    const img=new Image(),url=URL.createObjectURL(file);
    img.onload=()=>{
      const k=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement('canvas');
      c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k));
      c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg',0.82).split(',')[1]);
    };
    img.onerror=()=>{URL.revokeObjectURL(url);rej(new Error('Fotoğraf okunamadı'))};
    img.src=url;
  });
}

/* Programı kullanıcının notuna göre düzenletir. a: cevaplar, P: {workouts, days}. Döner: {prog, not} ya da null. */
async function aiProgram(a,P,note){
  const ids=Object.keys(P.workouts);
  const info={hedef:{yag:'yağ yakmak',kas:'kas yapmak',guc:'güçlenmek',saglik:'genel sağlık'}[a.goal],
    seviye:['yeni başlayan','1 yıldan az','1 yıldan fazla'][a.lv],haftada_gun:ids.length,
    ekipman:{g:'spor salonu',d:'evde dambıl',b:'ekipmansız, evde'}[a.eq],sure_dk:a.dur,
    agri:(a.inj||[]).length?a.inj.join(', '):'yok'};
  const prog=ids.map(id=>({n:P.workouts[id].n,s:P.workouts[id].s,x:P.workouts[id].x.map(e=>({ad:e[0],set:e[1],tekrar:e[2]}))}));
  const r=await aiGen('prog',[{text:'Kullanıcı: '+JSON.stringify(info)+'\nProgram: '+JSON.stringify({workouts:prog})+'\nİstek: '+String(note).slice(0,300)}]);
  const j=JSON.parse(r.response.text());
  const ws=(Array.isArray(j.workouts)?j.workouts:[]).slice(0,7).map(w=>({
    n:String(w&&w.n||'').trim().slice(0,30),s:String(w&&w.s||'').trim().slice(0,30),
    x:(Array.isArray(w&&w.x)?w.x:[]).slice(0,12).filter(e=>e&&String(e.ad||'').trim()).map(e=>[String(e.ad).trim().slice(0,40),Math.min(10,Math.max(1,Math.round(+e.set||3))),String(e.tekrar||'').trim().slice(0,20)])
  })).filter(w=>w.n&&w.x.length);
  if(!ws.length)return null;
  /* Antrenman günleri aynı kalır; antrenmanlar sırayla dağıtılır */
  const workouts={},days={},tdays=[1,2,3,4,5,6,0].filter(d=>P.days[d]);
  ws.forEach((w,i)=>{workouts['P'+(i+1)]=w});
  for(const d of [0,1,2,3,4,5,6])days[d]='';
  tdays.forEach((d,i)=>{days[d]='P'+(i%ws.length+1)});
  return {prog:{workouts,days},not:String(j.not||'').slice(0,300)};
}

/* Haftalık yemek planı. info: hedefler, günler, tercihler (hafta.js hazırlar).
   Döner: {g:[[{o,n,i,kcal,p,c,f}] ×7], l:[{n,bs,m,g}], not} ya da plan yoksa null. Değerler temizlenir ve sınırlanır. */
async function aiHafta(info){
  const r=await aiGen('hafta',[{text:'Kullanıcı bilgileri: '+JSON.stringify(info)}]);
  const j=JSON.parse(r.response.text());
  const num=v=>Math.min(3000,Math.max(0,Math.round(Number(v)||0)));
  const str=(v,n)=>String(v==null?'':v).replace(/\s+/g,' ').trim().slice(0,n);
  const g=(Array.isArray(j.gunler)?j.gunler:[]).slice(0,7).map(d=>(Array.isArray(d&&d.ogunler)?d.ogunler:[]).slice(0,6)
    .filter(m=>m&&str(m.n,60)).map(m=>Object.assign(m.disarida===true?{x:1}:{},{o:str(m.ogun,20)||'Öğün',n:str(m.n,60),i:str(m.i,160),kcal:num(m.kcal),p:num(m.p),c:num(m.c),f:num(m.f)})));
  if(g.length<7||g.some(d=>!d.length))return null;
  const G=HAFTA_GRUP;
  const l=(Array.isArray(j.liste)?j.liste:[]).slice(0,60).filter(x=>x&&str(x.n,50))
    .map(x=>({n:str(x.n,50),bs:str(x.bs,50),m:str(x.m,30),g:G.includes(x.g)?x.g:'Diğer'}));
  return {g,l,not:str(j.not,300)};
}
const HAFTA_GRUP=['Et ve balık','Süt ve yumurta','Sebze ve meyve','Ekmek ve tahıl','Bakliyat ve kuruyemiş','Diğer'];
