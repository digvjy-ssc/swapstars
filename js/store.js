// Data layer. Two interchangeable stores with the same methods:
//   LocalStore    — demo mode, everything in this browser's localStorage
//   FirebaseStore — live mode, Firebase Anonymous Auth + Cloud Firestore
//
// Every record uses plain millisecond timestamps when handed to the UI.

const LS = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); },
};
const rid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)).replace(/-/g, '').slice(0, 16);
export const convIdFor = (a, b) => [a, b].sort().join('_');

class Emitter {
  constructor() { this.m = new Map(); }
  on(k, f) { if (!this.m.has(k)) this.m.set(k, new Set()); this.m.get(k).add(f); return () => this.m.get(k)?.delete(f); }
  emit(k) { this.m.get(k)?.forEach((f) => f()); }
}

// ------------------------------------------------------------------ demo
const DEMO_TRADERS = [
  { uid: 'demo-1', name: 'TurboStriker27', avatar: '🦁' },
  { uid: 'demo-2', name: 'CosmicKeeper08', avatar: '🚀' },
  { uid: 'demo-3', name: 'LuckyNutmeg44', avatar: '🦊' },
  { uid: 'demo-4', name: 'GoldenRabona19', avatar: '🐯' },
  { uid: 'demo-5', name: 'ElectricVolley63', avatar: '⚡' },
];
// Bump this when the demo cards change, so returning visitors see the new set.
const SEED_VERSION = 2;
// Hall of Fame names are legends Topps announced for its 2025/26 Hall of Fame cards.
// Base/Star cards use well-known players with their 2025/26 clubs. The rarest frames
// (100 Club, Black Edge, Infinite) keep made-up names, because we couldn't confirm
// exactly which players appear on those cards.
function seed() {
  const now = Date.now();
  const s = [
    ['demo-4', 'Steven Gerrard', 'Liverpool', 'hof', '', 'Mint', 'Any Infinite card'],
    ['demo-1', 'Didier Drogba', 'Chelsea', 'hof', '', 'Good', 'Black Edge + a Star Player'],
    ['demo-5', 'Ronaldinho', 'FC Barcelona', 'hof', '', 'Mint', 'Another Hall of Fame'],
    ['demo-2', 'Gareth Bale', 'Real Madrid', 'hof', '', 'Good', '2 Limited Editions'],
    ['demo-3', 'Bastian Schweinsteiger', 'Bayern Munich', 'hof', '', 'Okay', 'Any 100 Club'],
    ['demo-4', 'Wesley Sneijder', 'Inter', 'hof', '', 'Good', 'Man of the Match cards'],
    ['demo-5', 'Neymar Jr', 'FC Barcelona', 'hof', '', 'Mint', 'Infinite or Black Edge'],
    ['demo-1', 'Erling Haaland', 'Manchester City', 'star', '', 'Mint', 'Any Hall of Fame'],
    ['demo-2', 'Mohamed Salah', 'Liverpool', 'star', '', 'Good', 'Star Players'],
    ['demo-3', 'Bukayo Saka', 'Arsenal', 'base', '', 'Mint', 'Chelsea players'],
    ['demo-4', 'Cole Palmer', 'Chelsea', 'base', '', 'Good', 'Arsenal players'],
    ['demo-5', 'Declan Rice', 'Arsenal', 'base', '', 'Okay', 'Any Limited Edition'],
    ['demo-2', 'Wall Keeper', 'Sample City', 'blackedge', '212', 'Good', '2 Limited Editions'],
    ['demo-3', 'Speedy Winger', 'Practice Rovers', 'infinite', '1', 'Mint', 'Hall of Fame + Black Edge'],
    ['demo-1', 'Captain Classic', 'Example Athletic', '100club', '100', 'Mint', 'Infinite or 100 Club'],
  ];
  return s.map(([uid, player, club, type, number, condition, wants], i) => {
    const t = DEMO_TRADERS.find((d) => d.uid === uid);
    return { id: `seed${i}`, ownerUid: uid, ownerName: t.name, ownerAvatar: t.avatar, player, club, type, number, condition, wants, image: '', status: 'open', createdAt: now - (i + 1) * 3_600_000 };
  });
}
const DEMO_REPLIES = [
  'Hi! Yes it\'s still up for swap 😀',
  'Ooh nice! Which cards have you got spare?',
  'Deal! 🤝 (I\'m a pretend demo trader — when the site owner turns on live mode you\'ll chat with real collectors.)',
  'Cool, thanks! Remember to ask a grown-up to help with the swap 👍',
];

export class LocalStore {
  constructor() { this.mode = 'demo'; this.em = new Emitter(); this.replyN = 0; }

