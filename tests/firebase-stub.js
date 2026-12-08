// Testler için sahte Firebase (compat API'nin uygulamada kullanılan kısmı).
// Durum: window.__TEST__ = { user: {uid,email,emailVerified,password}, docs: {path: data} }
(function () {
  const T = window.__TEST__ || {};
  const docs = Object.assign({}, T.docs || {});
  const listeners = {};           // path -> [cb]
  const authCbs = [];
  const calls = { resetMails: [], verifyMails: 0, deleted: [] };
  window.__fb = { docs, calls };

  const known = { 'recep@test.com': { password: 'dogru123', uid: 'u-recep', emailVerified: true } };
  let current = null;

  function makeUser(u) {
    return {
      uid: u.uid, email: u.email, emailVerified: !!u.emailVerified,
      async reload() { this.emailVerified = !!known[this.email].emailVerified; },
      async getIdToken() { return 'token'; },
      async sendEmailVerification() { calls.verifyMails++; },
      async reauthenticateWithCredential(c) {
        if (c.password !== known[this.email].password) throw { code: 'auth/invalid-credential' };
      },
      async delete() { delete known[this.email]; calls.deleted.push(this.uid); setUser(null); }
    };
  }
  function setUser(u) { current = u; authApi.currentUser = u; setTimeout(() => authCbs.forEach(cb => cb(u)), 0); }

  if (T.user) {
    known[T.user.email] = { password: T.user.password || 'dogru123', uid: T.user.uid, emailVerified: !!T.user.emailVerified };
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
    async sendPasswordResetEmail(email) { calls.resetMails.push(email); },
    async signOut() { setUser(null); }
  };
  window.__verifyEmail = email => { known[email].emailVerified = true; };

  function docRef(path) {
    return {
      path,
      collection(name) { return colRef(path + '/' + name); },
      onSnapshot(opts, cb) {
        (listeners[path] = listeners[path] || []).push(cb);
        setTimeout(() => emit(path), 0);
        return () => { listeners[path] = (listeners[path] || []).filter(f => f !== cb); };
      },
      async get() { const d = docs[path]; return { exists: !!d, data: () => d }; },
      async set(data, o) { docs[path] = o && o.merge ? Object.assign({}, docs[path] || {}, data) : data; emit(path); },
      async delete() { delete docs[path]; calls.deleted.push(path); emit(path); }
    };
  }
  let autoId = 0;
  function colRef(path) {
    return {
      doc(id) { return docRef(path + '/' + id); },
      async add(data) {
        if (T.failWrites) throw { code: 'permission-denied' };
        const id = 'id' + (++autoId); docs[path + '/' + id] = data; return docRef(path + '/' + id);
      }
    };
  }
  function emit(path) {
    const d = docs[path];
    const snap = { exists: !!d, data: () => d, metadata: { fromCache: false, hasPendingWrites: false } };
    (listeners[path] || []).forEach(cb => cb(snap));
  }

  const fsApi = { enablePersistence: async () => {}, collection: name => colRef(name) };
  const auth = () => authApi;
  auth.EmailAuthProvider = { credential: (email, password) => ({ email, password }) };
  window.firebase = { initializeApp() {}, auth, firestore: () => fsApi };
})();
