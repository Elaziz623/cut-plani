// Testler için sahte Firebase (compat API'nin uygulamada kullanılan kısmı).
// Durum: window.__TEST__ = { user: {uid,email,emailVerified,password}, docs: {path: data} }
(function () {
  const T = window.__TEST__ || {};
  // Çıkışta uygulama önbelleği silip sayfayı yeniler; yenilemeden sonra durum sessionStorage'dan geri gelir.
  let after = null;
  try { after = JSON.parse(sessionStorage.getItem('__fbstub') || 'null'); } catch (e) {}
  const docs = after ? after.docs : Object.assign({}, T.docs || {});
  const listeners = {};           // path -> [cb]
  const authCbs = [];
  const calls = after ? after.calls : { resetMails: [], verifyMails: 0, deleted: [] };
  if (after) calls.reloaded = (calls.reloaded || 0) + 1;
  window.__fb = { docs, calls };

  const known = { 'recep@test.com': { password: 'dogru123', uid: 'u-recep', emailVerified: true } };
  let current = null;

  function makeUser(u) {
    return {
      uid: u.uid, email: u.email || null, emailVerified: !!u.emailVerified, isAnonymous: !!u.isAnonymous,
      async reload() { if (this.email) this.emailVerified = !!known[this.email].emailVerified; },
      async linkWithCredential(c) {
        if (!this.isAnonymous) throw { code: 'auth/provider-already-linked' };
        if (known[c.email]) throw { code: 'auth/email-already-in-use' };
        known[c.email] = { password: c.password, uid: this.uid, emailVerified: false };
        this.email = c.email; this.isAnonymous = false; calls.linked = c.email; return { user: this };
      },
      async getIdToken() { return 'token'; },
      async sendEmailVerification() { calls.verifyMails++; },
      async reauthenticateWithCredential(c) {
        if (c.password !== known[this.email].password) throw { code: 'auth/invalid-credential' };
      },
      async delete() { if (this.email) delete known[this.email]; calls.deleted.push(this.uid); setUser(null); }
    };
  }
  function setUser(u) { current = u; authApi.currentUser = u; setTimeout(() => authCbs.forEach(cb => cb(u)), 0); }

  if (T.user && !(after && after.out)) {
    if (!T.user.isAnonymous) known[T.user.email] = { password: T.user.password || 'dogru123', uid: T.user.uid, emailVerified: !!T.user.emailVerified };
    current = makeUser(Object.assign({}, T.user));
  }

  const authApi = {
    currentUser: current, languageCode: null,
    onAuthStateChanged(cb) { authCbs.push(cb); setTimeout(() => cb(current), 0); return () => {}; },
    async signInWithEmailAndPassword(email, pw) {
      const k = known[email];
      if (!k || k.password !== pw) throw { code: 'auth/invalid-credential' };
      const u = makeUser({ uid: k.uid, email, emailVerified: k.emailVerified }); setUser(u); return { user: u };
    },
    async createUserWithEmailAndPassword(email, pw) {
      if (known[email]) throw { code: 'auth/email-already-in-use' };
      if (!pw || pw.length < 6) throw { code: 'auth/weak-password' };
      known[email] = { password: pw, uid: 'u-' + Object.keys(known).length, emailVerified: false };
      const u = makeUser({ uid: known[email].uid, email, emailVerified: false }); setUser(u); return { user: u };
    },
    async signInAnonymously() {
      if (T.noAnon) throw { code: 'auth/operation-not-allowed' };
      const u = makeUser({ uid: 'g-' + Date.now(), isAnonymous: true }); setUser(u); return { user: u };
    },
    async sendPasswordResetEmail(email) { calls.resetMails.push(email); },
    async signOut() { setUser(null); }
  };
  window.__verifyEmail = email => { known[email].emailVerified = true; };

  const DEL = { __del: true };     // FieldValue.delete()
  const clone = v => v === undefined ? v : JSON.parse(JSON.stringify(v, (k, x) => x === DEL ? undefined : x));
  function merge(cur, data) {     // set(..., {merge:true}): iç içe nesneler alan alan birleşir
    const out = Object.assign({}, cur || {});
    for (const [k, v] of Object.entries(data)) {
      if (v === DEL) delete out[k];
      else if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = merge(out[k] && typeof out[k] === 'object' ? out[k] : {}, v);
      else out[k] = clone(v);
    }
    return out;
  }
  const parentOf = p => p.slice(0, p.lastIndexOf('/'));
  function write(path, data, o) {
    if (T.failWrites) throw { code: 'permission-denied' };
    for (const v of Object.values(data)) if (v === DEL && !(o && o.merge)) throw new Error('delete() sadece merge ile');
    docs[path] = o && o.merge ? merge(docs[path], data) : clone(data);
    calls.writes = (calls.writes || 0) + 1;
  }
  const docSnap = path => ({ id: path.split('/').pop(), exists: !!docs[path], data: () => clone(docs[path]), ref: docRef(path), metadata: { fromCache: false, hasPendingWrites: false } });
  const colSnap = path => {
    const list = Object.keys(docs).filter(k => parentOf(k) === path).sort().map(docSnap);
    return { docs: list, size: list.length, empty: !list.length, forEach: f => list.forEach(f), metadata: { fromCache: false, hasPendingWrites: false } };
  };

  function docRef(path) {
    return {
      path, id: path.split('/').pop(),
      collection(name) { return colRef(path + '/' + name); },
      onSnapshot(opts, cb) {
        if (typeof opts === 'function') cb = opts;
        (listeners[path] = listeners[path] || []).push(cb);
        setTimeout(() => emit(path), 0);
        return () => { listeners[path] = (listeners[path] || []).filter(f => f !== cb); };
      },
      async get() { return docSnap(path); },
      async set(data, o) { write(path, data, o); emit(path); },
      async delete() { delete docs[path]; calls.deleted.push(path); emit(path); }
    };
  }
  let autoId = 0;
  function colRef(path) {
    return {
      path,
      doc(id) { return docRef(path + '/' + id); },
      async get() { return colSnap(path); },
      onSnapshot(opts, cb) {
        if (typeof opts === 'function') cb = opts;
        const key = 'col:' + path;
        (listeners[key] = listeners[key] || []).push(cb);
        setTimeout(() => cb(colSnap(path)), 0);
        return () => { listeners[key] = (listeners[key] || []).filter(f => f !== cb); };
      },
      async add(data) {
        if (T.failWrites) throw { code: 'permission-denied' };
        const id = 'id' + (++autoId); docs[path + '/' + id] = data; return docRef(path + '/' + id);
      }
    };
  }
  function emit(path) {
    const snap = docSnap(path);
    (listeners[path] || []).forEach(cb => cb(snap));
    const col = parentOf(path);
    (listeners['col:' + col] || []).forEach(cb => cb(colSnap(col)));
  }
  // Testler için: başka bir cihazın yazması (emit=false: değişiklik bu cihaza henüz ulaşmamış)
  window.__fb.put = (path, data, merge, emitNow = true) => { docs[path] = merge ? merge_(docs[path], data) : clone(data); if (emitNow) emit(path); };
  const merge_ = (a, b) => merge(a, b);
  function batch() {
    const ops = [];
    return {
      set(ref, data, o) { ops.push(() => write(ref.path, data, o)); ops.push(ref.path); return this; },
      async commit() {
        if (T.failWrites) throw { code: 'permission-denied' };
        const paths = [];
        for (const op of ops) if (typeof op === 'function') op(); else paths.push(op);
        calls.batches = (calls.batches || 0) + 1;
        [...new Set(paths)].forEach(emit);
      }
    };
  }

  let terminated = false;
  const fsApi = {
    enablePersistence: async () => {}, collection: name => colRef(name), batch,
    async waitForPendingWrites() { if (T.pendingForever) await new Promise(() => {}); },
    async terminate() { terminated = true; calls.terminated = true; },
    async clearPersistence() {
      if (!terminated) throw { code: 'failed-precondition' };
      calls.cleared = (calls.cleared || 0) + 1;
      sessionStorage.setItem('__fbstub', JSON.stringify({ docs, calls, out: !current }));
    }
  };
  const auth = () => authApi;
  auth.EmailAuthProvider = { credential: (email, password) => ({ email, password }) };
  const firestore = () => fsApi;
  firestore.FieldValue = { delete: () => DEL };
  window.firebase = { initializeApp() {}, auth, firestore };
})();