  async init() {
    let uid = LS.get('ss_uid');
    if (!uid) { uid = `me-${rid()}`; LS.set('ss_uid', uid); }
    this.uid = uid;
    if (LS.get('ss_seedv') !== SEED_VERSION) {
      // Replace old demo cards but keep the visitor's own cards.
      const own = LS.get('ss_listings', []).filter((l) => !String(l.ownerUid).startsWith('demo-'));
      LS.set('ss_listings', [...seed(), ...own]);
      LS.set('ss_seedv', SEED_VERSION);
    }
    // Keep tabs in sync.
    window.addEventListener('storage', (e) => {
      if (e.key === 'ss_listings') this.em.emit('listings');
      if (e.key === 'ss_convs') this.em.emit('convs');
      if (e.key?.startsWith('ss_msgs_')) this.em.emit(e.key);
    });
    return uid;
  }

  #save(k, v) {
    try { LS.set(k, v); } catch { throw new Error('This browser\'s storage is full — remove an old card or use a smaller photo.'); }
  }

  subscribeListings(cb) {
    const f = () => cb(LS.get('ss_listings', []).sort((a, b) => b.createdAt - a.createdAt));
    f();
    return this.em.on('listings', f);
  }

  async addListing(d, me) {
    const all = LS.get('ss_listings', []);
    all.push({ ...d, id: rid(), ownerUid: this.uid, ownerName: me.name, ownerAvatar: me.avatar, status: 'open', createdAt: Date.now() });
    this.#save('ss_listings', all);
    this.em.emit('listings');
  }

  async setListingStatus(id, status) {
    const all = LS.get('ss_listings', []);
    const l = all.find((x) => x.id === id && x.ownerUid === this.uid);
    if (l) { l.status = status; this.#save('ss_listings', all); this.em.emit('listings'); }
  }

  async deleteListing(id) {
    this.#save('ss_listings', LS.get('ss_listings', []).filter((x) => !(x.id === id && x.ownerUid === this.uid)));
    this.em.emit('listings');
  }

  async openConversation(other, me, listingTitle) {
    const id = convIdFor(this.uid, other.uid);
    const convs = LS.get('ss_convs', []);
    let c = convs.find((x) => x.id === id);
    if (!c) {
      c = { id, members: [this.uid, other.uid].sort(), names: {}, avatars: {}, lastText: '', lastFrom: '', updatedAt: Date.now() };
      convs.push(c);
    }
    c.names[this.uid] = me.name; c.avatars[this.uid] = me.avatar;
    c.names[other.uid] = other.name; c.avatars[other.uid] = other.avatar;
    c.listingTitle = listingTitle;
    this.#save('ss_convs', convs);
    this.em.emit('convs');
    return id;
  }

  subscribeConversations(cb) {
    const f = () => cb(LS.get('ss_convs', []).filter((c) => c.members.includes(this.uid)).sort((a, b) => b.updatedAt - a.updatedAt));
    f();
    return this.em.on('convs', f);
  }

  subscribeMessages(cid, cb) {
    const key = `ss_msgs_${cid}`;
    const f = () => cb(LS.get(key, []));
    f();
    return this.em.on(key, f);
  }

  #push(cid, from, text) {
    const key = `ss_msgs_${cid}`;
    const msgs = LS.get(key, []);
    msgs.push({ id: rid(), from, text, createdAt: Date.now() });
    this.#save(key, msgs.slice(-300));
    const convs = LS.get('ss_convs', []);
    const c = convs.find((x) => x.id === cid);
    if (c) { c.lastText = text; c.lastFrom = from; c.updatedAt = Date.now(); this.#save('ss_convs', convs); }
    this.em.emit(key); this.em.emit('convs');
  }

  async sendMessage(cid, text) {
    this.#push(cid, this.uid, text);
    const other = cid.split('_').find((u) => u !== this.uid);
    if (other?.startsWith('demo-')) {
      const reply = DEMO_REPLIES[this.replyN++ % DEMO_REPLIES.length];
      setTimeout(() => this.#push(cid, other, reply), 1200);
    }
  }

  async report(r) {
    const all = LS.get('ss_reports', []);
    all.push({ ...r, by: this.uid, createdAt: Date.now() });
    this.#save('ss_reports', all.slice(-100));
  }

  async visits(countThisVisit) {
    let n = LS.get('ss_views', 0);
    if (countThisVisit) { n += 1; LS.set('ss_views', n); }
    return n;
  }
}

// ------------------------------------------------------------------ live
const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
const ms = (ts) => (ts?.toMillis ? ts.toMillis() : Date.now());

export class FirebaseStore {
  constructor(config) { this.mode = 'live'; this.config = config; }

  async init() {
    const [app, auth, fs] = await Promise.all([
      import(`${FB}firebase-app.js`),
      import(`${FB}firebase-auth.js`),
      import(`${FB}firebase-firestore.js`),
    ]);
    this.fs = fs;
    const fbApp = app.initializeApp(this.config);
    this.db = fs.getFirestore(fbApp);
    const a = auth.getAuth(fbApp);
    await auth.setPersistence(a, auth.browserLocalPersistence);
    const user = a.currentUser || (await new Promise((res) => {
      const off = auth.onAuthStateChanged(a, (u) => { off(); res(u); });
    })) || (await auth.signInAnonymously(a)).user;
    this.uid = user.uid;
    return this.uid;
  }

  subscribeListings(cb) {
    const { collection, query, orderBy, limit, onSnapshot } = this.fs;
    const q = query(collection(this.db, 'listings'), orderBy('createdAt', 'desc'), limit(300));
    return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data(), createdAt: ms(d.data().createdAt) }))),
      (err) => console.error('listings', err));
  }

  async addListing(d, me) {
    const { collection, addDoc, serverTimestamp } = this.fs;
    await addDoc(collection(this.db, 'listings'), {
      ...d, ownerUid: this.uid, ownerName: me.name, ownerAvatar: me.avatar, status: 'open', createdAt: serverTimestamp(),
    });
  }

  async setListingStatus(id, status) {
    const { doc, updateDoc } = this.fs;
    await updateDoc(doc(this.db, 'listings', id), { status });
  }

  async deleteListing(id) {
    const { doc, deleteDoc } = this.fs;
    await deleteDoc(doc(this.db, 'listings', id));
  }

  async openConversation(other, me, listingTitle) {
    const { doc, getDoc, setDoc, updateDoc, serverTimestamp } = this.fs;
    const id = convIdFor(this.uid, other.uid);
    const ref = doc(this.db, 'conversations', id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        members: [this.uid, other.uid].sort(),
        names: { [this.uid]: me.name, [other.uid]: other.name },
        avatars: { [this.uid]: me.avatar, [other.uid]: other.avatar },
        listingTitle, lastText: '', lastFrom: '', updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, { listingTitle, [`names.${this.uid}`]: me.name, [`avatars.${this.uid}`]: me.avatar });
    }
    return id;
  }

  subscribeConversations(cb) {
    const { collection, query, where, onSnapshot } = this.fs;
    const q = query(collection(this.db, 'conversations'), where('members', 'array-contains', this.uid));
    return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data(), updatedAt: ms(d.data().updatedAt) }))
      .sort((a, b) => b.updatedAt - a.updatedAt)), (err) => console.error('convs', err));
  }

  subscribeMessages(cid, cb) {
    const { collection, query, orderBy, limitToLast, onSnapshot } = this.fs;
    const q = query(collection(this.db, 'conversations', cid, 'messages'), orderBy('createdAt'), limitToLast(300));
    return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data(), createdAt: ms(d.data().createdAt) }))),
      (err) => console.error('msgs', err));
  }

  async sendMessage(cid, text) {
    const { doc, collection, writeBatch, serverTimestamp } = this.fs;
    const b = writeBatch(this.db);
    b.set(doc(collection(this.db, 'conversations', cid, 'messages')), { from: this.uid, text, createdAt: serverTimestamp() });
    b.update(doc(this.db, 'conversations', cid), { lastText: text, lastFrom: this.uid, updatedAt: serverTimestamp() });
    await b.commit();
  }

  async report(r) {
    const { collection, addDoc, serverTimestamp } = this.fs;
    await addDoc(collection(this.db, 'reports'), { ...r, by: this.uid, createdAt: serverTimestamp() });
  }

  async visits(countThisVisit) {
    const { doc, getDoc, setDoc, updateDoc, increment } = this.fs;
    const ref = doc(this.db, 'stats', 'site');
    if (countThisVisit) {
      try { await updateDoc(ref, { views: increment(1) }); }
      catch { try { await setDoc(ref, { views: 1 }); } catch { /* counter is optional */ } }
    }
    const snap = await getDoc(ref);
    return snap.exists() ? snap.data().views : 0;
  }
}

export async function createStore(config) {
  if (config && config.projectId) {
    try {
      const s = new FirebaseStore(config);
      await s.init();
      return s;
    } catch (e) {
      console.error('Firebase failed, falling back to demo mode', e);
    }
  }
  const s = new LocalStore();
  s.fellBack = Boolean(config && config.projectId);
  await s.init();
  return s;
}
