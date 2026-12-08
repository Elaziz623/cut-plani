export class ReCaptchaEnterpriseProvider{constructor(k){this.k=k}}
export function initializeAppCheck(app,o){window.__appCheck={app:app.name,key:o.provider.k,auto:o.isTokenAutoRefreshEnabled}}
