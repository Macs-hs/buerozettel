/* Verbindung zu Firebase (Anmeldung und Daten) zu Google Drive (Anhänge) und Google Kalender (Fristen). Die App selbst steht in index.html. */
window.BZ = (() => {
  const FB = 'https://www.gstatic.com/firebasejs/13.5.1/', BASE = ['haushalte', 'unser'];
  let fs, au, ap, store, auth, user = null, fertig, gesperrt = false, install = null;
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
    const [app, a, f] = await laden(); ap = app; au = a; fs = f;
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
  const downloads = { save: async ({ filename, data, type }) => {
    const u = URL.createObjectURL(new Blob([data], { type: type || 'text/calendar;charset=utf-8' })), a = document.createElement('a');
    a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  } };

  /* ---------- Google-Dienste ----------
     Das Konto für Drive und Kalender darf ein anderes sein als das der Anmeldung. Darum läuft die Erlaubnis über eine
     zweite, kurzlebige Anmeldung, die die eigentliche nicht berührt. Sie gilt etwa eine Stunde und nur in diesem Fenster.
     Ist in config.js eine Cloudflare-Verbindung eingetragen, bleibt die Erlaubnis dauerhaft: Verschlüsselt liegt sie dann
     unter zugang/, und nur der Worker kann daraus kurze Zugänge machen. */
  const SERVER = String(window.BZ_SERVER || '').trim().replace(/\/+$/, '');
  async function server(weg, daten) {
    let a; try { a = await fetch(SERVER + weg, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await user.getIdToken() }, body: JSON.stringify(daten) }) } catch { throw fehler('netz') }
    const j = await a.json().catch(() => ({})); if (!a.ok) throw fehler(j.f || 'server-' + a.status); return j;
  }
  const API = 'https://www.googleapis.com/', ORDNER = 'application/vnd.google-apps.folder';
  const fehler = (code, message = '') => Object.assign(new Error(message || code), { code }), warte = ms => new Promise(r => setTimeout(r, ms));
  let zweit = null;
  /* platz: eigener Merkplatz je Konto. ablegen: vergisst den dauerhaften Zugang in der Datenbank */
  function verbindung(kennung, rechte, platz = '', ablegen = () => zugangSetzen(kennung, null)) {
    const key = 'bz-' + kennung + platz, sitz = v => { try { return v === undefined ? JSON.parse(sessionStorage.getItem(key)) : v ? sessionStorage.setItem(key, JSON.stringify(v)) : sessionStorage.removeItem(key) } catch { return null } };
    let pass = sitz() || null, fest = null, holt = null;
    const gilt = () => !!pass && pass.bis > Date.now();
    const holen = () => holt ||= (async () => {
      const c = fest.c; try { const j = await server('/token', { c }); if (fest?.c !== c) return; pass = { t: j.t, mail: j.mail, bis: Date.now() + (j.sek - 300) * 1000 }; sitz(pass) }
      catch (e) { if (!['weg', 'ungueltig'].includes(e.code)) throw e; ablegen(true).catch(() => { }); v.setz(null); throw fehler('neu-verbinden') }
    })().finally(() => holt = null);
    const v = {
      bereit: () => gilt() || !!fest, get mail() { return fest?.mail || pass?.mail || '' }, get fest() { return !!fest },
      /* Dauerhaften Zugang übernehmen oder vergessen */
      setz(z) { if (z?.c === fest?.c) return false; if (fest || (z && pass?.mail !== z.mail)) v.trennen(); fest = z || null; return true },
      async loesen() { const z = fest; v.setz(null); v.trennen(); if (z) { await ablegen(); /* Google widerruft immer das ganze Konto: nur, wenn der andere Dienst es nicht auch nutzt */ if (![zugang.drive, ...kkListe(zugang)].some(q => q?.mail === z.mail)) await server('/trennen', { c: z.c }).catch(() => { }) } }, beimTrennen: () => { },
      trennen() { pass = null; sitz(null); v.beimTrennen() },
      async verbinden(anderes) {
        if (SERVER) { const j = await server('/start', { d: kennung, mail: merk(key + '-mail') || '', anderes: !!anderes }); location.assign(j.url); return new Promise(() => { }) }
        zweit ||= au.initializeAuth(ap.initializeApp(window.BZ_CONFIG, 'google'), { persistence: au.inMemoryPersistence, popupRedirectResolver: au.browserPopupRedirectResolver });
        zweit.languageCode = 'de';
        const p = new au.GoogleAuthProvider(), mail = merk(key + '-mail'); rechte.forEach(q => p.addScope('https://www.googleapis.com/auth/' + q));
        p.setCustomParameters(mail && !anderes ? { login_hint: mail } : { prompt: 'select_account' });
        const e = await au.signInWithPopup(zweit, p), t = au.GoogleAuthProvider.credentialFromResult(e)?.accessToken;
        if (!t) throw fehler('kein-zugriff');
        v.trennen(); pass = { t, mail: e.user.email || '', bis: Date.now() + 55 * 60000 }; sitz(pass); merk(key + '-mail', pass.mail);
        au.signOut(zweit).catch(() => { });
      },
      async ruf(url, o = {}) {
        for (let n = 0; ; n++) {
          if (!gilt()) { if (!fest) throw fehler('neu-verbinden'); await holen(); if (!gilt()) throw fehler('neu-verbinden') }
          let a; try { a = await fetch(url.startsWith('http') ? url : API + url, { ...o, headers: { Authorization: 'Bearer ' + pass.t, ...o.headers } }) } catch { throw fehler('netz') }
          if (a.ok) return a;
          const j = await a.json().catch(() => null), g = JSON.stringify(j?.error || '');
          if (a.status === 401) { v.trennen(); if (fest && n < 1) continue; throw fehler('neu-verbinden') }
          if (/accessNotConfigured|SERVICE_DISABLED/.test(g)) throw fehler('api-aus');
          if (/insufficientPermissions|insufficient authentication scopes|SCOPE_INSUFFICIENT/i.test(g)) { v.trennen(); throw fehler('kein-zugriff') }
          if (/storageQuotaExceeded/.test(g)) throw fehler('voll');
          if (n < 4 && (a.status === 429 || a.status >= 500 || /rateLimitExceeded/i.test(g))) { await warte(800 * 2 ** n); continue }
          throw fehler('google-' + a.status, j?.error?.message);
        }
      }
    };
    return v;
  }

  /* Dauerhafte Zugänge dieses Kontos. Sie sind verschlüsselt und nützen nur diesem Konto zusammen mit dem Worker */
  let zugang = {}, beiZugang = () => { }, zugangDa; const zugangBereit = new Promise(r => zugangDa = r);
  const zugangSetzen = (d, z) => { const n = { ...zugang }; if (z) n[d] = z; else delete n[d]; zugang = n; return db.doc('zugang/' + user.uid).set(n) };
  /* Kalender: beliebig viele Konten. Unter „kalender“ liegt noch das eine Konto aus der ersten Fassung */
  const kkListe = z => [...new Map([...(z.kalender ? [z.kalender] : []), ...(z.kalenderKonten || [])].map(q => [q.mail, q])).values()];
  const kkSetzen = l => { const n = { ...zugang, kalenderKonten: l }; delete n.kalender; zugang = n; return db.doc('zugang/' + user.uid).set(n) };
  /* Rückkehr von Google: Ergebnis steht hinter dem # und wird sofort aus der Adresse entfernt */
  const rueck = (() => {
    const m = /^#verbunden=([\w-]+)$/.exec(location.hash), KEY = 'bz-rueck'; let o = null;
    try {
      if (m) { o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))); sessionStorage.setItem(KEY, JSON.stringify(o)); history.replaceState(null, '', location.pathname) }
      else o = JSON.parse(sessionStorage.getItem(KEY));
    } catch { }
    return { o, weg: () => { try { sessionStorage.removeItem(KEY) } catch { } } };
  })();
  addEventListener('pageshow', e => { if (e.persisted) location.reload() });

  /* ---------- Google Drive ---------- */
  const DV = verbindung('drive', ['drive.file']), ruf = DV.ruf, ordner = new Map(); let konten = [];
  DV.beimTrennen = () => ordner.clear();
  const json = d => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
  /* Ordner werden an einem unsichtbaren Kennzeichen erkannt, nicht am Namen: Umbenennen und Verschieben in Drive schadet nicht */
  async function ordnerDa(key) {
    if (ordner.has(key)) return ordner.get(key);
    const q = `mimeType='${ORDNER}' and trashed=false and 'me' in owners and appProperties has { key='bz' and value='${key.replace(/[\\']/g, '')}' }`;
    const id = (await (await ruf('drive/v3/files?' + new URLSearchParams({ q, fields: 'files(id)', orderBy: 'createdTime', pageSize: '1' }))).json()).files?.[0]?.id;
    if (id) ordner.set(key, id); return id;
  }
  async function ordnerId([key, name], eltern) {
    const id = await ordnerDa(key) || (await (await ruf('drive/v3/files?fields=id', json({ name, mimeType: ORDNER, appProperties: { bz: key }, ...(eltern && { parents: [eltern] }) }))).json()).id;
    ordner.set(key, id); return id;
  }
  /* pfad: [[Kennzeichen, Name], ...] unterhalb von „Bürozettel“ */
  async function hochladen(datei, { name, pfad: weg }) {
    const los = async () => {
      let e = null; for (const o of [['wurzel', 'Bürozettel'], ...weg]) e = await ordnerId(o, e);
      const art = datei.type || 'application/pdf';
      const a = await ruf('upload/drive/v3/files?uploadType=resumable&fields=id', { ...json({ name, parents: [e] }), headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': art } });
      const ziel = a.headers.get('Location'); if (!ziel) throw fehler('drive-ziel');
      return (await (await ruf(ziel, { method: 'PUT', headers: { 'Content-Type': art }, body: datei })).json()).id;
    };
    let id; try { id = await los() } catch (e) { if (e.code !== 'google-404') throw e; ordner.clear(); id = await los() }
    const f = { id, name, von: DV.mail, fuer: [] }; f.fuer = await teilen(f); return f;
  }
  /* Einen Ordner (Kennzeichen) oder eine Datei (id) an eine andere Stelle unter „Bürozettel“ legen. Was es hier nicht gibt, bleibt unberührt */
  async function verschieben({ ordner: key, datei }, weg) {
    try {
      const id = key ? await ordnerDa(key) : datei; if (!id) return;
      const url = 'drive/v3/files/' + encodeURIComponent(id);
      let d; try { d = await (await ruf(url + '?fields=parents,trashed')).json() } catch (e) { if (e.code === 'google-404') { ordner.delete(key); return } throw e }
      if (d.trashed || !d.parents?.length) return;
      let e = null; for (const o of [['wurzel', 'Bürozettel'], ...weg]) e = await ordnerId(o, e);
      if (!d.parents.includes(e)) await ruf(url + '?' + new URLSearchParams({ addParents: e, removeParents: d.parents.join(','), fields: 'id' }), { ...json({}), method: 'PATCH' });
    } catch (e) { if (e.code === 'google-404') ordner.clear(); throw e }
  }
  /* Ordner in den Papierkorb, wenn die App darin nichts mehr sieht. Selbst hineingelegte Dateien kann sie wegen drive.file nicht sehen */
  async function ordnerWeg(key) {
    const id = await ordnerDa(key); if (!id) return;
    /* Gerade Gelöschtes kann in der Liste noch kurz auftauchen */
    for (let n = 0; n < 3; n++) {
      if (n) await warte(4000);
      const l = (await (await ruf('drive/v3/files?' + new URLSearchParams({ q: `'${id}' in parents and trashed=false`, fields: 'files(id)', pageSize: '1' }))).json()).files;
      if (!l?.length) { await drive.delete(id); ordner.delete(key); return }
    }
  }
  /* Für alle freigeben, die sich in der App angemeldet haben. Ergebnis: wer die Datei öffnen kann */
  async function teilen(f) {
    const da = [...(f.fuer || [])];
    for (const m of konten) if (m !== f.von && !da.includes(m)) try { await ruf(`drive/v3/files/${encodeURIComponent(f.id)}/permissions?sendNotificationEmail=false`, json({ type: 'user', role: 'reader', emailAddress: m })); da.push(m) } catch { }
    return da;
  }
  const fehlt = f => f.von && DV.bereit() && f.von === DV.mail && konten.some(m => m !== f.von && !f.fuer?.includes(m));
  const drive = {
    bereit: DV.bereit, verbinden: DV.verbinden, trennen: DV.trennen, loesen: DV.loesen, dauer: !!SERVER, get fest() { return DV.fest }, teilen, fehlt, upload: hochladen, verschieben, ordnerWeg, get mail() { return DV.mail },
    /* In den Papierkorb, nicht endgültig */
    delete: id => ruf('drive/v3/files/' + encodeURIComponent(id), { ...json({ trashed: true }), method: 'PATCH' }),
    link: id => `https://drive.google.com/file/d/${encodeURIComponent(id)}/view` + (user?.email ? '?authuser=' + encodeURIComponent(user.email) : '')
  };
  /* ---------- Google Kalender ----------
     Die App erkennt ihre Termine an einem unsichtbaren Kennzeichen und fasst nur diese an. */
  const KRECHTE = ['calendar.events', 'calendar.calendarlist.readonly'], ort = (k, e) => `calendar/v3/calendars/${encodeURIComponent(k)}/events${e ? '/' + e : ''}`;
  /* KE verbindet und ist ohne Cloudflare das einzige Konto. KK: dauerhaft verbundene Konten nach Adresse */
  const KE = verbindung('kalender', KRECHTE), KK = new Map(), alleK = () => SERVER ? [...KK.values()] : KE.bereit() ? [KE] : [];
  let wo = new Map(), teil = [], verloren = merk('bz-kal-weg') || '';
  const verlust = m => { verloren = m; merk('bz-kal-weg', m); if (m) merk('bz-kalender-mail', m) };
  /* Konten an die Datenbank angleichen. true: es hat sich etwas geändert */
  function kkAngleichen() {
    const l = kkListe(zugang); let neu = false;
    for (const [m, v] of KK) if (!l.some(q => q.mail === m)) { v.setz(null); v.trennen(); KK.delete(m); neu = true }
    for (const z of l) {
      if (!KK.has(z.mail)) KK.set(z.mail, verbindung('kalender', KRECHTE, ':' + z.mail, abgelaufen => { if (abgelaufen) verlust(z.mail); KK.delete(z.mail); return kkSetzen(kkListe(zugang).filter(q => q.mail !== z.mail)) }));
      if (KK.get(z.mail).setz(z)) neu = true;
      if (z.mail === verloren) verlust('');
    }
    return neu;
  }
  const kalender = {
    bereit: () => alleK().length > 0, verbinden: KE.verbinden, dauer: !!SERVER, get konten() { return alleK().map(v => v.mail) }, get mail() { return alleK().map(v => v.mail).join(', ') },
    /* Konten, die beim letzten Abruf nicht geantwortet haben, und ein Konto, dessen Erlaubnis abgelaufen ist */
    get teil() { return teil }, get verloren() { return verloren },
    async loesen(m) { if (m === verloren) verlust(''); await KK.get(m)?.loesen() },
    /* Alle Kalender, in die eines der Konten schreiben darf. Bei mehreren Wegen gilt das Konto, dem der Kalender gehört */
    async liste() {
      const m = new Map(); teil = [];
      for (const v of alleK()) {
        const mail = v.mail; let l;
        try { l = (await (await v.ruf('calendar/v3/users/me/calendarList?minAccessRole=writer&maxResults=250')).json()).items || [] } catch (e) { teil.push({ mail, e }); continue }
        for (const k of l) if (!m.has(k.id) || (k.accessRole === 'owner' && !m.get(k.id).eigen)) m.set(k.id, { v, eigen: k.accessRole === 'owner', id: k.id, name: k.summaryOverride || k.summary || k.id, konto: mail });
      }
      if (!m.size && teil.length) throw teil[0].e;
      if (!m.size && !alleK().length) throw fehler('neu-verbinden');
      wo = new Map([...m].map(([id, q]) => [id, q.v])); return [...m.values()].map(({ id, name, konto }) => ({ id, name, konto }));
    },
    /* Einen Kalender auf den Stand der App bringen. soll: [{ key, h, termin }]. Vergangenes bleibt stehen */
    async abgleich(k, soll) {
      const KV = wo.get(k); if (!KV) throw fehler('neu-verbinden');
      const ist = new Map(), von = new Date(); von.setHours(0, 0, 0, 0);
      for (let seite = ''; seite !== null;) {
        const j = await (await KV.ruf(ort(k) + '?' + new URLSearchParams({ privateExtendedProperty: 'bz=frist', timeMin: von.toISOString(), singleEvents: 'true', maxResults: '2500', fields: 'nextPageToken,items(id,extendedProperties)', ...(seite && { pageToken: seite }) }))).json();
        for (const e of j.items || []) ist.set(e.id, e.extendedProperties?.private?.h); seite = j.nextPageToken || null;
      }
      let n = 0;
      for (const { key, h, termin } of soll) {
        const id = 'bu' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))].slice(0, 20).map(b => b.toString(16).padStart(2, '0')).join('');
        const da = ist.has(id), gleich = da && ist.get(id) === h; ist.delete(id); if (gleich) continue;
        const t = { ...termin, status: 'confirmed', extendedProperties: { private: { bz: 'frist', h } } }, neu = () => KV.ruf(ort(k, id), { ...json(t), method: 'PUT' });
        if (da) await neu(); else try { await KV.ruf(ort(k), json({ ...t, id })) } catch (e) { if (e.code !== 'google-409') throw e; await neu() }
        n++;
      }
      for (const id of ist.keys()) { try { await KV.ruf(ort(k, id), { method: 'DELETE' }) } catch (e) { if (!/google-4(04|10)/.test(e.code)) throw e } n++ }
      return n;
    }
  };
  /* Wer die App nutzen darf, trägt sich hier selbst ein, damit Anhänge für alle freigegeben werden können */
  da.then(() => { let da = false; db.collection('konten').onSnapshot(s => {
    konten = [...new Set(s.docs.map(d => String(d.data().mail || '')).filter(Boolean))];
    if (!da && !s.metadata.fromCache && user?.email) { da = true; if (!konten.includes(user.email)) db.doc('konten/' + user.uid).set({ mail: user.email }).catch(() => { }) }
  }, () => { }) });

  if (SERVER) da.then(() => db.doc('zugang/' + user.uid).onSnapshot(s => {
    zugang = s.exists ? s.data() : {}; const neu = [DV.setz(zugang.drive), kkAngleichen()].some(Boolean);
    if (!s.metadata.fromCache) zugangDa(); if (neu) beiZugang();
  }, () => { }));
  /* Ergebnis der Rückkehr: null, { d } oder { d, f } */
  const rueckkehr = !SERVER || !rueck.o ? Promise.resolve(null) : da.then(() => zugangBereit).then(async () => {
    const { d, c, mail, f } = rueck.o; rueck.weg(); if (f || !c) return { d, f: f || 'google' };
    try { const j = await server('/token', { c }); if (j.d !== d) throw fehler('ungueltig'); if (d === 'drive') { await zugangSetzen(d, { c, mail }); DV.setz({ c, mail }) } else { await kkSetzen([...kkListe(zugang).filter(q => q.mail !== mail), { c, mail }]); kkAngleichen() } merk('bz-' + d + '-mail', mail); return { d, mail } } catch (e) { return { d, f: e.code || 'google' } }
  });

  /* ---------- Abmelden und Installieren ---------- */
  async function abmelden() {
    gesperrt = true; DV.trennen(); KE.trennen(); KK.forEach(v => v.trennen()); await au.signOut(auth);
    try { await fs.terminate(store); await fs.clearIndexedDbPersistence(store) } catch { }
    location.reload();
  }
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); install = e });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });

  document.body.append(box); tor('Einen Moment …'); start();
  return {
    use: async n => { if (n === 'db') { await da; return db } return n === 'downloads' ? downloads : null },
    drive, kalender, rueckkehr, set beiZugang(f) { beiZugang = f }, abmelden, get mail() { return user?.email || '' }, get installierbar() { return !!install },
    installieren: async () => { const i = install; install = null; await i?.prompt() }
  };
})();
