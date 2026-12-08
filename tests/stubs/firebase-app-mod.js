export function getApps(){return window.__aiApps||(window.__aiApps=[])}
export function initializeApp(cfg,name){const a={name,options:cfg};getApps().push(a);return a}
