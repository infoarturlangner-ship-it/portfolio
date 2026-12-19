import { FIREBASE_CONFIG } from './firebase-config.js';

/* ============ narzędzia ============ */
const DEMO = !FIREBASE_CONFIG.apiKey;
const $app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const isoOf = (y, m0, d) => { const t = new Date(y, m0, d); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };
const todayISO = () => { const d = new Date(); return isoOf(d.getFullYear(), d.getMonth(), d.getDate()); };
const toDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (iso, n) => { const d = toDate(iso); return isoOf(d.getFullYear(), d.getMonth(), d.getDate() + n); };
const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
const fmtMoney = n => new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN', minimumFractionDigits: Number.isInteger(+n) ? 0 : 2, maximumFractionDigits: 2 }).format(n || 0);
const fmtShort = iso => toDate(iso).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' });
const fmtLong = iso => toDate(iso).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });
const parseAmount = v => { const n = parseFloat(String(v).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? Math.round(n * 100) / 100 : NaN; };
// adres e-mail: małe litery, bez spacji i niewidocznych znaków (tylko ASCII)
const cleanEmail = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9@._+\-]/g, '');
const normTag = s => s.trim().replace(/^#+/, '').toLowerCase().replace(/\s+/g, '-');
const hue = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const tagHtml = (t, tag = 'span', extra = '') => `<${tag} class="tag" style="--h:${hue(t)}" ${extra}>#${esc(t)}</${tag}>`;
const initial = n => esc((n || '?').trim().charAt(0).toUpperCase());

const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/></svg>',
  out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v13M6 12l6 6 6-6"/></svg>',
  inn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V7M6 12l6-6 6 6"/></svg>',
  year: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16"/></svg>',
  cog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.4-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.2-.8.2-1.2z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>'
};
const INCOME_TYPES = ['Umowa o pracę (netto)', 'Działalność – mały ZUS', 'Działalność – duży ZUS', 'Umowa zlecenie / dzieło', 'Świadczenie (np. 800+)', 'Inne'];

/* ============ stan ============ */
const state = {
  ready: false, screen: 'loading', user: null, family: null,
  data: { incomes: [], expenses: [], yearly: [], fixed: [] },
  selMode: false, sel: new Set(), unlocked: false, sumTab: 'overview', cmpMode: 'people', cmpTags: [], view: 'summary', scope: 'all', viewUid: null, offset: 0, modal: null, formTags: [], authMode: 'login', authErr: ''
};
let store;

/* ============ okres rozliczeniowy ============ */
const startDay = () => state.family?.startDay || 10;
const currentPeriod = () => periodAt(state.offset);
function periodAt(off) {
  const sd = startDay(), t = new Date();
  let y = t.getFullYear(), m0 = t.getMonth();
  if (t.getDate() < sd) m0 -= 1;
  const b = new Date(y, m0 + off, 1);
  const start = isoOf(b.getFullYear(), b.getMonth(), sd), end = isoOf(b.getFullYear(), b.getMonth() + 1, sd);
  return { start, end };
}
const periodLabel = p => `${fmtShort(p.start)} – ${fmtShort(addDays(p.end, -1))}`;
const inPeriod = (iso, p) => iso >= p.start && iso < p.end;
const incomesIn = p => state.data.incomes.filter(i => i.recurring
  ? (i.date < p.end && (!i.endDate || i.endDate >= p.start))
  : inPeriod(i.date, p));
const expensesIn = p => state.data.expenses.filter(e => inPeriod(e.date, p));
// numer okresu rozliczeniowego (rok*12 + miesiąc), do liczenia „co ile miesięcy”
const periodIdx = iso => { const [y, m, d] = iso.split('-').map(Number); return y * 12 + (d >= startDay() ? m - 1 : m - 2); };
const EVERY = [[1, 'Co miesiąc'], [2, 'Co 2 miesiące'], [3, 'Co 3 miesiące'], [6, 'Co 6 miesięcy']];
const everyLabel = n => (EVERY.find(e => e[0] === (n || 1)) || EVERY[0])[1].toLowerCase();
const fixedDue = (f, p) => { const k = periodIdx(p.start) - periodIdx(f.date); return k >= 0 && k % (f.every || 1) === 0; };
const fixedActive = p => state.data.fixed.filter(f => f.date < p.end && (!f.endDate || f.endDate >= p.start)).map(f => ({ ...f, due: fixedDue(f, p) }));
const fixedIn = p => fixedActive(p).filter(f => f.due);
// wydatki zmienne + stałe miesięczne obowiązujące w okresie
const allExpensesIn = p => [...expensesIn(p), ...fixedIn(p).map(f => ({ ...f, isFixed: true }))];
const sum = (arr, f = x => x.amount) => arr.reduce((a, x) => a + (+f(x) || 0), 0);

const members = () => Object.entries(state.family?.members || {}).map(([uid, name]) => ({ uid, name }));
const nameOf = uid => state.family?.members?.[uid] || '—';
const me = () => state.user?.uid;
const dueSoon = () => state.data.yearly.filter(y => daysBetween(todayISO(), y.dueDate) <= 30)
  .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
function allTags() {
  const c = {};
  [...state.data.expenses, ...state.data.yearly, ...state.data.fixed].forEach(x => (x.tags || []).forEach(t => c[t] = (c[t] || 0) + 1));
  return Object.entries(c).sort((a, b) => b[1] - a[1]).map(x => x[0]);
}

/* ============ magazyn: tryb podglądu (localStorage) ============ */
function demoStore() {
  const KEY = 'budzet-demo-v1', subs = [];
  const load = () => { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d) d.fixed ||= []; return d; };
  const save = d => { localStorage.setItem(KEY, JSON.stringify(d)); };
  const seed = () => {
    const t = todayISO(), d = n => addDays(t, -n), u = a => addDays(t, a);
    const d0 = isoOf(new Date().getFullYear(), new Date().getMonth() - 2, 10);
    const data = {
      family: { name: 'Nasza rodzina', startDay: 10, members: { a: 'Artur', b: 'Żona' }, adminUid: 'a', allowedEmails: [] },
      incomes: [
        { id: 'i1', owner: 'a', name: 'Wynagrodzenie', kind: 'main', type: INCOME_TYPES[1], amount: 9200, recurring: true, date: d0 },
        { id: 'i2', owner: 'b', name: 'Wynagrodzenie', kind: 'main', type: INCOME_TYPES[0], amount: 6400, recurring: true, date: d0 },
        { id: 'i3', owner: 'b', name: '800+ (2 dzieci)', kind: 'extra', type: INCOME_TYPES[4], amount: 1600, recurring: true, date: d0 }
      ],
      expenses: [
        { id: 'e1', owner: 'a', amount: 238.4, date: d(0), note: 'Zakupy tygodniowe', tags: ['jedzenie', 'dom'] },
        { id: 'e2', owner: 'b', amount: 89, date: d(1), note: 'Paliwo', tags: ['auto'] },
        { id: 'e3', owner: 'b', amount: 54.9, date: d(1), note: 'Obiad na mieście', tags: ['jedzenie'] },
        { id: 'e5', owner: 'a', amount: 129, date: d(5), note: 'Internet + telefony', tags: ['dom', 'abonamenty'] },
        { id: 'e6', owner: 'b', amount: 312.6, date: d(6), note: 'Buty dla dzieci', tags: ['dzieci', 'ubrania'] },
        { id: 'e7', owner: 'a', amount: 76.5, date: d(8), note: 'Apteka', tags: ['zdrowie'] }
      ],
      fixed: [
        { id: 'f1', owner: 'a', name: 'Czynsz', amount: 2400, date: d0, tags: ['dom'] },
        { id: 'f2', owner: 'b', name: 'Przedszkole', amount: 650, date: d0, tags: ['dzieci'] }
      ],
      yearly: [
        { id: 'y1', owner: 'a', name: 'OC samochodu', amount: 1800, dueDate: u(12), tags: ['auto', 'ubezpieczenie'] },
        { id: 'y2', owner: 'a', name: 'Ubezpieczenie domu', amount: 1260, dueDate: u(95), tags: ['dom', 'ubezpieczenie'] },
        { id: 'y3', owner: 'b', name: 'Przegląd auta', amount: 250, dueDate: u(150), tags: ['auto'] }
      ]
    };
    save(data); return data;
  };
  const get = () => load() || seed();
  const emit = () => { const d = get(); subs.forEach(f => f(d)); };
  return {
    async init() {
      const uid = localStorage.getItem('budzet-demo-me') || 'a';
      const d = get();
      state.user = { uid, name: d.family.members[uid] };
      state.screen = 'app'; emit();
    },
    subscribe(cb) { subs.push(cb); cb(get()); },
    async add(col, obj, owner) { const d = get(); d[col].push({ ...obj, id: 'x' + Math.random().toString(36).slice(2, 9), owner: owner || me() }); save(d); emit(); },
    async addMany(col, arr, owner) { const d = get(); arr.forEach(o => d[col].push({ ...o, id: 'x' + Math.random().toString(36).slice(2, 9), owner: owner || me() })); save(d); emit(); },
    async update(col, id, obj) { const d = get(); const i = d[col].findIndex(x => x.id === id); d[col][i] = { ...d[col][i], ...obj }; save(d); emit(); },
    async remove(col, id) { const d = get(); d[col] = d[col].filter(x => x.id !== id); save(d); emit(); },
    async setFamily(obj) { const d = get(); d.family = { ...d.family, ...obj }; save(d); emit(); },
    async setMyName(name) { const d = get(); d.family.members[me()] = name; state.user.name = name; save(d); emit(); },
    async invite() { toast('W trybie podglądu zaproszenia są wyłączone'); },
    switchUser(uid) { localStorage.setItem('budzet-demo-me', uid); state.user = { uid, name: get().family.members[uid] }; state.viewUid = null; emit(); },
    resetDemo() { localStorage.removeItem(KEY); seed(); emit(); },
    async diag() { return 'Tryb podglądu'; },
    async signOut() { toast('W trybie podglądu nie ma logowania'); }
  };
}
function onData(d) {
  state.family = d.family; state.data = { incomes: d.incomes, expenses: d.expenses, yearly: d.yearly, fixed: d.fixed || [] };
  render();
}

