/* Verbindung zu Firebase: Anmeldung und Daten. Die App selbst steht in index.html. */
window.BZ = (() => {
  const FB = 'https://www.gstatic.com/firebasejs/13.5.1/', BASE = ['haushalte', 'unser'];
  let fs, au, store, auth, user = null, fertig, gesperrt = false, install = null;
  const da = new Promise(r => fertig = r);
  const merk = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v) } catch { return null } };

  /* ---------- Anmeldeseite ---------- */
  const box = document.createElement('div');
  box.id = 'bz-tor';
  box.innerHTML = `<style>#bz-tor{position:fixed;inset:0;z-index:50;display:grid;place-items:center;padding:24px;background:var(--bg);text-align:center;overflow:auto}#bz-tor>div{display:grid;gap:18px;justify-items:center;max-width:360px}#bz-tor img{width:112px;height:112px;border-radius:28px;box-shadow:var(--up)}#bz-tor .btn{min-height:52px;padding:10px 26px;border-radius:26px}#bz-tor button:disabled{opacity:.6}</style><div><img src="icon-192.png" alt=""><h1>Bürozettel</h1><p id="bz-t" role="status"></p><button type="button" class="btn p" id="bz-b" hidden>Mit Google anmelden</button></div>`;
  const el = id => box.querySelector('#' + id);
  function tor(text, knopf) {
    if (text) document.querySelectorAll('dialog[open]').forEach(d => d.close());
    box.hidden = !text; el('bz-t').textContent = text || ''; el('bz-b').hidden = !knopf; el('bz-b').textContent = knopf || '';
  }
  el('bz-b').onclick = async () => {
    const b = el('bz-b'), mail = merk('bz-mail'); b.disabled = true;
    try {
      const p = new au.GoogleAuthProvider();
      p.setCustomParameters(mail && !user ? { login_hint: mail } : { prompt: 'select_account' });
      if (user) { user = null; await au.signOut(auth) }
      await au.signInWithPopup(auth, p);
    } catch (e) {
      const c = String(e?.code || e?.message || e);
      if (!auth.currentUser && !c.includes('cancelled-popup')) tor(c.includes('popup-closed') ? 'Das Google-Fenster ging zu, bevor die Anmeldung fertig war. Tippe noch einmal und warte, bis es sich von selbst schließt.'
        : c.includes('popup-blocked') ? 'Dein Browser hat das Anmeldefenster blockiert. Erlaube es und versuche es noch einmal.'
        : c.includes('network') ? 'Keine Verbindung. Prüfe dein Netz und versuche es noch einmal.'
        : c.includes('unauthorized-domain') ? 'Diese Adresse ist in Firebase noch nicht freigegeben: Authentication, Einstellungen, Autorisierte Domains.'
        : c.includes('operation-not-allowed') || c.includes('configuration-not-found') ? 'Die Google-Anmeldung ist in Firebase noch nicht eingeschaltet.'
        : 'Die Anmeldung hat nicht geklappt. Versuche es noch einmal. (' + c.replace('auth/', '').slice(0, 60) + ')', 'Mit Google anmelden');
    } finally { b.disabled = false }
  };

  /* ---------- Start ---------- */
  async function laden() {
    for (;;) {
      try { return await Promise.all(['app', 'auth', 'firestore'].map(n => import(FB + 'firebase-' + n + '.js'))) }
      catch { await new Promise(r => { const t = setTimeout(r, 10000); addEventListener('online', () => { clearTimeout(t); r() }, { once: true }) }) }
    }
  }
  async function start() {
    const [app, a, f] = await laden(); au = a; fs = f;
    const A = app.initializeApp(window.BZ_CONFIG);
    /* Kopie im Gerät, damit die Fristen auch ohne Netz zu lesen sind */
    try { store = fs.initializeFirestore(A, { ignoreUndefinedProperties: true, localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) }) }
    catch { store = fs.getFirestore(A) }
    auth = au.getAuth(A); auth.languageCode = 'de';
    au.onAuthStateChanged(auth, u => {
      const vorher = user; user = u;
      if (!u) { if (!gesperrt) tor('Melde dich an, um eure Fristen zu sehen.', 'Mit Google anmelden'); return }
      if (gesperrt || (vorher && vorher.uid !== u.uid)) return location.reload();
      merk('bz-mail', u.email || ''); tor(''); fertig();
    });
  }
  const zu = () => { gesperrt = true; tor(`${user?.email || 'Dieses Konto'} hat keinen Zugriff. Prüfe, ob es das richtige Konto ist und ob die Adresse in den Firestore-Regeln steht.`, 'Anderes Konto wählen') };
  /* Vor dem Aussperren mit frischem Ausweis nachfragen. true: darf, false: darf nicht, null: unklar */
  let frage = null;
  const darf = () => frage ||= (async () => {
    for (let n = 0; n < 4; n++) {
      if (!user) return null;
      try { await user.getIdToken(true); await fs.getDocFromServer(pfad('einstellungen/namen')); return true }
      catch (e) { if (e?.code !== 'permission-denied') return null }
      await new Promise(r => setTimeout(r, 1000 * (n + 1)));
    }
    return user ? false : null;
  })().finally(() => setTimeout(() => frage = null, 500));

  /* ---------- Daten: gleiche Form wie in der Claude-Version ---------- */
  const pfad = p => fs.doc(store, ...BASE, ...p.split('/'));
  /* Ohne Netz nicht speichern: sonst sähe es gespeichert aus, obwohl es noch niemand anderes hat */
  const schreib = f => async (...a) => { if (!navigator.onLine) throw { code: 'unavailable' }; return f(...a) };
  function horch(ziel, form, ok, no) {
    let ab = null, aus = false, mal = 0;
    const los = () => { if (!aus) ab = fs.onSnapshot(ziel(), { includeMetadataChanges: true }, s => { if (!s.metadata.fromCache) mal = 0; ok(form(s)) }, async e => {
      if (e?.code !== 'permission-denied') return no?.(e);
      const j = await darf(); if (aus || !user) return;
      if (j === false) { zu(); return no?.(e) }
      if (++mal > 5) return no?.(e);
      setTimeout(los, j ? 200 : 5000);
    }) };
    los(); return () => { aus = true; ab?.() };
  }
  const meta = s => ({ fromCache: s.metadata.fromCache }), eins = d => ({ id: d.id, exists: d.exists(), data: () => d.data(), metadata: meta(d) });
  const db = {
    doc: p => ({ set: schreib(d => fs.setDoc(pfad(p), d)), delete: schreib(() => fs.deleteDoc(pfad(p))), onSnapshot: (ok, no) => horch(() => pfad(p), eins, ok, no) }),
    collection: c => ({ onSnapshot: (ok, no) => horch(() => fs.collection(store, ...BASE, c), s => ({ metadata: meta(s), docs: s.docs.map(eins) }), ok, no) })
  };
  const downloads = { save: async ({ filename, data }) => {
    const u = URL.createObjectURL(new Blob([data], { type: 'text/calendar;charset=utf-8' })), a = document.createElement('a');
    a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  } };

  /* ---------- Abmelden und Installieren ---------- */
  async function abmelden() {
    gesperrt = true; await au.signOut(auth);
    try { await fs.terminate(store); await fs.clearIndexedDbPersistence(store) } catch { }
    location.reload();
  }
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); install = e });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });

  document.body.append(box); tor('Einen Moment …'); start();
  return {
    use: async n => { if (n === 'db') { await da; return db } return n === 'downloads' ? downloads : null },
    abmelden, get mail() { return user?.email || '' }, get installierbar() { return !!install },
    installieren: async () => { const i = install; install = null; await i?.prompt() }
  };
})();
