export class GoogleAIBackend{}
export function getAI(app,opts){return {app,opts}}
export function getGenerativeModel(ai,opts){
  window.__aiOpts=opts;
  return {async generateContent(parts){
    (window.__aiCalls=window.__aiCalls||[]).push(parts);
    const m=window.__aiMode||'ok';
    if(m==='disabled')throw Object.assign(new Error('Firebase AI: The Firebase AI Logic API is not enabled'),{code:'AI/api-not-enabled'});
    if(m==='quota')throw new Error('[429 RESOURCE_EXHAUSTED] quota');
    return {response:{text:()=>JSON.stringify({items:[{n:'Ćevapi',miktar:'5 adet',kcal:420,p:28,c:4,f:32},{n:'Somun',miktar:'yarım',kcal:300,p:9,c:60,f:2}],not:'Somun boyutu belirsiz.'})}};
  }};
}