/* ============ magazyn: Firebase ============ */
function firebaseStore() {
  let F, A, db, auth, famRef, unsubs = [];
  const col = c => F.collection(db, 'families', state.family.id, c);
  return {
    async init() {
      const base = 'https://www.gstatic.com/firebasejs/10.12.2/';
      const [app, au, fs] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
      A = au; F = fs;
      const fa = app.initializeApp(FIREBASE_CONFIG);
      auth = A.getAuth(fa);
      db = F.initializeFirestore(fa, { localCache: F.persistentLocalCache() });
      A.onAuthStateChanged(auth, async u => {
        unsubs.forEach(f => f()); unsubs = [];
        if (!u) { state.user = null; state.family = null; state.screen = 'login'; return render(); }
        state.user = { uid: u.uid, email: u.email.toLowerCase(), name: u.displayName || u.email.split('@')[0] };
        let q;
        try { q = await F.getDocsFromServer(F.query(F.collection(db, 'families'), F.where('allowedEmails', 'array-contains', state.user.email))); }
        catch (er) { state.screen = 'error'; state.authErr = `${er.code || 'błąd'}: ${er.message}`; return render(); }
        if (q.empty) { state.screen = 'setup'; return render(); }
        famRef = q.docs[0].ref;
        let first = true;
        unsubs.push(F.onSnapshot(famRef, s => {
          state.family = { id: s.id, ...s.data() };
          if (first) {
            first = false;
            if (!state.family.members?.[u.uid]) F.updateDoc(famRef, { [`members.${u.uid}`]: state.user.name });
            else state.user.name = state.family.members[u.uid];
            state.screen = 'app';
            ['incomes', 'expenses', 'yearly', 'fixed'].forEach(c => unsubs.push(F.onSnapshot(col(c), snap => {
              state.data[c] = snap.docs.map(x => ({ id: x.id, ...x.data() })); render();
            })));
          }
          render();
        }));
      });
    },
    async diag() {
      const out = [], u = auth.currentUser;
      try {
        const t = await u.getIdTokenResult(true);
        const em = t.claims.email || '(brak)';
        out.push('uid: ' + u.uid, 'email konta: ' + u.email, 'email w tokenie: ' + em, 'dostawca: ' + t.signInProvider, 'zweryfikowany: ' + t.claims.email_verified);
        for (const [name, qy] of [
          ['zapytanie po e-mailu', F.query(F.collection(db, 'families'), F.where('allowedEmails', 'array-contains', String(em).toLowerCase()))],
          ['wszystkie rodziny', F.collection(db, 'families')]]) {
          try { const r = await F.getDocsFromServer(qy); out.push(name + ': ' + r.size + ' dok.' + (r.size ? ' id=' + r.docs.map(d => d.id).join(',') : '')); }
          catch (e) { out.push(name + ': BŁĄD ' + (e.code || '') + ' ' + e.message); }
        }
        for (const id of ['EAgSmjIbk4VooT2FBLC7', 'EAgSmjlbk4VooT2FBLC7']) {
          try {
            const d = await F.getDocFromServer(F.doc(db, 'families', id));
            out.push('bezpośrednio ' + id + ': ' + (d.exists() ? 'jest; allowedEmails=' + JSON.stringify(d.data().allowedEmails) + ' kody=' + (d.data().allowedEmails || []).map(x => x.length).join(',') : 'brak'));
          } catch (e) { out.push('bezpośrednio ' + id + ': BŁĄD ' + (e.code || '') + ' ' + e.message); }
        }
      } catch (e) { out.push('BŁĄD: ' + e.message); }
      return out.join('\n');
    },
    async login(email, pass) { await A.signInWithEmailAndPassword(auth, email, pass); },
    async register(email, pass) { await A.createUserWithEmailAndPassword(auth, email, pass); },
    async google() { await A.signInWithPopup(auth, new A.GoogleAuthProvider()); },
    async createFamily(name, partnerEmail) {
      const allowed = [cleanEmail(state.user.email)]; if (partnerEmail) allowed.push(cleanEmail(partnerEmail));
      await F.addDoc(F.collection(db, 'families'), { name, startDay: 10, adminUid: state.user.uid, allowedEmails: allowed, members: { [state.user.uid]: state.user.name } });
      location.reload();
    },
    subscribe() {},
    async add(c, obj, owner) { await F.addDoc(col(c), { ...obj, owner: owner || me(), createdAt: Date.now() }); },
    async addMany(c, arr, owner) {
      for (let i = 0; i < arr.length; i += 400) {
        const b = F.writeBatch(db);
        arr.slice(i, i + 400).forEach(o => b.set(F.doc(col(c)), { ...o, owner: owner || me(), createdAt: Date.now() }));
        await b.commit();
      }
    },
    async update(c, id, obj) { await F.updateDoc(F.doc(db, 'families', state.family.id, c, id), obj); },
    async remove(c, id) { await F.deleteDoc(F.doc(db, 'families', state.family.id, c, id)); },
    async setFamily(obj) { await F.updateDoc(famRef, obj); },
    async setMyName(name) { await F.updateDoc(famRef, { [`members.${me()}`]: name }); },
    async invite(email) { await F.updateDoc(famRef, { allowedEmails: F.arrayUnion(cleanEmail(email)) }); },
    async signOut() { await A.signOut(auth); }
  };
}

/* ============ widoki ============ */
const PERSON_TABS = ['expenses', 'incomes', 'yearly'];
const isAdmin = () => !!state.family?.adminUid && state.family.adminUid === me();
const canEdit = owner => owner === me() || (isAdmin() && state.unlocked);
const addOwner = () => (isAdmin() && state.unlocked && PERSON_TABS.includes(state.view)) ? viewUid() : me();
const pinkMode = () => isAdmin() && state.unlocked && PERSON_TABS.includes(state.view) && viewUid() !== me();
function viewUid() { return state.viewUid && state.family.members[state.viewUid] ? state.viewUid : me(); }
function lockSwitch() {
  if (!isAdmin()) return '';
  const other = members().find(m => m.uid !== me());
  return `<button type="button" class="lock ${state.unlocked ? 'on' : ''}" data-act="toggle-lock"><span class="lk">${state.unlocked ? '🔓' : '🔒'}</span><span>${state.unlocked ? `Edycja danych: ${esc(other?.name || '')} – włączona` : `Dane: ${esc(other?.name || '')} – tylko do odczytu`}</span><span class="sw"><i></i></span></button>`;
}
function personSwitch() {
  const ms = members(); if (ms.length < 2) return '';
  return `<div class="seg" style="margin-bottom:14px">${ms.map(m =>
    `<button class="${m.uid === viewUid() ? 'on' : ''}" data-act="person" data-uid="${m.uid}">${esc(m.name)}${m.uid === me() ? ' (Ty)' : ''}</button>`).join('')}</div>${lockSwitch()}`;
}
const periodBar = () => { const p = currentPeriod(); return `<div class="period"><button data-act="prev" aria-label="Poprzedni">‹</button><div class="lab">${periodLabel(p)}${state.offset === 0 ? ' · teraz' : ''}</div><button data-act="next" aria-label="Następny">›</button></div>`; };

