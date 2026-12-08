'use strict';
/* Yapay zeka: yemek tahmini (Firebase AI Logic + Gemini Developer API, ücretsiz katman).
   Modüler Firebase SDK'sı yalnızca ilk kullanımda yüklenir; giriş/veri için kullanılan compat SDK'dan bağımsızdır.
   Model adı değişirse sadece AI_MODEL'i güncelle. */
const AI_SDK='https://www.gstatic.com/firebasejs/13.3.0/';
const AI_MODEL='gemini-3.6-flash';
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

let aiModelP=null;
function aiModel(){
  if(!aiModelP)aiModelP=(async()=>{
    const [fbApp,fbAi]=await Promise.all([import(AI_SDK+'firebase-app.js'),import(AI_SDK+'firebase-ai.js')]);
    const app=fbApp.getApps().find(a=>a.name==='y-ai')||fbApp.initializeApp(FIREBASE_CONFIG,'y-ai');
    return fbAi.getGenerativeModel(fbAi.getAI(app,{backend:new fbAi.GoogleAIBackend()}),{
      model:AI_MODEL,systemInstruction:AI_SYS,
      generationConfig:{responseMimeType:'application/json',responseJsonSchema:AI_SCHEMA,temperature:0.2}
    });
  })().catch(e=>{aiModelP=null;throw e});
  return aiModelP;
}

/* Tahmin: {items:[{n,miktar,kcal,p,c,f}], not}. Değerler temizlenir ve sınırlanır. */
async function aiEstimate(text,imageB64){
  const parts=[];
  if(imageB64)parts.push({inlineData:{mimeType:'image/jpeg',data:imageB64}});
  parts.push({text:text||'Fotoğraftaki yiyecekleri ve içecekleri tahmin et.'});
  const r=await (await aiModel()).generateContent(parts);
  const j=JSON.parse(r.response.text());
  const num=v=>Math.min(5000,Math.max(0,Math.round(Number(v)||0)));
  return {
    not:String(j.not||'').slice(0,300),
    items:(Array.isArray(j.items)?j.items:[]).slice(0,15).map(i=>({n:String(i.n||'Yiyecek').slice(0,60),miktar:String(i.miktar||'').slice(0,40),kcal:num(i.kcal),p:num(i.p),c:num(i.c),f:num(i.f)}))
  };
}

function aiErrMsg(e){
  const s=String(e&&(e.code||'')+' '+(e.message||'')||e);
  if(/api-not-enabled|not.?enabled|SERVICE_DISABLED|PERMISSION_DENIED|403/i.test(s))return 'Yapay zeka henüz açılmamış. Uygulamanın sahibi Firebase\'de yapay zeka özelliğini açmalı.';
  if(/quota|429|RESOURCE_EXHAUSTED/i.test(s))return 'Yapay zekanın ücretsiz kullanım sınırı şimdilik doldu. Biraz sonra tekrar dene ya da elle gir.';
  if(/fetch|network|import|load/i.test(s))return 'Yapay zekaya ulaşılamadı. İnternet bağlantını kontrol et.';
  return 'Tahmin yapılamadı. Tekrar dene ya da elle gir.';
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
