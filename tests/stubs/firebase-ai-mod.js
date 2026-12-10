export class GoogleAIBackend{}
export function getAI(app,opts){return {app,opts}}
export function getGenerativeModel(ai,opts){
  window.__aiOpts=opts;
  return {async generateContent(parts){
    (window.__aiCalls=window.__aiCalls||[]).push(parts);
    const m=window.__aiMode||'ok';
    if(m==='disabled')throw Object.assign(new Error('Firebase AI: The Firebase AI Logic API is not enabled'),{code:'AI/api-not-enabled'});
    if(m==='quota')throw new Error('[429 RESOURCE_EXHAUSTED] quota');
    if(m==='nomodel'&&opts.model==='gemini-3.6-flash')throw Object.assign(new Error('AI: Error fetching from https://x/v1beta/models/gemini-3.6-flash:generateContent: [404 ] models/gemini-3.6-flash is not found'),{code:'AI/fetch-error'});
    if(m==='bad')throw Object.assign(new Error('AI: Error fetching from https://x: [400 ] Invalid JSON payload'),{code:'AI/fetch-error'});
    window.__aiUsedModel=opts.model;
    if(/deneyimli bir diyetisyensin/.test(opts.systemInstruction||'')){
      const og=[['Kahvaltı','Yumurta ve peynir','3 yumurta, 50 g mladi sir, domates',450,35,10,28],['Öğle','Tavuk ve pirinç','150 g piletina, 80 g riža, salata',650,50,70,12],['Ara öğün','Yoğurt ve yulaf','200 g jogurt, 40 g zob',300,15,40,6],['Akşam','Kıymalı fasulye','120 g junetina, 150 g grah, somun',800,50,80,25]];
      const gunler=[0,1,2,3,4,5,6].map(d=>({ogunler:og.map(([ogun,n,i,kcal,p,c,f])=>({ogun,disarida:ogun==='Öğle',n:n+(d?' '+(d+1):''),i,kcal,p,c,f}))}));
      return {response:{text:()=>JSON.stringify(window.__aiHafta||{gunler,liste:[{n:'Tavuk göğsü',bs:'Pileća prsa',m:'1,1 kg',g:'Et ve balık'},{n:'Yumurta',bs:'Jaja',m:'21 adet',g:'Süt ve yumurta'},{n:'Pirinç',bs:'Riža',m:'600 g',g:'Ekmek ve tahıl'},{n:'Kuru fasulye',bs:'Grah',m:'1 kg',g:'Garip grup'}],not:'Antrenman günlerinde pirinç biraz fazla.'})}};
    }
    if(/besin değerleri tablosunu okuyan/.test(opts.systemInstruction||''))return {response:{text:()=>JSON.stringify(window.__aiLabel||{bulundu:true,ad:'Protein Shake Vanilla',birim:'ml',kcal:60,p:10,c:4.5,f:0.4,paket:500,not:''})}};
    return {response:{text:()=>JSON.stringify({items:[{n:'Ćevapi',miktar:'5 adet',kcal:420,p:28,c:4,f:32},{n:'Somun',miktar:'yarım',kcal:300,p:9,c:60,f:2}],not:'Somun boyutu belirsiz.'})}};
  }};
}