const PIE_HUES = [152, 18, 262, 42, 200, 336, 96];
const sliceColor = (t, i) => (t === 'bez tagu' || t === 'pozostałe' || i > 6) ? 'var(--muted)' : `hsl(${PIE_HUES[i]} 42% 52%)`;
function scopeSwitch() {
  const ms = members(); if (ms.length < 2) return '';
  return `<div class="seg" style="margin:14px 0 0">
    <button class="${state.scope === 'all' ? 'on' : ''}" data-act="scope" data-s="all">Razem</button>
    ${ms.map(m => `<button class="${state.scope === m.uid ? 'on' : ''}" data-act="scope" data-s="${m.uid}">${esc(m.name)}${m.uid === me() ? ' (Ty)' : ''}</button>`).join('')}</div>`;
}
function donutSvg(rows, total) {
  const R = 70, C = 2 * Math.PI * R; let off = 0;
  const arcs = rows.map(([t, v], i) => {
    const len = v / total * C;
    const a = `<circle cx="100" cy="100" r="${R}" fill="none" stroke="${sliceColor(t, i)}" stroke-width="30" stroke-dasharray="${Math.max(len - 2, 0.5)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 100 100)"/>`;
    off += len; return a;
  }).join('');
  return `<svg viewBox="0 0 200 200" class="donut" role="img" aria-label="Wykres kołowy wydatków">${arcs}
    <text x="100" y="98" text-anchor="middle" class="serif" font-size="21" fill="var(--ink)">${esc(fmtMoney(total))}</text>
    <text x="100" y="118" text-anchor="middle" font-size="11" fill="var(--muted)">wydatki</text></svg>`;
}
const sumTabs = () => `<div class="seg" style="margin-bottom:14px">${[['overview', 'Podsumowanie'], ['compare', 'Zestawienia']].map(([k, l]) => `<button class="${state.sumTab === k ? 'on' : ''}" data-act="sum-tab" data-t="${k}">${l}</button>`).join('')}</div>`;
const monthName = p => { const n = new Date(p.start + 'T12:00:00').toLocaleDateString('pl-PL', { month: 'long' }); return n; };
// kwoty na hasztag (wydatek z kilkoma hasztagami dzieli się po równo)
function tagMap(p, uid) {
  const m = {};
  allExpensesIn(p).filter(e => !uid || e.owner === uid).forEach(e => { const ts = e.tags?.length ? e.tags : ['bez tagu']; ts.forEach(t => m[t] = (m[t] || 0) + e.amount / ts.length); });
  return m;
}
function compareView() {
  const p = currentPeriod(), ms = members().sort((a, b) => (b.uid === me()) - (a.uid === me()));
  const people = state.cmpMode === 'people' && ms.length > 1;
  if (state.scope !== 'all' && !state.family.members[state.scope]) state.scope = 'all';
  const sc = state.scope, own = x => sc === 'all' || x.owner === sc;
  let cols, inc, out, maps, diffTxt;
  if (people) {
    const [A, B] = ms;
    cols = [{ h: A.name, uid: A.uid }, { h: B.name, uid: B.uid }];
    inc = cols.map(c => sum(incomesIn(p).filter(x => x.owner === c.uid))); out = cols.map(c => sum(allExpensesIn(p).filter(x => x.owner === c.uid)));
    maps = cols.map(c => tagMap(p, c.uid));
    diffTxt = (a, b) => a > 0 && b > 0 ? (Math.abs(a - b) < 0.005 ? 'tyle samo' : `różnica ${fmtMoney(Math.abs(a - b))} · więcej: ${esc(a > b ? A.name : B.name)}`)
      : a > 0 ? `tylko ${esc(A.name)}` : `tylko ${esc(B.name)}`;
  } else {
    const q = periodAt(state.offset - 1);
    cols = [{ h: monthName(q), p: q }, { h: monthName(p), p }];
    inc = cols.map(c => sum(incomesIn(c.p).filter(own))); out = cols.map(c => sum(allExpensesIn(c.p).filter(own)));
    maps = cols.map(c => { const all = {}; allExpensesIn(c.p).filter(own).forEach(e => { const ts = e.tags?.length ? e.tags : ['bez tagu']; ts.forEach(t => all[t] = (all[t] || 0) + e.amount / ts.length); }); return all; });
    diffTxt = (a, b) => {
      if (a > 0 && b > 0) { const d = b - a; return Math.abs(d) < 0.005 ? 'bez zmian' : `<span class="${d > 0 ? 'neg' : 'pos'}">${d > 0 ? '▲ +' : '▼ −'}${fmtMoney(Math.abs(d))} (${d > 0 ? '+' : '−'}${Math.round(Math.abs(d) / a * 100)}%)</span>`; }
      return b > 0 ? '<span class="neg">nowy wydatek</span>' : 'brak w tym miesiącu';
    };
  }
  const tags = [...new Set(maps.flatMap(m => Object.keys(m)))].sort((x, y) => Math.max(maps[0][y] || 0, maps[1][y] || 0) - Math.max(maps[0][x] || 0, maps[1][x] || 0));
  state.cmpTags = state.cmpTags.filter(t => tags.includes(t));
  const val = v => v > 0 ? `<span class="num">${fmtMoney(v)}</span>` : '<span class="muted">—</span>';
  const row = (t, picked) => {
    const a = maps[0][t] || 0, b = maps[1][t] || 0;
    return `<div class="cmp-row ${picked ? 'sel' : ''}">
      <div class="cmp-t"><span class="cmp-name" role="button" tabindex="0" data-act="tag-list" data-t="${esc(t)}" data-scope="${people ? 'all' : sc}">${t === 'bez tagu' ? '<span class="muted small">bez tagu</span>' : tagHtml(t)}</span>
        <button type="button" class="cmp-pick ${state.cmpTags.includes(t) ? 'on' : ''}" data-act="cmp-pick" data-t="${esc(t)}" title="Porównaj z innym hasztagiem" aria-label="Wybierz do porównania">⇄</button></div>
      <div class="cmp-c">${val(a)}</div><div class="cmp-c">${val(b)}</div>
      <div class="cmp-d small muted">${diffTxt(a, b)}</div></div>`;
  };
  const head = `<div class="cmp-row cmp-h"><div></div>${cols.map(c => `<div class="cmp-c">${esc(c.h)}</div>`).join('')}</div>`;
  const pair = state.cmpTags.length === 2 ? (() => {
    const [t1, t2] = state.cmpTags, s1 = [0, 1].map(i => maps[i][t1] || 0), s2 = [0, 1].map(i => maps[i][t2] || 0);
    return `<div class="card cmp-pair"><div style="display:flex;justify-content:space-between;align-items:center"><b>Porównanie hasztagów</b><button class="btn ghost small" data-act="cmp-clear">Wyczyść</button></div>
      ${head}${row(t1, true)}${row(t2, true)}
      <div class="small muted" style="margin-top:8px">Razem: #${esc(t1)} ${fmtMoney(s1[0] + s1[1])} · #${esc(t2)} ${fmtMoney(s2[0] + s2[1])}${Math.abs(s1[0] + s1[1] - s2[0] - s2[1]) > 0.005 ? ` · różnica ${fmtMoney(Math.abs(s1[0] + s1[1] - s2[0] - s2[1]))}` : ''}</div></div>`;
  })() : '';
  return `<div class="head"><h1>Podsumowanie</h1></div>${sumTabs()}${periodBar()}
    <div class="seg" style="margin:12px 0 0"><button class="${people ? 'on' : ''}" data-act="cmp-mode" data-m="people" ${ms.length < 2 ? 'disabled' : ''}>Osoby</button><button class="${!people ? 'on' : ''}" data-act="cmp-mode" data-m="months">Z poprzednim miesiącem</button></div>
    ${people ? '' : scopeSwitch()}
    <div class="card cmp-sum" style="margin-top:14px">${head}
      <div class="cmp-row"><div class="cmp-t">Wpływy</div>${inc.map(v => `<div class="cmp-c num pos">${fmtMoney(v)}</div>`).join('')}</div>
      <div class="cmp-row"><div class="cmp-t">Wydatki</div>${out.map(v => `<div class="cmp-c num neg">${fmtMoney(v)}</div>`).join('')}</div>
      <div class="cmp-row"><div class="cmp-t"><b>Różnica</b></div>${inc.map((v, i) => `<div class="cmp-c num ${v - out[i] < 0 ? 'neg' : ''}"><b>${fmtMoney(v - out[i])}</b></div>`).join('')}</div></div>
    ${pair}
    <h2>Hasztagi · ${esc(people ? periodLabel(p) : monthName(p) + ' i ' + monthName(periodAt(state.offset - 1)))}</h2>
    ${tags.length ? `<div class="card cmp-list">${head}${tags.map(t => row(t, false)).join('')}
      <div class="small muted" style="margin-top:10px">Dotknij hasztagu, żeby zobaczyć wydatki. Dotknij ⇄ przy dwóch hasztagach (np. #rachunki i #prąd), żeby zestawić je obok siebie.</div></div>`
      : '<div class="card empty">Brak wydatków w tych miesiącach</div>'}`;
}
function summaryView() {
  if (state.sumTab === 'compare') return compareView();
  const p = currentPeriod(), ms = members();
  if (state.scope !== 'all' && !state.family.members[state.scope]) state.scope = 'all';
  const sc = state.scope, own = x => sc === 'all' || x.owner === sc;
  const inc = incomesIn(p).filter(own), exp = allExpensesIn(p).filter(own);
  const yearlyMonthly = sum(state.data.yearly.filter(own), y => y.amount / 12);
  const tin = sum(inc), tout = sum(exp), left = tin - tout - yearlyMonthly;
  // wydatek z kilkoma tagami dzielimy po równo, żeby procenty sumowały się do 100%
  const byTag = {};
  exp.forEach(e => { const ts = e.tags?.length ? e.tags : ['bez tagu']; ts.forEach(t => byTag[t] = (byTag[t] || 0) + e.amount / ts.length); });
  const tagRows = Object.entries(byTag).sort((a, b) => b[1] - a[1]);
  const pie = tagRows.length > 7 ? [...tagRows.slice(0, 6), ['pozostałe', sum(tagRows.slice(6), r => r[1])]] : tagRows;
  const soon = dueSoon().filter(own);
  const who = sc === 'all' ? 'Razem' : esc(nameOf(sc));
  return `
    <div class="head"><h1>Podsumowanie</h1></div>
    ${sumTabs()}${periodBar()}
    ${scopeSwitch()}
    <div class="card hero" style="margin-top:14px">
      <div class="label">${who}: zostaje po odłożeniu na opłaty roczne</div>
      <div class="big serif num ${left < 0 ? 'neg' : ''}">${fmtMoney(left)}</div>
      <div class="label">z wpływów ${fmtMoney(tin)}</div>
    </div>
    <div class="grid3">
      <div class="stat"><div class="l">Wpływy</div><div class="v num pos">${fmtMoney(tin)}</div></div>
      <div class="stat"><div class="l">Wydatki</div><div class="v num neg">${fmtMoney(tout)}</div></div>
      <div class="stat"><div class="l">Odłożyć na roczne</div><div class="v num">${fmtMoney(yearlyMonthly)}</div></div>
    </div>
    ${soon.length ? `<h2>Zbliżające się opłaty</h2><div class="list">${soon.map(yearRow).join('')}</div>` : ''}
    ${sc === 'all' && ms.length > 1 ? `<h2>Osobno</h2><div class="list">${ms.map(m => {
      const i = sum(incomesIn(p).filter(x => x.owner === m.uid)), o = sum(allExpensesIn(p).filter(x => x.owner === m.uid));
      return `<button class="row" data-act="scope" data-s="${m.uid}"><div class="avatar">${initial(m.name)}</div><div class="mid"><div class="t">${esc(m.name)}</div>
        <div class="small muted num">wpływy ${fmtMoney(i)} · wydatki ${fmtMoney(o)}</div></div></button>`;
    }).join('')}</div>` : ''}
    <h2>Na co idą pieniądze · ${who}</h2>
    ${tagRows.length ? `<div class="card">
      <div class="donut-wrap">${donutSvg(pie, tout)}</div>
      <div class="split" style="margin-top:18px">${tagRows.map(([t, v], i) => `<div class="tagrow" role="button" tabindex="0" data-act="tag-list" data-t="${esc(t)}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <span style="display:flex;align-items:center;gap:8px"><i class="dot" style="background:${sliceColor(t, pie === tagRows || i < 6 ? i : 9)}"></i>${t === 'bez tagu' ? '<span class="muted small">bez tagu</span>' : tagHtml(t)}</span>
          <span class="num small"><b>${(v / tout * 100).toFixed(v / tout < 0.1 ? 1 : 0)}%</b> · ${fmtMoney(v)} <span class="muted">›</span></span></div>
        <div class="bar"><i style="width:${Math.max(2, v / tout * 100)}%;background:${sliceColor(t, pie === tagRows || i < 6 ? i : 9)}"></i></div></div>`).join('')}
      <div class="small muted">Dotknij hasztagu, żeby zobaczyć wydatki. Wydatek z kilkoma hasztagami dzieli się po równo między nie.</div></div></div>`
      : '<div class="card empty">Brak wydatków w tym okresie</div>'}`;
}

function tagListData(m) {
  const p = m.period, own = x => m.scope === 'all' || x.owner === m.scope;
  const items = allExpensesIn(p).filter(own).map(e => {
    const ts = e.tags?.length ? e.tags : ['bez tagu'];
    return ts.includes(m.tag) ? { e, share: e.amount / ts.length, n: ts.length } : null;
  }).filter(Boolean);
  items.sort((a, b) => (a.e.isFixed ? 1 : 0) - (b.e.isFixed ? 1 : 0) || (b.e.date || '').localeCompare(a.e.date || ''));
  return items;
}
function tagListHtml(m) {
  const items = tagListData(m), total = sum(items, x => x.share);
  const who = m.scope === 'all' ? 'Razem' : esc(nameOf(m.scope));
  return `<h3>${m.tag === 'bez tagu' ? 'Bez hasztagu' : '#' + esc(m.tag)}</h3>
    <div class="card" style="display:flex;justify-content:space-between;margin-bottom:12px"><span class="muted">${who} · ${esc(periodLabel(m.period))}</span><b class="num neg">${fmtMoney(total)}</b></div>
    <div class="list">${items.map(({ e, share, n }) => {
      const mine = canEdit(e.owner) && !e.isFixed;
      return `<${mine ? 'button type="button"' : 'div'} class="row" ${mine ? `data-act="edit-expense" data-id="${e.id}"` : ''}>
        <div class="avatar">${initial(nameOf(e.owner))}</div>
        <div class="mid"><div class="t">${esc(e.isFixed ? e.name : (e.note || 'Wydatek'))}</div>
          <div class="small muted">${e.isFixed ? 'stała płatność' : esc(fmtShort(e.date))}${m.scope === 'all' ? ' · ' + esc(nameOf(e.owner)) : ''}${n > 1 ? ` · dzielone na ${n} hasztagi` : ''}</div></div>
        <div class="amt num neg">−${fmtMoney(share)}</div></${mine ? 'button' : 'div'}>`;
    }).join('') || '<div class="empty">Brak wydatków.</div>'}</div>`;
}
// zaznaczanie wielu pozycji (długie przytrzymanie wiersza) – do zbiorczego usuwania
const rowAct = (mine, act, col, id) => !mine ? '' : state.selMode ? `data-act="sel-toggle" data-k="${col}:${id}"` : `data-act="${act}" data-id="${id}" data-k="${col}:${id}"`;
const selBox = (mine, col, id) => state.selMode && mine ? `<span class="selbox ${state.sel.has(col + ':' + id) ? 'on' : ''}" aria-hidden="true">✓</span>` : '';
const selReset = () => { state.selMode = false; state.sel = new Set(); };
const selBar = () => !state.selMode ? '' : `<div class="selbar"><b>Zaznaczono: ${state.sel.size}</b>
  <button class="btn ghost small" data-act="sel-all">Wszystko</button>
  <button class="btn danger small" data-act="sel-delete" ${state.sel.size ? '' : 'disabled'}>Usuń</button>
  <button class="btn ghost small" data-act="sel-cancel">Anuluj</button></div>`;
function expenseRow(e) {
  const mine = canEdit(e.owner);
  return `<${mine ? 'button' : 'div'} class="row" ${rowAct(mine, 'edit-expense', 'expenses', e.id)}>${selBox(mine, 'expenses', e.id)}
    <div class="avatar">${initial(nameOf(e.owner))}</div>
    <div class="mid"><div class="t">${esc(e.note || (e.tags || []).map(t => '#' + t).join(' ') || 'Wydatek')}</div>
    ${e.tags?.length ? `<div class="tags">${e.tags.map(t => tagHtml(t)).join('')}</div>` : ''}</div>
    <div class="amt num neg">−${fmtMoney(e.amount)}</div></${mine ? 'button' : 'div'}>`;
}
function fixedRow(f) {
  const mine = canEdit(f.owner);
  return `<${mine ? 'button' : 'div'} class="row" ${rowAct(mine, 'edit-fixed', 'fixed', f.id)}>${selBox(mine, 'fixed', f.id)}
    <div class="mid"><div class="t">${esc(f.name)}</div>
    ${f.tags?.length ? `<div class="tags">${f.tags.map(t => tagHtml(t)).join('')}</div>` : ''}
    <div class="small muted">${everyLabel(f.every)}${f.endDate ? ' · do ' + fmtShort(f.endDate) : ''}${f.due === false ? ' · w tym okresie bez płatności' : ''}</div></div>
    <div class="amt num ${f.due === false ? 'muted' : 'neg'}">${f.due === false ? '' : '−'}${fmtMoney(f.amount)}</div></${mine ? 'button' : 'div'}>`;
}
function expensesView() {
  const p = currentPeriod(), uid = viewUid();
  const list = expensesIn(p).filter(e => e.owner === uid).sort((a, b) => b.date.localeCompare(a.date));
  const fixed = fixedActive(p).filter(f => f.owner === uid);
  const groups = {}; list.forEach(e => (groups[e.date] ||= []).push(e));
  return `<div class="head"><h1>Wydatki</h1></div>${personSwitch()}${periodBar()}
    ${canEdit(uid) ? `<div style="margin-top:12px"><button class="btn ghost small" data-act="import-pdf">📄 Import z banku (PDF)</button></div>` : ''}
    <div class="card" style="margin:14px 0 4px;display:flex;justify-content:space-between"><span class="muted">Razem w okresie</span><b class="num neg">${fmtMoney(sum(list) + sum(fixed.filter(f => f.due)))}</b></div>
    ${fixed.length || canEdit(uid) ? `<h2>Stałe płatności · ${fmtMoney(sum(fixed.filter(f => f.due)))}</h2><div class="list">${fixed.map(fixedRow).join('')}</div>
      ${canEdit(uid) ? '<div class="actions" style="margin-top:10px"><button class="btn ghost small" data-act="add-fixed">+ Stały wydatek</button>' + (fixed.length ? '<button class="btn ghost small" data-act="ics-fixed">📅 Do kalendarza</button>' : '') + '</div>' : ''}<h2>Pozostałe wydatki</h2>` : ''}
    ${list.length ? Object.entries(groups).map(([d, es]) => `<div class="day">${esc(fmtLong(d))}</div><div class="list">${es.map(expenseRow).join('')}</div>`).join('')
      : '<div class="empty">Brak wydatków w tym okresie.</div>'}
    ${canEdit(uid) && !state.selMode ? fab('Dodaj wydatek', 'add-expense') : ''}${selBar()}`;
}

function incomeRow(i) {
  const mine = canEdit(i.owner);
  return `<${mine ? 'button' : 'div'} class="row" ${rowAct(mine, 'edit-income', 'incomes', i.id)}>${selBox(mine, 'incomes', i.id)}
    <div class="mid"><div class="t">${esc(i.name)}</div>
    <div class="small muted">${esc(i.type || '')}${i.recurring ? ' · co miesiąc' + (i.endDate ? ' (zakończone ' + fmtShort(i.endDate) + ')' : '') : ' · ' + fmtShort(i.date)}</div></div>
    <div class="amt num pos">+${fmtMoney(i.amount)}</div></${mine ? 'button' : 'div'}>`;
}
function incomesView() {
  const uid = viewUid(), p = currentPeriod();
  const mine = state.data.incomes.filter(i => i.owner === uid);
  const main = mine.filter(i => i.kind === 'main'), extra = mine.filter(i => i.kind !== 'main');
  const total = sum(incomesIn(p).filter(i => i.owner === uid));
  return `<div class="head"><h1>Wpływy</h1></div>${personSwitch()}
    <div class="card" style="display:flex;justify-content:space-between"><span class="muted">W okresie ${periodLabel(p)}</span><b class="num pos">${fmtMoney(total)}</b></div>
    <h2>Wynagrodzenie</h2><div class="list">${main.map(incomeRow).join('') || '<div class="empty">Brak wpisów.</div>'}</div>
    <h2>Dodatkowe wpływy</h2><div class="list">${extra.map(incomeRow).join('') || '<div class="empty">Brak wpisów.</div>'}</div>
    ${canEdit(uid) ? `<div class="actions" style="margin-top:18px"><button class="btn ghost" data-act="add-income" data-kind="main">+ Wynagrodzenie</button><button class="btn ghost" data-act="add-income" data-kind="extra">+ Dodatkowy wpływ</button></div>` : ''}${selBar()}`;
}

function yearRow(y) {
  const left = daysBetween(todayISO(), y.dueDate), mine = canEdit(y.owner);
  const badge = left < 0 ? `<span class="due">po terminie ${-left} dni</span>` : left <= 30 ? `<span class="due">za ${left} dni</span>` : `<span class="small muted">${fmtShort(y.dueDate)}</span>`;
  return `<${mine ? 'button' : 'div'} class="row" ${mine ? `data-act="edit-yearly" data-id="${y.id}"` : ''}>
    <div class="mid"><div class="t">${esc(y.name)}</div>
    <div class="small muted num">${fmtMoney(y.amount)} rocznie · odkładaj ${fmtMoney(y.amount / 12)}/mies.</div>
    ${y.tags?.length ? `<div class="tags">${y.tags.map(t => tagHtml(t)).join('')}</div>` : ''}</div>${badge}</${mine ? 'button' : 'div'}>`;
}
function yearlyView() {
  const uid = viewUid();
  const list = state.data.yearly.filter(y => y.owner === uid).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return `<div class="head"><h1>Wydatki roczne</h1></div>${personSwitch()}
    <div class="card" style="display:flex;justify-content:space-between"><span class="muted">Do odłożenia co miesiąc</span><b class="num">${fmtMoney(sum(list, y => y.amount / 12))}</b></div>
    ${canEdit(uid) && list.length ? '<div style="margin-top:12px"><button class="btn ghost small" data-act="ics-yearly">📅 Wszystkie do kalendarza</button></div>' : ''}
    <div class="list" style="margin-top:14px">${list.map(yearRow).join('') || '<div class="empty">Brak wpisów.</div>'}</div>
    ${canEdit(uid) ? fab('Dodaj opłatę roczną', 'add-yearly') : ''}`;
}

function settingsView() {
  const f = state.family, theme = localStorage.getItem('budzet-theme') || 'auto';
  return `<div class="head"><h1>Ustawienia</h1></div>
    <div class="card">
      <label class="field"><span>Twoje imię</span><input type="text" id="s-name" value="${esc(state.user.name)}"></label>
      <label class="field"><span>Dzień rozliczeniowy (miesiąc budżetowy zaczyna się od…)</span><select id="s-day">${Array.from({ length: 28 }, (_, i) => `<option value="${i + 1}" ${f.startDay == i + 1 ? 'selected' : ''}>${i + 1}.</option>`).join('')}</select></label>
      <button class="btn block" data-act="save-settings">Zapisz</button>
    </div>
    <h2>Opiekun budżetu</h2>
    <div class="card">${state.family.adminUid
      ? (isAdmin() ? '<div class="small">🔑 Jesteś opiekunem. W zakładkach Wydatki, Wpływy i Roczne możesz odblokować kłódkę i poprawiać dane drugiej osoby. Widok robi się wtedy różowy.</div>'
        : `<div class="small muted">Opiekun budżetu: ${esc(nameOf(state.family.adminUid))}. Tylko opiekun może poprawiać cudze wpisy.</div>`)
      : '<div class="small muted" style="margin-bottom:10px">Opiekun może (po odblokowaniu kłódki) poprawiać wpisy drugiej osoby. Tylko jedna osoba może nim być – kliknij, jeśli to Ty.</div><button class="btn ghost small" data-act="claim-admin">Zostań opiekunem</button>'}</div>
    <h2>Wygląd</h2>
    <div class="seg">${[['auto', 'Automatyczny'], ['light', 'Jasny'], ['dark', 'Ciemny']].map(([k, l]) => `<button class="${theme === k ? 'on' : ''}" data-act="theme" data-v="${k}">${l}</button>`).join('')}</div>
    <h2>Przypomnienia w kalendarzu</h2>
    <div class="card"><div class="small muted" style="margin-bottom:10px">Dodaj własne cykliczne przypomnienie do kalendarza telefonu, np. na 3, 2 i 1 dzień przed końcem miesiąca. Przypomnienia o opłatach rocznych i stałych płatnościach znajdziesz w zakładkach Roczne i Wydatki.</div>
      <div class="actions"><button class="btn ghost small" data-act="add-reminder" data-day="last" data-title="Koniec miesiąca: wpisz rachunki i wydatki do budżetu">📅 Koniec miesiąca</button><button class="btn ghost small" data-act="add-reminder">+ Własne</button></div></div>
    <h2>Przerwa</h2>
    <button class="btn ghost small" data-act="open-snake">🐍 Zagraj w Snake</button>
    <h2>Hasztagi</h2>
    <div class="card"><div class="tags" style="margin:0 0 12px">${allTags().map(t => tagHtml(t)).join('') || '<span class="muted">Brak</span>'}</div>
      <button class="btn ghost small" data-act="merge-tags">Połącz dwa hasztagi</button></div>
    ${DEMO ? `<h2>Tryb podglądu</h2><div class="card"><div class="small muted" style="margin-bottom:10px">Dane są tylko w tej przeglądarce. Podejrzyj aplikację oczami drugiej osoby:</div>
      <div class="seg">${members().map(m => `<button class="${m.uid === me() ? 'on' : ''}" data-act="demo-user" data-uid="${m.uid}">${esc(m.name)}</button>`).join('')}</div>
      <div style="margin-top:12px"><button class="btn danger small" data-act="demo-reset">Przywróć przykładowe dane</button></div></div>`
      : `<h2>Zaproś osobę</h2><div class="card"><div class="small muted" style="margin-bottom:6px">Osoby z dostępem (w nawiasie liczba znaków adresu):</div>
      ${(f.allowedEmails || []).map(e => `<div class="small num" style="margin-bottom:4px;word-break:break-all">${esc(e)} <span class="muted">(${[...e].length})</span>${cleanEmail(e) !== e ? ' <b class="neg">⚠ niepoprawne znaki</b>' : ''}
        ${cleanEmail(e) === cleanEmail(state.user.email) ? '<span class="muted">· to Ty</span>' : `<button class="btn danger small" style="margin-left:6px;padding:4px 10px;min-height:28px" data-act="rm-email" data-e="${esc(e)}">Usuń</button>`}</div>`).join('')}
      <button class="btn ghost small" style="margin:8px 0 14px" data-act="fix-emails">Napraw listę adresów</button>
      <label class="field"><span>E-mail (to samo konto Google lub e-mail, którego użyje do rejestracji)</span><input type="email" id="s-invite" placeholder="zona@example.com"></label>
      <button class="btn ghost small" data-act="invite">Dodaj</button></div>
      <div style="margin-top:22px"><button class="btn ghost block" data-act="logout">Wyloguj się</button></div>`}`;
}

/* ============ Snake ============ */
const snake = { timer: null, s: [], d: { x: 1, y: 0 }, nd: { x: 1, y: 0 }, f: null, score: 0, over: false, running: false, N: 16 };
const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const snakeBest = () => +localStorage.getItem('budzet-snake-best') || 0;
function snakeFood() {
  let f; do { f = { x: Math.floor(Math.random() * snake.N), y: Math.floor(Math.random() * snake.N) }; }
  while (snake.s.some(p => p.x === f.x && p.y === f.y)); snake.f = f;
}
function snakeReset() {
  snake.s = [{ x: 8, y: 8 }, { x: 7, y: 8 }, { x: 6, y: 8 }]; snake.d = snake.nd = { x: 1, y: 0 };
  snake.score = 0; snake.over = false; snake.running = false; snakeFood();
}
function snakeStop() { clearInterval(snake.timer); snake.timer = null; snake.running = false; }
function snakeSetDir(name) {
  const n = DIRS[name]; if (!n) return;
  if (n.x === -snake.d.x && n.y === -snake.d.y) return; // zakaz zawracania
  snake.nd = n; if (!snake.running && !snake.over) snakeToggle();
}
function snakeToggle() {
  if (snake.over) snakeReset();
  if (snake.running) { snakeStop(); } else { snake.running = true; clearInterval(snake.timer); snake.timer = setInterval(snakeTick, 130); }
  snakeUI();
}
function snakeTick() {
  if (state.view !== 'snake' || !document.getElementById('snake')) return snakeStop();
  if (snake.running) {
    snake.d = snake.nd;
    const h = { x: snake.s[0].x + snake.d.x, y: snake.s[0].y + snake.d.y }, N = snake.N;
    const eat = h.x === snake.f.x && h.y === snake.f.y;
    const body = eat ? snake.s : snake.s.slice(0, -1);
    if (h.x < 0 || h.y < 0 || h.x >= N || h.y >= N || body.some(p => p.x === h.x && p.y === h.y)) {
      snake.over = true; snakeStop();
      if (snake.score > snakeBest()) localStorage.setItem('budzet-snake-best', snake.score);
    } else {
      snake.s.unshift(h);
      if (eat) { snake.score++; snakeFood(); } else snake.s.pop();
    }
  }
  snakeUI();
}
function snakeUI() {
  const c = document.getElementById('snake'); if (!c) return;
  const g = c.getContext('2d'), N = snake.N, u = c.width / N, css = getComputedStyle(document.documentElement);
  const col = n => css.getPropertyValue(n).trim();
  g.fillStyle = col('--bg'); g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = col('--line');
  for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) if ((x + y) % 2) g.fillRect(x * u, y * u, u, u);
  const rr = (x, y, r, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(x * u + 2, y * u + 2, u - 4, u - 4, r); g.fill(); };
  rr(snake.f.x, snake.f.y, u / 2, col('--terra'));
  snake.s.forEach((p, i) => rr(p.x, p.y, 8, i ? col('--green') : col('--ink')));
  if (snake.over) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; g.font = '600 56px "DM Sans", sans-serif'; g.textAlign = 'center'; g.fillText('Koniec gry', c.width / 2, c.height / 2); }
  const set = (id, t) => { const e = document.getElementById(id); if (e) e.textContent = t; };
  set('sn-score', snake.score); set('sn-best', Math.max(snakeBest(), snake.score));
  set('sn-btn', snake.over ? 'Zagraj ponownie' : snake.running ? 'Pauza' : 'Start');
}
function snakeView() {
  return `<div class="head"><h1>Snake</h1><button class="btn ghost small" data-act="snake-back">‹ Wróć</button></div>
    <div class="card" style="display:flex;justify-content:space-between;margin-bottom:12px"><span>Wynik <b id="sn-score" class="num">0</b></span><span class="muted">Rekord <b id="sn-best" class="num">0</b></span></div>
    <canvas id="snake" width="640" height="640" style="width:100%;max-width:420px;aspect-ratio:1;display:block;margin:0 auto;border-radius:20px;border:1px solid var(--line);touch-action:none"></canvas>
    <div class="dpad"><button data-act="snake-dir" data-d="up" aria-label="Góra">▲</button><button data-act="snake-dir" data-d="left" aria-label="Lewo">◀</button><button data-act="snake-dir" data-d="down" aria-label="Dół">▼</button><button data-act="snake-dir" data-d="right" aria-label="Prawo">▶</button></div>
    <button class="btn block" id="sn-btn" data-act="snake-toggle" style="margin-top:14px">Start</button>`;
}

/* ============ Import wyciągu z banku (PDF) ============ */
const MONTHS = { sty: 1, lut: 2, mar: 3, kwi: 4, maj: 5, cze: 6, lip: 7, sie: 8, wrz: 9, paź: 10, paz: 10, lis: 11, gru: 12 };
async function loadPdfJs() {
  if (window.pdfjsLib) return;
  await new Promise((ok, fail) => { const s = document.createElement('script'); s.src = 'vendor/pdf.min.js'; s.onload = ok; s.onerror = () => fail(new Error('Nie udało się wczytać modułu PDF')); document.head.appendChild(s); });
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
}
// grupuje elementy tekstu strony w linie (od góry do dołu), elementy w linii od lewej do prawej
function pdfLineItems(items) {
  const it = items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str.replace(/[   ]/g, ' '), x: i.transform[4], y: i.transform[5], w: i.width || 0 }));
  it.sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = []; let cur = null;
  for (const t of it) {
    if (!cur || Math.abs(cur.y - t.y) > 3) { cur = { y: t.y, items: [] }; lines.push(cur); }
    cur.items.push(t);
  }
  return lines.map(l => l.items.sort((a, b) => a.x - b.x));
}
const joinItems = its => { let txt = '', end = null; for (const t of its) { txt += (end !== null && t.x - end > 1.5 ? ' ' : '') + t.s; end = t.x + t.w; } return txt.replace(/\s+/g, ' ').trim(); };
const toNum = v => parseFloat(String(v).replace(/\s/g, '').replace(',', '.'));
const merchantKey = d => String(d || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
  .replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(w => w.length >= 3 && !['PLN', 'SPOLKA', 'AKCYJNA', 'KARTY', 'DOT', 'UL'].includes(w)).slice(0, 2).join(' ');
const DATE_RE = /^(\d{1,2}) (sty|lut|mar|kwi|maj|cze|lip|sie|wrz|paź|paz|lis|gru) (\d{4})$/i;
const isoFrom = m => `${m[3]}-${pad(MONTHS[m[2].toLowerCase()])}-${pad(+m[1])}`;
const AMT_RE = /-?\d[\d ]*,\d{2}/;
// wariant 1: kolumny rozpoznane po nagłówku „Operacja / Kwota / Saldo” (odporne na zawijanie linii)
function parseByColumns(pages) {
  const rows = []; let cols = null, cur = null;
  const flush = () => {
    if (cur) {
      const km = cur.kw.join(' ').match(AMT_RE), sm = cur.sal.join(' ').match(AMT_RE);
      if (km && sm) rows.push({ date: cur.date, desc: cur.desc.join(' ').replace(/\s+/g, ' ').trim(), amount: toNum(km[0]), cur: (cur.kw.join(' ').match(/\b[A-Z]{3}\b/) || ['PLN'])[0], saldo: toNum(sm[0]) });
    }
    cur = null;
  };
  for (const lines of pages) for (const its of lines) {
    const hdr = { op: its.find(t => t.s.trim() === 'Operacja'), kw: its.find(t => t.s.trim() === 'Kwota'), sa: its.find(t => t.s.trim() === 'Saldo') };
    if (hdr.op && hdr.kw && hdr.sa) { const kr = hdr.kw.x + hdr.kw.w, sr = hdr.sa.x + hdr.sa.w; cols = { op: hdr.op.x - 2, kr, from: kr - 0.25 * (sr - kr), mid: kr + 0.5 * (sr - kr) }; flush(); continue; }
    if (!cols) continue;
    const e = t => t.x + t.w; // kwoty są wyrównane do prawej, więc patrzymy na prawą krawędź
    const left = its.filter(t => t.x < cols.op), rest = its.filter(t => t.x >= cols.op);
    const desc = rest.filter(t => e(t) < cols.from), kw = rest.filter(t => e(t) >= cols.from && e(t) <= cols.mid), sal = rest.filter(t => e(t) > cols.mid);
    const lt = joinItems(left), d = lt.match(DATE_RE);
    if (/Konto:|Zestawienie operacji|Dokument z dnia|^Strona \d+ z \d+/i.test(joinItems(its))) continue;
    if (d) { flush(); cur = { date: isoFrom(d), desc: [], kw: [], sal: [] }; }
    if (!cur) continue;
    if (desc.length) cur.desc.push(joinItems(desc));
    if (kw.length) cur.kw.push(joinItems(kw));
    if (sal.length) cur.sal.push(joinItems(sal));
  }
  flush();
  return rows;
}
// wariant 2 (zapasowy): szukanie dwóch kwot w tekście linii
function parseByText(pages) {
  const IGN = [/^Konto:/i, /^Zestawienie operacji/i, /^Data operacji\s+Operacja/i, /Dokument z dnia/i, /^Strona \d+ z \d+/i];
  const START = /^(\d{1,2}) (sty|lut|mar|kwi|maj|cze|lip|sie|wrz|paź|paz|lis|gru) (\d{4})\b\s*(.*)$/i;
  const rows = []; let cur = null;
  const flush = () => {
    if (!cur) return;
    const txt = cur.parts.join(' ').replace(/Data księgowania/gi, ' ');
    const m = txt.match(/(-?\d[\d ]*,\d{2}) ?([A-Z]{3}) (-?\d[\d ]*,\d{2}) ?[A-Z]{3}/);
    if (m) rows.push({ date: cur.date, desc: (txt.slice(0, m.index) + ' ' + txt.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim(), amount: toNum(m[1]), cur: m[2], saldo: toNum(m[3]) });
    cur = null;
  };
  for (const lines of pages) for (const its of lines) {
    const l = joinItems(its);
    if (IGN.some(r => r.test(l))) continue;
    const d = l.match(START);
    if (d) { flush(); cur = { date: isoFrom(d), parts: [d[4]] }; } else if (cur) cur.parts.push(l);
  }
  flush();
  return rows;
}
async function parsePdfFile(file) {
  await loadPdfJs();
  const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
  const pages = [];
  for (let p = 1; p <= pdf.numPages; p++) pages.push(pdfLineItems((await (await pdf.getPage(p)).getTextContent()).items));
  const a = parseByColumns(pages);
  return a.length ? a : parseByText(pages);
}
function tagMemory() {
  const m = {};
  state.data.expenses.forEach(e => {
    const k = e.mk || merchantKey(e.note); if (!k || !e.tags?.length) return;
    const c = (m[k] ||= {}); const t = e.tags.join(','); c[t] = (c[t] || 0) + 1;
  });
  return k => { const c = m[k]; return c ? Object.entries(c).sort((a, b) => b[1] - a[1])[0][0].split(',') : []; };
}
function prepareImport(rows, fileName) {
  const known = new Set([...state.data.expenses, ...state.data.incomes].map(x => x.importKey).filter(Boolean));
  const mem = tagMemory(), myFixed = state.data.fixed.filter(f => f.owner === addOwner()).map(f => f.amount);
  const prepared = rows.map(r => {
    const mk = merchantKey(r.desc), key = `${r.date}|${r.amount}|${r.saldo}|${r.desc.toUpperCase().slice(0, 40)}`;
    const looksFixed = r.amount < 0 && myFixed.some(a => Math.abs(a - Math.abs(r.amount)) < 0.01);
    return { ...r, mk, key, dup: known.has(key), tags: r.amount < 0 ? mem(mk) : [],
      checked: r.amount < 0 && r.cur === 'PLN' && !looksFixed, note: r.cur !== 'PLN' ? 'waluta ' + r.cur : looksFixed ? 'wygląda na stałą płatność – odznaczone' : '' };
  }).filter(r => r.amount !== 0);
  const t = new Date(); const sd = startDay();
  let b = new Date(t.getFullYear(), t.getMonth() - (t.getDate() < sd ? 2 : 1), sd);
  return { type: 'import', owner: addOwner(), fileName, rows: prepared.sort((a, b) => b.date.localeCompare(a.date)), from: isoOf(b.getFullYear(), b.getMonth(), b.getDate()) };
}
function importListHtml(m) {
  const vis = m.rows.map((r, i) => ({ r, i })).filter(({ r }) => !r.dup && r.date >= m.from);
  const dups = m.rows.filter(r => r.dup && r.date >= m.from).length, old = m.rows.filter(r => r.date < m.from).length;
  return `<datalist id="tags-dl">${allTags().map(t => `<option value="${esc(t)}">`).join('')}</datalist>
    <p class="muted small" style="margin-top:-8px">${vis.length} pozycji do przejrzenia${dups ? ` · pominięto ${dups} już zaimportowanych` : ''}${old ? ` · ${old} starszych niż wybrana data` : ''}.
    Odznacz to, czego nie chcesz (np. stałe płatności, które masz już w „Stałe”). Wpływy są domyślnie odznaczone.</p>
    ${vis.map(({ r, i }) => `<div class="imp-row" data-i="${i}" data-mk="${esc(r.mk)}">
      <input type="checkbox" ${r.checked ? 'checked' : ''} aria-label="Importuj">
      <div class="imp-main"><div class="small"><span class="muted">${esc(fmtShort(r.date))}</span> · ${esc(r.desc)}</div>
        ${r.note ? `<div class="small muted">${esc(r.note)}</div>` : ''}
        ${r.amount < 0 ? `<input type="text" class="imp-tags" list="tags-dl" autocapitalize="none" placeholder="hasztagi, po przecinku" value="${esc(r.tags.join(', '))}">` : ''}</div>
      <div class="imp-amt num ${r.amount < 0 ? 'neg' : 'pos'}">${r.amount < 0 ? '−' : '+'}${fmtMoney(Math.abs(r.amount))}</div></div>`).join('') || '<div class="empty">Brak nowych pozycji w tym zakresie.</div>'}`;
}
async function saveImport() {
  const m = state.modal, exp = [], inc = [];
  document.querySelectorAll('.imp-row').forEach(el => {
    if (!el.querySelector('input[type=checkbox]').checked) return;
    const r = m.rows[+el.dataset.i];
    if (r.amount < 0) {
      const tags = [...new Set((el.querySelector('.imp-tags')?.value || '').split(',').map(normTag).filter(Boolean))];
      exp.push({ amount: Math.abs(r.amount), date: r.date, note: r.desc, tags, mk: r.mk, importKey: r.key, source: 'pdf' });
    } else inc.push({ name: r.desc.slice(0, 60), amount: r.amount, kind: 'extra', type: 'Inne', recurring: false, date: r.date, importKey: r.key, source: 'pdf' });
  });
  if (!exp.length && !inc.length) return toast('Nic nie zaznaczono');
  await store.addMany('expenses', exp, m.owner); await store.addMany('incomes', inc, m.owner);
  closeModal(); toast(`Zaimportowano${m.owner && m.owner !== me() ? ' dla ' + nameOf(m.owner) : ''}: ${exp.length} wydatków${inc.length ? ', ' + inc.length + ' wpływów' : ''}`);
}
async function handlePdf(file) {
  if (!file) return;
  toast('Wczytuję PDF… (przy dłuższym wyciągu to chwilę potrwa)', 120000);
  try {
    const rows = await parsePdfFile(file);
    if (!rows.length) return toast('Nie rozpoznano transakcji w tym pliku. Czy to wyciąg z banku w formacie PDF (nie skan)?', 9000);
    document.querySelector('.toast')?.remove(); state.modal = prepareImport(rows, file.name); state.formTags = []; renderModal();
  } catch (e) { toast('Błąd PDF: ' + (e.message || e), 9000); }
}

/* ============ Przypomnienia w kalendarzu (.ics) ============ */
const icsEsc = t => String(t ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const ymd = iso => iso.replace(/-/g, '');
function nextFixedDate(f) {
  const st = toDate(f.date), every = f.every || 1, today = toDate(todayISO());
  for (let k = 0; k < 600; k++) {
    const y = st.getFullYear(), m = st.getMonth() + k * every, last = new Date(y, m + 1, 0).getDate();
    const d = new Date(y, m, Math.min(st.getDate(), last));
    if (d >= today) return isoOf(d.getFullYear(), d.getMonth(), d.getDate());
  }
  return f.date;
}
function icsEventFor(kind, x) {
  const yearly = kind === 'yearly';
  const start = yearly ? x.dueDate : nextFixedDate(x);
  const rule = yearly ? 'FREQ=YEARLY' : `FREQ=MONTHLY;INTERVAL=${x.every || 1}${x.endDate ? ';UNTIL=' + ymd(x.endDate) : ''}`;
  const title = `${yearly ? 'Opłata roczna' : 'Płatność'}: ${x.name} (${fmtMoney(x.amount)})`;
  return ['BEGIN:VEVENT', `UID:${kind}-${x.id}@budzet-domowy`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${ymd(start)}`, `RRULE:${rule}`, `SUMMARY:${icsEsc(title)}`,
    `DESCRIPTION:${icsEsc('Przypomnienie z aplikacji Budżet domowy. Po opłaceniu zaznacz „Opłacone” w aplikacji.')}`, 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(title + ' za 7 dni')}`, 'TRIGGER:-P6DT15H', 'END:VALARM',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(title + ' jutro')}`, 'TRIGGER:-PT15H', 'END:VALARM', 'END:VEVENT'].join('\r\n');
}
function downloadIcs(events, name) {
  if (!events.length) return toast('Brak pozycji do dodania');
  const txt = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Budzet domowy//PL', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Budżet – płatności', ...events, 'END:VCALENDAR'].join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob([txt], { type: 'text/calendar;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast('Pobrano plik kalendarza. Otwórz go, żeby dodać przypomnienia.', 6000);
}
function nextMonthlyDate(day) { // day: 'last' albo 1..28
  const t = toDate(todayISO());
  for (let k = 0; k < 14; k++) {
    const y = t.getFullYear(), m = t.getMonth() + k, last = new Date(y, m + 1, 0).getDate();
    const d = new Date(y, m, day === 'last' ? last : Math.min(+day, last));
    if (d >= t) return isoOf(d.getFullYear(), d.getMonth(), d.getDate());
  }
  return todayISO();
}
function makeReminder() {
  const title = document.getElementById('f-title').value.trim(), day = document.getElementById('f-day').value;
  if (!title) return toast('Wpisz treść przypomnienia');
  const offs = [0, 1, 2, 3].filter(n => document.getElementById('f-al-' + n).checked);
  if (!offs.length) return toast('Zaznacz co najmniej jeden termin alarmu');
  const alarm = n => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(title + (n ? ` (za ${n} ${n === 1 ? 'dzień' : 'dni'})` : ' (dziś)'))}`, `TRIGGER:${n ? `-P${n - 1}DT15H` : 'PT9H'}`, 'END:VALARM'].join('\r\n');
  const slug = (title + day).toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 40) || 'x';
  const ev = ['BEGIN:VEVENT', `UID:reminder-${slug}@budzet-domowy`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${ymd(nextMonthlyDate(day))}`, `RRULE:FREQ=MONTHLY;BYMONTHDAY=${day === 'last' ? -1 : +day}`,
    `SUMMARY:${icsEsc('🔔 ' + title)}`, 'TRANSP:TRANSPARENT', ...offs.map(alarm), 'END:VEVENT'].join('\r\n');
  closeModal(); downloadIcs([ev], 'budzet-przypomnienie.ics');
}
const myActiveFixed = () => state.data.fixed.filter(f => f.owner === viewUid() && (!f.endDate || f.endDate >= todayISO()));

const fab = (label, act) => `<button class="fab" data-act="${act}">${ICONS.plus}${label}</button>`;
const NAV = [['summary', 'Podsumowanie', 'home'], ['expenses', 'Wydatki', 'out'], ['incomes', 'Wpływy', 'inn'], ['yearly', 'Roczne', 'year'], ['settings', 'Ustawienia', 'cog']];

/* ============ formularze (arkusze) ============ */
const tagField = () => `<div class="field"><span>Hasztagi</span><div class="chips-in" id="chips"></div><div class="sugg" id="sugg"></div></div>`;
function tagUI() {
  const box = document.getElementById('chips'); if (!box) return;
  const inp = document.getElementById('tag-in'), val = inp ? inp.value : '';
  box.innerHTML = state.formTags.map(t => tagHtml(t, 'button', `type="button" data-act="rm-tag" data-t="${esc(t)}" title="Usuń"`)).join('') +
    `<input type="text" id="tag-in" placeholder="${state.formTags.length ? '' : 'np. jedzenie'}" autocomplete="off" autocapitalize="none" value="${esc(val)}">`;
  const q = normTag(val);
  const sug = allTags().filter(t => !state.formTags.includes(t) && (!q || t.includes(q))).slice(0, 10);
  document.getElementById('sugg').innerHTML = sug.map(t => tagHtml(t, 'button', `type="button" data-act="add-tag" data-t="${esc(t)}"`)).join('');
  if (inp || val) { const n = document.getElementById('tag-in'); n.focus(); n.setSelectionRange(val.length, val.length); }
}
function addTag(raw) { const t = normTag(raw); if (t && !state.formTags.includes(t)) state.formTags.push(t); }

function openModal(m) { state.modal = m; state.formTags = [...(m.item?.tags || [])]; renderModal(); tagUI(); if (m.type !== 'merge') document.getElementById('f-amount')?.focus(); }
function closeModal() { state.modal = null; document.getElementById('modal')?.remove(); render(); }
function renderModal() {
  document.getElementById('modal')?.remove();
  const m = state.modal; if (!m) return;
  const it = m.item || {};
  let body = '';
  if (m.type === 'expense') body = `<h3>${it.id ? 'Edytuj wydatek' : 'Nowy wydatek'}</h3>
    <label class="field"><span>Kwota (zł)</span><input class="amount-in num" id="f-amount" inputmode="decimal" type="text" placeholder="0,00" value="${it.amount ?? ''}" required></label>
    <label class="field"><span>Opis</span><input type="text" id="f-note" placeholder="Na co?" value="${esc(it.note || '')}"></label>
    ${tagField()}
    <label class="field"><span>Data</span><input type="date" id="f-date" value="${it.date || todayISO()}"></label>`;
  if (m.type === 'income') body = `<h3>${it.id ? 'Edytuj wpływ' : m.kind === 'main' ? 'Nowe wynagrodzenie' : 'Nowy dodatkowy wpływ'}</h3>
    <label class="field"><span>Nazwa</span><input type="text" id="f-name" value="${esc(it.name || (m.kind === 'main' ? 'Wynagrodzenie' : ''))}" placeholder="np. 800+" required></label>
    <label class="field"><span>Kwota netto (zł)</span><input class="amount-in num" id="f-amount" inputmode="decimal" type="text" placeholder="0,00" value="${it.amount ?? ''}" required></label>
    <label class="field"><span>Rodzaj</span><select id="f-type">${INCOME_TYPES.filter(t => m.kind === 'main' ? !t.startsWith('Świadczenie') : true).map(t => `<option ${t === (it.type || (m.kind === 'main' ? INCOME_TYPES[0] : INCOME_TYPES[4])) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" id="f-rec" ${it.id ? (it.recurring ? 'checked' : '') : 'checked'}> Powtarzaj co miesiąc</label>
    <label class="field"><span>Od kiedy / data wpływu</span><input type="date" id="f-date" value="${it.date || todayISO()}"></label>`;
  if (m.type === 'fixed') body = `<h3>${it.id ? 'Edytuj stały wydatek' : 'Nowy stały wydatek'}</h3>
    <p class="muted small" style="margin-top:-8px">Kwota, która jest zawsze taka sama (czynsz, rata, przedszkole). Zmienne rachunki dodawaj zwykłym wydatkiem.</p>
    <label class="field"><span>Nazwa</span><input type="text" id="f-name" value="${esc(it.name || '')}" placeholder="np. Czynsz" required></label>
    <label class="field"><span>Kwota jednej płatności (zł)</span><input class="amount-in num" id="f-amount" inputmode="decimal" type="text" placeholder="0,00" value="${it.amount ?? ''}" required></label>
    <label class="field"><span>Jak często</span><select id="f-every">${EVERY.map(([n, l]) => `<option value="${n}" ${n === (it.every || 1) ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    ${tagField()}
    <label class="field"><span>Data pierwszej płatności</span><input type="date" id="f-date" value="${it.date || todayISO()}"></label>`;
  if (m.type === 'yearly') body = `<h3>${it.id ? 'Edytuj opłatę roczną' : 'Nowa opłata roczna'}</h3>
    <label class="field"><span>Nazwa</span><input type="text" id="f-name" value="${esc(it.name || '')}" placeholder="np. OC samochodu" required></label>
    <label class="field"><span>Kwota roczna (zł)</span><input class="amount-in num" id="f-amount" inputmode="decimal" type="text" placeholder="0,00" value="${it.amount ?? ''}" required></label>
    <label class="field"><span>Najbliższy termin płatności</span><input type="date" id="f-date" value="${it.dueDate || todayISO()}"></label>
    ${tagField()}`;
  if (m.type === 'import') body = `<h3>Import z banku (PDF)</h3>
    <label class="field"><span>Importuj transakcje od daty</span><input type="date" id="imp-from" value="${m.from}"></label>
    <div id="imp-list">${importListHtml(m)}</div>`;
  if (m.type === 'reminder') body = `<h3>Własne przypomnienie</h3>
    <p class="muted small" style="margin-top:-8px">Pojawi się w kalendarzu telefonu i będzie się powtarzać co miesiąc.</p>
    <label class="field"><span>Treść</span><input type="text" id="f-title" value="${esc(m.title || '')}" placeholder="np. Wpisać rachunki do budżetu"></label>
    <label class="field"><span>Termin w miesiącu</span><select id="f-day"><option value="last" ${m.day === 'last' ? 'selected' : ''}>Ostatni dzień miesiąca</option>${Array.from({ length: 28 }, (_, i) => `<option value="${i + 1}" ${String(m.day) === String(i + 1) ? 'selected' : ''}>${i + 1}. dnia miesiąca</option>`).join('')}</select></label>
    <div class="field"><span>Alarmy</span>${[[3, '3 dni przed'], [2, '2 dni przed'], [1, '1 dzień przed'], [0, 'w dniu terminu']].map(([n, l]) => `<label class="check" style="margin:6px 0"><input type="checkbox" id="f-al-${n}" ${n > 0 ? 'checked' : ''}> ${l} (o 9:00)</label>`).join('')}</div>`;
  if (m.type === 'taglist') body = tagListHtml(m);
  if (m.type === 'merge') body = `<h3>Połącz hasztagi</h3><p class="muted small">Wszystkie wpisy z pierwszym hasztagiem dostaną drugi. Zmieniają się też wpisy drugiej osoby.</p>
    <label class="field"><span>Zamień…</span><select id="f-from">${allTags().map(t => `<option>${esc(t)}</option>`).join('')}</select></label>
    <label class="field"><span>…na</span><select id="f-to">${allTags().map(t => `<option>${esc(t)}</option>`).join('')}</select></label>`;
  const extra = (m.type === 'income' ? it.recurring : m.type === 'fixed') && it.id && !it.endDate ? `<button type="button" class="btn ghost" data-act="end-income">Zakończ od dziś</button>` : '';
  const pay = m.type === 'yearly' && it.id ? `<button type="button" class="btn ghost" data-act="paid">Opłacone → następny rok</button>` : '';
  const del = it.id ? `<button type="button" class="btn danger" data-act="delete">Usuń</button>` : '';
  const cal = (m.type === 'yearly' || m.type === 'fixed') && it.id ? `<button type="button" class="btn ghost" data-act="ics-one">📅 Przypomnienie w kalendarzu</button>` : '';
  const wrap = document.createElement('div'); wrap.id = 'modal'; wrap.className = 'scrim';
  wrap.innerHTML = `<form class="sheet ${m.type === 'import' ? 'wide' : ''}" data-form="${m.type}"><div class="grab"></div>${body}
    ${m.type === 'taglist' ? '<div class="actions" style="margin-top:14px"><button type="button" class="btn" data-act="close">Zamknij</button></div>' : `<div class="actions" style="flex-wrap:wrap">${pay}${extra}${cal}</div>
    <div class="actions ${m.type === 'import' ? 'sticky-actions' : ''}"><button type="button" class="btn ghost" data-act="close">Anuluj</button>${del}<button class="btn" type="submit">${m.type === 'import' ? 'Importuj zaznaczone' : m.type === 'reminder' ? 'Pobierz do kalendarza' : 'Zapisz'}</button></div>`}</form>`;
  wrap.addEventListener('mousedown', e => { if (e.target === wrap) closeModal(); });
  document.body.appendChild(wrap);
}

async function submitForm(type) {
  const m = state.modal, it = m.item || {}, g = id => document.getElementById(id)?.value;
  const pending = document.getElementById('tag-in')?.value; if (pending) addTag(pending);
  try {
    if (type === 'taglist') return closeModal();
    if (type === 'reminder') return makeReminder();
    if (type === 'import') { await saveImport(); return; }
    if (type === 'merge') {
      const from = g('f-from'), to = g('f-to'); if (from === to) return toast('Wybierz dwa różne hasztagi');
      for (const c of ['expenses', 'yearly', 'fixed']) for (const x of state.data[c]) if (x.tags?.includes(from))
        await store.update(c, x.id, { tags: [...new Set(x.tags.map(t => t === from ? to : t))] });
      toast('Połączono'); return closeModal();
    }
    const amount = parseAmount(g('f-amount')); if (!(amount > 0)) return toast('Wpisz poprawną kwotę');
    if (type === 'expense') {
      const o = { amount, note: g('f-note').trim(), date: g('f-date') || todayISO(), tags: [...state.formTags] };
      it.id ? await store.update('expenses', it.id, o) : await store.add('expenses', o, addOwner());
    }
    if (type === 'income') {
      const o = { amount, name: g('f-name').trim(), type: g('f-type'), kind: m.kind || it.kind, recurring: document.getElementById('f-rec').checked, date: g('f-date') || todayISO() };
      it.id ? await store.update('incomes', it.id, o) : await store.add('incomes', o, addOwner());
    }
    if (type === 'fixed') {
      const o = { amount, name: g('f-name').trim(), date: g('f-date') || todayISO(), every: +g('f-every') || 1, tags: [...state.formTags] };
      it.id ? await store.update('fixed', it.id, o) : await store.add('fixed', o, addOwner());
    }
    if (type === 'yearly') {
      const o = { amount, name: g('f-name').trim(), dueDate: g('f-date') || todayISO(), tags: [...state.formTags] };
      it.id ? await store.update('yearly', it.id, o) : await store.add('yearly', o, addOwner());
    }
    closeModal(); toast('Zapisano');
  } catch (e) { toast('Nie udało się zapisać: ' + (e.message || e)); }
}

/* ============ ekrany logowania ============ */
function authView() {
  const reg = state.authMode === 'register';
  return `<div class="auth"><h1>Budżet domowy</h1><p class="muted" style="margin:6px 0 28px">Tylko dla Waszej rodziny.</p>
  <form data-form="auth"><label class="field"><span>E-mail</span><input type="email" id="a-mail" autocomplete="email" required></label>
  <label class="field"><span>Hasło</span><input type="password" id="a-pass" autocomplete="${reg ? 'new-password' : 'current-password'}" minlength="6" required></label>
  <div class="err">${esc(state.authErr)}</div>
  <button class="btn block" type="submit">${reg ? 'Załóż konto' : 'Zaloguj się'}</button></form>
  <button class="btn ghost block" style="margin-top:10px" data-act="google">Zaloguj przez Google</button>
  <p class="small muted" style="text-align:center;margin-top:20px"><a href="#" data-act="auth-mode" style="color:var(--green);font-weight:600">${reg ? 'Mam już konto' : 'Pierwsze logowanie? Załóż konto'}</a></p></div>`;
}
const errorView = () => `<div class="auth"><h1>Coś poszło nie tak</h1><p class="muted" style="margin:6px 0 16px">Nie udało się wczytać rodziny dla ${esc(state.user?.email)}.</p>
  <p class="small" style="word-break:break-word">${esc(state.authErr)}</p>
  <button class="btn block" data-act="reload">Spróbuj ponownie</button>
  <div style="margin-top:12px"><button class="btn ghost block" data-act="logout">Wyloguj się</button></div></div>`;
const setupView = () => `<div class="auth"><h1>Witaj!</h1><p class="muted" style="margin:6px 0 24px">Nie ma jeszcze rodziny powiązanej z adresem <b>${esc(state.user.email)}</b>. <b>Jeśli rodzina już istnieje</b>, wyloguj się i zaloguj właściwym adresem, nie zakładaj nowej. Jeśli to Twoje pierwsze uruchomienie, załóż ją teraz (druga osoba dołączy przez zaproszenie).</p>
  <form data-form="setup"><label class="field"><span>Imię (jak ma Cię widzieć rodzina)</span><input type="text" id="c-me" value="${esc(state.user.name)}" required></label>
  <label class="field"><span>Nazwa rodziny</span><input type="text" id="c-name" value="Nasza rodzina" required></label>
  <label class="field"><span>E-mail drugiej osoby (opcjonalnie, można później)</span><input type="email" id="c-partner"></label>
  <button class="btn block" type="submit">Utwórz</button></form>
  <div style="margin-top:12px"><button class="btn ghost block" data-act="diag">Diagnostyka</button><pre id="diag" class="small" style="white-space:pre-wrap;word-break:break-word"></pre></div>
  <div style="margin-top:12px"><button class="btn ghost block" data-act="logout">Wyloguj się</button></div></div>`;

/* ============ render ============ */
function render() {
  if (state.modal) return; // nie przerysowuj pod otwartym formularzem
  let html = '';
  if (state.screen === 'loading') html = '<div class="splash"><img src="icon-512.png" alt="" width="112" height="112"><div class="serif">Budżet</div></div>';
  else if (state.screen === 'login') html = authView();
  else if (state.screen === 'setup') html = setupView();
  else if (state.screen === 'error') html = errorView();
  else {
    const views = { summary: summaryView, expenses: expensesView, incomes: incomesView, yearly: yearlyView, settings: settingsView, snake: snakeView };
    const badge = dueSoon().length;
    html = `${DEMO ? '<div class="banner">Tryb podglądu – dane tylko w tej przeglądarce</div>' : ''}
    <div class="shell"><main class="main">${views[state.view]()}</main>
    <nav class="nav"><div class="brand">Budżet</div>${NAV.map(([k, l, i]) => `<button class="${state.view === k ? 'on' : ''}" data-act="nav" data-v="${k}">${ICONS[i]}<span>${l}</span>${k === 'yearly' && badge ? `<span class="badge">${badge}</span>` : ''}</button>`).join('')}</nav></div>`;
  }
  const pink = pinkMode();
  document.documentElement.toggleAttribute('data-pink', pink);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', pink ? '#FCEFF2' : '#FAF6EF');
  const y = window.scrollY;
  $app.innerHTML = html; window.scrollTo(0, y);
  if (state.view === 'snake' && state.screen === 'app') snakeUI();
}
// pole wyboru pliku musi leżeć poza #app, bo ekran bywa przerysowywany, gdy telefon wraca z okna wyboru pliku
const pdfInput = Object.assign(document.createElement('input'), { type: 'file', id: 'pdf-in', accept: 'application/pdf,.pdf', hidden: true });
document.body.appendChild(pdfInput);
let toastT;
function toast(msg, ms = 2600) { document.querySelector('.toast')?.remove(); const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); clearTimeout(toastT); toastT = setTimeout(() => t.remove(), ms); }

/* ============ zdarzenia ============ */
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, id = el.dataset.id;
  const find = (c, i) => state.data[c].find(x => x.id === i);
  if (a === 'auth-mode') { e.preventDefault(); state.authMode = state.authMode === 'login' ? 'register' : 'login'; state.authErr = ''; return render(); }
  if (a === 'google') { try { await store.google(); } catch (er) { state.authErr = er.message; render(); } return; }
  if (a === 'open-snake') { snakeReset(); state.view = 'snake'; return render(); }
  if (a === 'snake-back') { snakeStop(); state.view = 'settings'; return render(); }
  if (a === 'snake-toggle') return snakeToggle();
  if (a === 'snake-dir') return snakeSetDir(el.dataset.d);
  if (a === 'nav') { selReset(); snakeStop(); state.view = el.dataset.v; state.viewUid = null; state.offset = 0; return render(); }
  if (a === 'sel-toggle') { const k = el.dataset.k; state.sel.has(k) ? state.sel.delete(k) : state.sel.add(k); return render(); }
  if (a === 'sel-all') { document.querySelectorAll('.row[data-k]').forEach(r => state.sel.add(r.dataset.k)); return render(); }
  if (a === 'sel-cancel') { selReset(); return render(); }
  if (a === 'sel-delete') {
    const keys = [...state.sel]; if (!keys.length) return;
    if (!confirm(`Na pewno usunąć zaznaczone pozycje (${keys.length})? Tego nie da się cofnąć.`)) return;
    let ok = 0;
    for (const k of keys) { const [c, ...r] = k.split(':'); try { await store.remove(c, r.join(':')); ok++; } catch (er) { console.error(er); } }
    selReset(); toast(ok === keys.length ? `Usunięto: ${ok}` : `Usunięto ${ok} z ${keys.length} – reszty nie udało się usunąć`); return render();
  }
  if (a === 'sum-tab') { state.sumTab = el.dataset.t; return render(); }
  if (a === 'cmp-mode') { state.cmpMode = el.dataset.m; return render(); }
  if (a === 'cmp-pick') { const t = el.dataset.t, i = state.cmpTags.indexOf(t); if (i >= 0) state.cmpTags.splice(i, 1); else state.cmpTags = [...state.cmpTags, t].slice(-2); return render(); }
  if (a === 'cmp-clear') { state.cmpTags = []; return render(); }
  if (a === 'scope') { state.scope = el.dataset.s; return render(); }
  if (a === 'toggle-lock') { state.unlocked = !state.unlocked; toast(state.unlocked ? 'Edycja danych drugiej osoby włączona' : 'Zablokowane – tylko do odczytu'); return render(); }
  if (a === 'claim-admin') { await store.setFamily({ adminUid: me() }); toast('Jesteś opiekunem budżetu'); return render(); }
  if (a === 'person') { selReset(); state.viewUid = el.dataset.uid; return render(); }
  if (a === 'prev') { selReset(); state.offset--; return render(); }
  if (a === 'next') { selReset(); state.offset++; return render(); }
  if (a === 'add-expense') return openModal({ type: 'expense' });
  if (a === 'edit-expense') return openModal({ type: 'expense', item: find('expenses', id) });
  if (a === 'tag-list') { state.formTags = []; state.modal = { type: 'taglist', tag: el.dataset.t, scope: el.dataset.scope || state.scope, period: currentPeriod() }; return renderModal(); }
  if (a === 'add-reminder') return openModal({ type: 'reminder', day: el.dataset.day || 'last', title: el.dataset.title || '' });
  if (a === 'ics-one') { const it = state.modal.item, k = state.modal.type; return downloadIcs([icsEventFor(k, it)], `przypomnienie-${k}.ics`); }
  if (a === 'ics-yearly') return downloadIcs(state.data.yearly.filter(y => y.owner === viewUid()).map(y => icsEventFor('yearly', y)), 'budzet-oplaty-roczne.ics');
  if (a === 'ics-fixed') return downloadIcs(myActiveFixed().map(f => icsEventFor('fixed', f)), 'budzet-stale-platnosci.ics');
  if (a === 'import-pdf') return document.getElementById('pdf-in')?.click();
  if (a === 'add-fixed') return openModal({ type: 'fixed' });
  if (a === 'edit-fixed') return openModal({ type: 'fixed', item: find('fixed', id) });
  if (a === 'add-income') return openModal({ type: 'income', kind: el.dataset.kind });
  if (a === 'edit-income') { const it = find('incomes', id); return openModal({ type: 'income', item: it, kind: it.kind }); }
  if (a === 'add-yearly') return openModal({ type: 'yearly' });
  if (a === 'edit-yearly') return openModal({ type: 'yearly', item: find('yearly', id) });
  if (a === 'merge-tags') { if (allTags().length < 2) return toast('Potrzebne są co najmniej dwa hasztagi'); return openModal({ type: 'merge' }); }
  if (a === 'close') { closeModal(); return render(); }
  if (a === 'add-tag') { addTag(el.dataset.t); document.getElementById('tag-in').value = ''; return tagUI(); }
  if (a === 'rm-tag') { state.formTags = state.formTags.filter(t => t !== el.dataset.t); return tagUI(); }
  if (a === 'delete') {
    if (!confirm('Na pewno usunąć?')) return;
    const c = { expense: 'expenses', income: 'incomes', yearly: 'yearly', fixed: 'fixed' }[state.modal.type];
    await store.remove(c, state.modal.item.id); closeModal(); return render();
  }
  if (a === 'end-income') { await store.update(state.modal.type === 'fixed' ? 'fixed' : 'incomes', state.modal.item.id, { endDate: todayISO() }); closeModal(); return render(); }
  if (a === 'paid') { const y = state.modal.item, d = toDate(y.dueDate); await store.update('yearly', y.id, { dueDate: isoOf(d.getFullYear() + 1, d.getMonth(), d.getDate()) }); closeModal(); toast('Termin przesunięty o rok'); return render(); }
  if (a === 'theme') { const v = el.dataset.v; v === 'auto' ? localStorage.removeItem('budzet-theme') : localStorage.setItem('budzet-theme', v); applyTheme(); return render(); }
  if (a === 'save-settings') {
    const name = document.getElementById('s-name').value.trim(), day = +document.getElementById('s-day').value;
    if (name && name !== state.user.name) await store.setMyName(name);
    await store.setFamily({ startDay: day }); toast('Zapisano'); return render();
  }
  if (a === 'rm-email') {
    const e = el.dataset.e;
    if (cleanEmail(e) === cleanEmail(state.user.email)) return toast('Nie można usunąć własnego adresu');
    if (!confirm('Usunąć dostęp dla ' + e + '?')) return;
    try { await store.setFamily({ allowedEmails: (state.family.allowedEmails || []).filter(x => x !== e) }); toast('Usunięto'); } catch (er) { toast('Nie udało się: ' + er.message); }
    return render();
  }
  if (a === 'fix-emails') {
    const list = [...new Set((state.family.allowedEmails || []).map(cleanEmail).filter(Boolean))];
    try { await store.setFamily({ allowedEmails: list }); toast('Adresy poprawione'); } catch (er) { toast('Nie udało się: ' + er.message); }
    return render();
  }
  if (a === 'invite') { const v = document.getElementById('s-invite').value.trim(); if (!v) return; await store.invite(v); toast('Dodano'); return render(); }
  if (a === 'diag') { el.textContent = 'Sprawdzam…'; const t = await store.diag(); el.textContent = 'Diagnostyka'; document.getElementById('diag').textContent = t; return; }
  if (a === 'reload') return location.reload();
  if (a === 'logout') return store.signOut();
  if (a === 'demo-user') return store.switchUser(el.dataset.uid);
  if (a === 'demo-reset') { if (confirm('Przywrócić dane przykładowe?')) store.resetDemo(); }
});
document.addEventListener('submit', async e => {
  const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault();
  const t = f.dataset.form;
  if (t === 'auth') {
    const mail = document.getElementById('a-mail').value.trim(), pass = document.getElementById('a-pass').value;
    try { state.authErr = ''; state.authMode === 'register' ? await store.register(mail, pass) : await store.login(mail, pass); }
    catch (er) { state.authErr = ({ 'auth/invalid-credential': 'Zły e-mail lub hasło', 'auth/email-already-in-use': 'To konto już istnieje – zaloguj się', 'auth/weak-password': 'Hasło za krótkie (min. 6 znaków)' })[er.code] || er.message; render(); }
    return;
  }
  if (t === 'setup') { state.user.name = document.getElementById('c-me').value.trim(); return store.createFamily(document.getElementById('c-name').value.trim(), document.getElementById('c-partner').value.trim()); }
  submitForm(t);
});
document.addEventListener('change', e => {
  if (e.target.id === 'pdf-in') { const inp = e.target, f = inp.files[0]; handlePdf(f).finally(() => { inp.value = ''; }); }
  else if (e.target.id === 'imp-from' && state.modal?.type === 'import') { state.modal.from = e.target.value; document.getElementById('imp-list').innerHTML = importListHtml(state.modal); }
  else if (e.target.classList?.contains('imp-tags')) { // te same sklepy dostają te same hasztagi
    const mk = e.target.closest('.imp-row').dataset.mk;
    if (mk) document.querySelectorAll('.imp-row').forEach(r => { if (r.dataset.mk === mk && r !== e.target.closest('.imp-row')) { const i = r.querySelector('.imp-tags'); if (i && !i.dataset.touched) i.value = e.target.value; } });
    e.target.dataset.touched = '1';
  }
});
document.addEventListener('input', e => { if (e.target.id === 'tag-in') tagUI(); });
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList?.contains('tagrow')) { e.preventDefault(); e.target.click(); return; }
  if (e.target.id !== 'tag-in') return;
  if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(e.target.value); e.target.value = ''; tagUI(); }
  else if (e.key === 'Backspace' && !e.target.value && state.formTags.length) { state.formTags.pop(); tagUI(); }
});
document.addEventListener('keydown', e => {
  if (state.view !== 'snake' || state.modal) return;
  const k = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' }[e.key];
  if (k) { e.preventDefault(); snakeSetDir(k); } else if (e.key === ' ') { e.preventDefault(); snakeToggle(); }
});
let swipe = null;
document.addEventListener('touchstart', e => { if (e.target.id === 'snake') swipe = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }, { passive: true });
document.addEventListener('touchend', e => {
  if (!swipe) return; const t = e.changedTouches[0], dx = t.clientX - swipe.x, dy = t.clientY - swipe.y; swipe = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  snakeSetDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
}, { passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

function applyTheme() {
  const t = localStorage.getItem('budzet-theme');
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
}
applyTheme();

/* ============ start ============ */
(async () => {
  store = DEMO ? demoStore() : firebaseStore();
  if (DEMO) store.subscribe(onData);
  render();
  try { await store.init(); } catch (e) { $app.innerHTML = `<div class="auth"><h1>Błąd</h1><p>${esc(e.message)}</p></div>`; }
})();

// przesunięcie palcem w bok na ekranie Podsumowanie przełącza „Podsumowanie” ↔ „Zestawienia”
let sw2 = null;
document.addEventListener('touchstart', e => { sw2 = (state.view === 'summary' && !state.modal && !e.target.closest('.seg,.donut-wrap')) ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
document.addEventListener('touchend', e => {
  if (!sw2) return; const t = e.changedTouches[0], dx = t.clientX - sw2.x, dy = t.clientY - sw2.y; sw2 = null;
  if (Math.abs(dx) < 70 || Math.abs(dy) > 50) return;
  const want = dx < 0 ? 'compare' : 'overview';
  if (state.sumTab !== want) { state.sumTab = want; render(); }
}, { passive: true });

// długie przytrzymanie wiersza wydatku/wpływu włącza zaznaczanie wielu pozycji
let lp = null, lpFired = false;
document.addEventListener('pointerdown', e => {
  const row = e.target.closest?.('.row[data-k]');
  if (!row || state.selMode || !['expenses', 'incomes'].includes(state.view) || e.button > 0) return;
  const x = e.clientX, y = e.clientY;
  clearTimeout(lp?.t);
  lp = { x, y, t: setTimeout(() => {
    lp = null; lpFired = true; navigator.vibrate?.(25);
    state.selMode = true; state.sel = new Set([row.dataset.k]); render();
  }, 550) };
});
document.addEventListener('pointermove', e => { if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 10) { clearTimeout(lp.t); lp = null; } });
['pointerup', 'pointercancel', 'pointerleave'].forEach(t => document.addEventListener(t, () => { if (lp) { clearTimeout(lp.t); lp = null; } setTimeout(() => { lpFired = false; }, 400); }));
// po długim przytrzymaniu nie wykonuj zwykłego kliknięcia (otwarcia edycji)
document.addEventListener('click', e => { if (lpFired) { e.stopImmediatePropagation(); e.preventDefault(); lpFired = false; } }, true);
document.addEventListener('contextmenu', e => { if (e.target.closest?.('.row[data-k]')) e.preventDefault(); });
