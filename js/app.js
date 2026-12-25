import { FIREBASE_CONFIG, SITE } from './config.js';
import { checkText } from './safety.js';
import { TIERS, TIER_IDS, SPECIAL, tierInfo, el, renderCard, processPhoto } from './cards.js';
import { createStore } from './store.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const LS = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};

const AVATARS = ['⚽', '🦁', '🐯', '🦅', '🐺', '🦊', '🐉', '🚀', '⚡', '🔥', '🌟', '🏆', '🐬', '🦈', '🐼', '🤖'];
const ADJ = ['Speedy', 'Golden', 'Mighty', 'Super', 'Turbo', 'Cosmic', 'Lucky', 'Thunder', 'Ninja', 'Rocket', 'Electric', 'Flying', 'Epic', 'Brave', 'Shiny', 'Clever'];
const NOUN = ['Striker', 'Keeper', 'Winger', 'Captain', 'Playmaker', 'Defender', 'Dribbler', 'Volley', 'Header', 'FreeKick', 'HatTrick', 'Nutmeg', 'Rabona', 'Scorer', 'Sweeper', 'Rocket'];
const QUICK = [
  'Hi! Is this card still up for swap? 😀',
  'What would you want for it?',
  'I have a Limited Edition to swap',
  'I have a Black Edge to swap',
  'Would you swap 2 for 1?',
  'Deal! 🤝 I\'ll ask my grown-up to help',
  'No thanks, good luck! 👍',
];

const state = {
  store: null,
  profile: LS.get('ss_profile', null),
  blocked: new Set(LS.get('ss_blocked', [])),
  seen: LS.get('ss_seen', {}),
  listings: [],
  convs: [],
  activeConv: null,
  unsubMsgs: null,
  lastMsgAt: 0,
  lastListingAt: LS.get('ss_lastListingAt', 0),
  strikes: 0,
  filter: { q: '', tier: 'all', special: false, mine: false },
  pendingDraft: '',
};

// ---------------------------------------------------------------- toasts
function toast(msg, kind = 'ok') {
  const t = el('div', { class: `toast ${kind}`, role: kind === 'err' ? 'alert' : 'status', text: msg });
  $('#toasts').append(t);
  setTimeout(() => t.classList.add('out'), 3800);
  setTimeout(() => t.remove(), 4400);
}

// ---------------------------------------------------------------- router
const PAGES = ['home', 'market', 'add', 'messages', 'safety', 'about'];
function route() {
  const [page, arg] = location.hash.replace(/^#/, '').split('/');
  const p = PAGES.includes(page) ? page : 'home';
  $$('.page').forEach((s) => { s.hidden = s.dataset.page !== p; });
  $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === p));
  if (p === 'messages') openChat(arg && /^[\w-]+$/.test(arg) ? arg : state.activeConv);
  if (p === 'market') renderMarket();
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- gate
function randomNick() {
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  return `${pick(ADJ)}${pick(NOUN)}${String(Math.floor(Math.random() * 90) + 10)}`;
}

function showGate(editOnly = false) {
  const dlg = $('#gate');
  const steps = $$('.gate-step', dlg);
  const go = (n) => steps.forEach((s) => { s.hidden = s.dataset.step !== String(n); });
  let nick = state.profile?.name || randomNick();
  let avatar = state.profile?.avatar || AVATARS[0];
  const a = 6 + Math.floor(Math.random() * 7);
  const b = 6 + Math.floor(Math.random() * 7);
  const c = 11 + Math.floor(Math.random() * 30);
  $('#gateQ').textContent = `What is ${a} × ${b} + ${c}?`;

  const paintNick = () => {
    $('#nickText').textContent = nick;
    $('#nickAvatar').textContent = avatar;
    $$('#avatarPick button').forEach((x) => x.setAttribute('aria-checked', String(x.textContent === avatar)));
  };
  const pick = $('#avatarPick');
  pick.replaceChildren(...AVATARS.map((av) => el('button', {
    type: 'button', role: 'radio', class: 'av', text: av,
    onclick: () => { avatar = av; paintNick(); },
  })));
  $('#nickShuffle').onclick = () => { nick = randomNick(); paintNick(); };

  $('#gateNext1').onclick = () => {
    const f = $('#gateForm');
    if (!f.age.checked || !f.parent.checked || !f.rules.checked) {
      $('#gateErr1').textContent = 'Please tick all three boxes to continue.';
      return;
    }
    $('#gateErr1').textContent = '';
    go(2); $('#gateA').focus();
  };
  $('#gateNext2').onclick = () => {
    if (Number($('#gateA').value.trim()) !== a * b + c) {
      $('#gateErr2').textContent = 'Not quite — please ask a grown-up to help.';
      return;
    }
    go(3);
  };
  $('#gateDone').onclick = () => {
    state.profile = { name: nick, avatar, agreedAt: state.profile?.agreedAt || Date.now() };
    LS.set('ss_profile', state.profile);
    paintMe();
    dlg.close();
    toast(`Welcome, ${nick}! ⚽`);
    renderAll();
  };
  dlg.addEventListener('cancel', (e) => { if (!state.profile) e.preventDefault(); });
  paintNick();
  go(editOnly ? 3 : 1);
  dlg.showModal();
}

function paintMe() {
  $('#meAvatar').textContent = state.profile?.avatar || '⚽';
  $('#meName').textContent = state.profile?.name || 'Join';
}

function needProfile() {
  if (state.profile) return true;
  showGate();
  return false;
}

// ---------------------------------------------------------------- blocking
function block(uid) {
  state.blocked.add(uid);
  LS.set('ss_blocked', [...state.blocked]);
  renderAll();
}
function unblock(uid) {
  state.blocked.delete(uid);
  LS.set('ss_blocked', [...state.blocked]);
  renderAll();
}

// ---------------------------------------------------------------- report
function openReport({ targetUid, kind, refId, about }) {
  const dlg = $('#reportDlg');
  $('#reportAbout').textContent = about;
  $('#reportForm').reset();
  dlg.onclose = async () => {
    if (dlg.returnValue !== 'send') return;
    const f = $('#reportForm');
    try {
      await state.store.report({ targetUid, kind, refId: String(refId).slice(0, 120), reason: f.reason.value });
      if (f.alsoBlock.checked) block(targetUid);
      toast('Thanks for reporting. You did the right thing 💛');
    } catch (e) {
      console.error(e);
      toast('Couldn\'t send the report — please tell a grown-up.', 'err');
    }
  };
  dlg.showModal();
}

// ---------------------------------------------------------------- home
function renderHome() {
  const open = state.listings.filter((l) => l.status === 'open');
  $('#statCards').textContent = open.length;
  $('#statSwaps').textContent = state.listings.filter((l) => l.status === 'traded').length;
  const recent = open.filter((l) => !state.blocked.has(l.ownerUid)).slice(0, 4);
  $('#recentGrid').replaceChildren(...recent.map(listingTile));
  if (!recent.length) $('#recentGrid').append(el('p', { class: 'empty', text: 'No cards yet — be the first to add one!' }));
}

function renderStatic() {
  // Special card gallery
  $('#specialGallery').replaceChildren(...TIERS.filter((t) => SPECIAL.has(t.id)).map((t) => el('div', { class: 'gallery-item' },
    renderCard({ type: t.id, player: 'Legend', club: t.label, number: t.id === '100club' ? '100' : '' }),
    el('h3', { text: t.label }),
    el('p', { text: t.desc }),
  )));
  // Hero fan
  $('#heroFan').replaceChildren(...['infinite', 'hof', 'blackedge'].map((id, i) => {
    const c = renderCard({ type: id, player: ['Superstar', 'Icon', 'Ace'][i], club: tierInfo(id).label, number: String(7 + i) });
    c.classList.add(`fan-${i}`);
    return c;
  }));
  // Tier selects
  const opts = () => TIERS.map((t) => el('option', { value: t.id, text: `${SPECIAL.has(t.id) ? '✨ ' : ''}${t.label}` }));
  $('#fTier').append(...opts());
  $('#addTier').replaceChildren(...opts());
  // Quick chips
  $('#quickChips').replaceChildren(...QUICK.map((q) => el('button', {
    type: 'button', class: 'chip', text: q, onclick: () => sendMessage(q),
  })));
  $('#contactLine').textContent = SITE.contact;
}

// ---------------------------------------------------------------- market
function listingTile(l) {
  const mine = l.ownerUid === state.store.uid;
  const actions = mine
    ? [
      l.status === 'open'
        ? el('button', { type: 'button', class: 'btn btn-small', text: '✅ Mark swapped', onclick: () => setStatus(l, 'traded') })
        : el('button', { type: 'button', class: 'btn btn-small', text: '↩️ Re-open', onclick: () => setStatus(l, 'open') }),
      el('button', { type: 'button', class: 'btn btn-small btn-red', text: '🗑 Remove', onclick: () => removeListing(l) }),
    ]
    : [
      el('button', { type: 'button', class: 'btn btn-small btn-gold', text: '💬 Ask to swap', onclick: () => startChat(l) }),
      el('button', {
        type: 'button', class: 'btn btn-small btn-icon', title: 'Report this card', 'aria-label': 'Report this card', text: '🚩',
        onclick: () => openReport({ targetUid: l.ownerUid, kind: 'listing', refId: l.id, about: `Card "${l.player}" listed by ${l.ownerName}` }),
      }),
    ];
  return el('div', { class: `listing${l.status === 'traded' ? ' traded' : ''}` },
    renderCard(l),
    el('div', { class: 'listing-info' },
      el('div', { class: 'trader' }, el('span', { class: 'av-sm', text: l.ownerAvatar || '⚽' }), el('b', { text: mine ? `${l.ownerName} (you)` : l.ownerName })),
      el('div', { class: 'meta' },
        el('span', { class: 'pill', text: tierInfo(l.type).label }),
        el('span', { class: 'pill soft', text: l.condition || 'Good' }),
        l.status === 'traded' ? el('span', { class: 'pill done', text: 'Swapped ✔' }) : null,
      ),
      l.wants ? el('p', { class: 'wants' }, el('b', { text: '🔁 Wants: ' }), l.wants) : null,
      el('div', { class: 'actions' }, ...actions),
    ),
  );
}

function renderMarket() {
  const { q, tier, special, mine } = state.filter;
  const needle = q.trim().toLowerCase();
  const rows = state.listings.filter((l) => {
    if (state.blocked.has(l.ownerUid)) return false;
    if (mine) { if (l.ownerUid !== state.store.uid) return false; } else if (l.status !== 'open') return false;
    if (tier !== 'all' && l.type !== tier) return false;
    if (special && !SPECIAL.has(l.type)) return false;
    if (needle) {
      const hay = `${l.player} ${l.club} ${l.wants} ${tierInfo(l.type).label}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });
  $('#marketGrid').replaceChildren(...rows.map(listingTile));
  $('#marketEmpty').hidden = rows.length > 0;
}

async function setStatus(l, status) {
  try { await state.store.setListingStatus(l.id, status); toast(status === 'traded' ? 'Nice swap! 🎉' : 'Card is back in the market'); }
  catch (e) { console.error(e); toast('Couldn\'t update that card.', 'err'); }
}

async function removeListing(l) {
  if (!confirm(`Remove "${l.player}" from the market?`)) return;
  try { await state.store.deleteListing(l.id); toast('Card removed.'); }
  catch (e) { console.error(e); toast('Couldn\'t remove that card.', 'err'); }
}

function wireFilters() {
  $('#fSearch').addEventListener('input', (e) => { state.filter.q = e.target.value; renderMarket(); });
  $('#fTier').addEventListener('change', (e) => { state.filter.tier = e.target.value; renderMarket(); });
  $$('[data-filter]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.filter;
    state.filter[k] = !state.filter[k];
    b.classList.toggle('on', state.filter[k]);
    b.setAttribute('aria-pressed', String(state.filter[k]));
    renderMarket();
  }));
}

// ---------------------------------------------------------------- add card
function readAddForm() {
  const f = $('#addForm');
  return {
    player: f.player.value.trim(),
    club: f.club.value.trim(),
    type: f.type.value,
    number: f.number.value.trim().replace(/^#/, ''),
    condition: f.condition.value,
    wants: f.wants.value.trim(),
  };
}

let previewImage = '';
function paintPreview() {
  const d = readAddForm();
  $('#addPreview').replaceChildren(renderCard({ ...d, image: previewImage }));
}

function wireAddForm() {
  const f = $('#addForm');
  f.addEventListener('input', paintPreview);
  $('#photoInput').addEventListener('change', async (e) => {
    $('#addError').textContent = '';
    try {
      previewImage = await processPhoto(e.target.files[0]);
    } catch (err) {
      previewImage = '';
      e.target.value = '';
      $('#addError').textContent = err.message;
    }
    paintPreview();
  });

  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!needProfile()) return;
    const err = $('#addError');
    err.textContent = '';
    const d = readAddForm();
    const checks = [
      checkText(d.player, { maxLength: 30, required: true, label: 'Player name' }),
      checkText(d.club, { maxLength: 30, required: true, label: 'Club' }),
      checkText(d.wants, { maxLength: 80, label: 'Wants' }),
    ];
    if (d.number && !/^[A-Za-z0-9]{1,6}$/.test(d.number)) checks.push({ ok: false, reason: 'Card number can only use letters and numbers (max 6).' });
    if (!TIER_IDS.includes(d.type)) checks.push({ ok: false, reason: 'Pick a card type.' });
    if (!['Mint', 'Good', 'Okay'].includes(d.condition)) d.condition = 'Good';
    const bad = checks.find((c) => !c.ok);
    if (bad) { err.textContent = bad.reason; return; }

    const myOpen = state.listings.filter((l) => l.ownerUid === state.store.uid && l.status === 'open').length;
    if (myOpen >= SITE.maxOpenListingsPerUser) {
      err.textContent = `You already have ${myOpen} cards up for swap. Mark some as swapped or remove them first.`;
      return;
    }
    const wait = SITE.listingCooldownMs - (Date.now() - state.lastListingAt);
    if (wait > 0) { err.textContent = `Slow down a little ⏳ — try again in ${Math.ceil(wait / 1000)}s.`; return; }

    const btn = $('#addSubmit');
    btn.disabled = true;
    try {
      await state.store.addListing({ ...d, image: previewImage }, state.profile);
      state.lastListingAt = Date.now();
      LS.set('ss_lastListingAt', state.lastListingAt);
      f.reset(); previewImage = ''; paintPreview();
      toast('Your card is in the market! 🚀');
      location.hash = '#market';
    } catch (ex) {
      console.error(ex);
      err.textContent = ex.message?.includes('storage') ? ex.message : 'Couldn\'t add your card right now. Please try again.';
    } finally {
      btn.disabled = false;
    }
  });
  paintPreview();
}

// ---------------------------------------------------------------- messages
function otherOf(c) {
  const uid = c.members.find((u) => u !== state.store.uid) || c.members[0];
  return { uid, name: c.names?.[uid] || 'Trader', avatar: c.avatars?.[uid] || '⚽' };
}
const isUnread = (c) => c.lastFrom && c.lastFrom !== state.store.uid && (state.seen[c.id] || 0) < c.updatedAt;

function renderConvs() {
  const list = $('#convList');
  const convs = state.convs;
  const unread = convs.filter((c) => isUnread(c) && !state.blocked.has(otherOf(c).uid)).length;
  const badge = $('#unreadBadge');
  badge.hidden = unread === 0;
  badge.textContent = unread;
  if (!convs.length) {
    list.replaceChildren(el('p', { class: 'empty small', text: 'No chats yet.' }));
    return;
  }
  list.replaceChildren(...convs.map((c) => {
    const o = otherOf(c);
    const blocked = state.blocked.has(o.uid);
    return el('a', {
      href: `#messages/${c.id}`,
      class: `conv${c.id === state.activeConv ? ' active' : ''}${isUnread(c) && !blocked ? ' unread' : ''}${blocked ? ' blocked' : ''}`,
    },
    el('span', { class: 'av-sm', text: o.avatar }),
    el('span', { class: 'conv-text' },
      el('b', { text: o.name }),
      el('small', { text: blocked ? 'Blocked' : (c.lastText || c.listingTitle || 'Say hi!') }),
    ));
  }));
}

function openChat(cid) {
  if (state.unsubMsgs) { state.unsubMsgs(); state.unsubMsgs = null; }
  const c = state.convs.find((x) => x.id === cid);
  state.activeConv = c ? cid : null;
  $('#chatEmpty').hidden = Boolean(c);
  $('#chatLive').hidden = !c;
  $('#msgError').textContent = '';
  renderConvs();
  if (!c) return;
  const o = otherOf(c);
  const blocked = state.blocked.has(o.uid);
  $('#chatAvatar').textContent = o.avatar;
  $('#chatName').textContent = o.name;
  $('#chatAbout').textContent = c.listingTitle ? `About: ${c.listingTitle}` : '';
  $('#blockBtn').textContent = blocked ? '✅ Unblock' : '🚫 Block';
  $('#blockBtn').onclick = () => {
    if (blocked) { unblock(o.uid); toast(`${o.name} unblocked.`); }
    else if (confirm(`Block ${o.name}? You won't see their cards or messages.`)) { block(o.uid); toast(`${o.name} blocked.`); }
    openChat(cid);
  };
  $('#reportChatBtn').onclick = () => openReport({ targetUid: o.uid, kind: 'chat', refId: cid, about: `Chat with ${o.name}` });
  $('#composer').hidden = blocked;
  $('#quickChips').hidden = blocked;
  if (state.pendingDraft) { $('#msgInput').value = state.pendingDraft; state.pendingDraft = ''; }

  state.unsubMsgs = state.store.subscribeMessages(cid, (msgs) => {
    const box = $('#msgList');
    if (blocked) {
      box.replaceChildren(el('p', { class: 'empty small', text: 'You blocked this trader. Their messages are hidden.' }));
      return;
    }
    box.replaceChildren(...msgs.map((m) => {
      const mine = m.from === state.store.uid;
      return el('div', { class: `msg ${mine ? 'me' : 'them'}` },
        el('p', { text: m.text }),
        el('time', { text: new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }),
      );
    }));
    if (!msgs.length) box.append(el('p', { class: 'empty small', text: 'Say hi with a quick message below 👇' }));
    box.scrollTop = box.scrollHeight;
    state.seen[cid] = Date.now();
    LS.set('ss_seen', state.seen);
    renderConvs();
  });
}

async function startChat(l) {
  if (!needProfile()) return;
  try {
    const title = `${l.player} (${tierInfo(l.type).label})`;
    const cid = await state.store.openConversation({ uid: l.ownerUid, name: l.ownerName, avatar: l.ownerAvatar }, state.profile, title);
    state.pendingDraft = `Hi! Is your ${l.player} card still up for swap?`;
    // Wait for the conversation to arrive through the subscription.
    const until = Date.now() + 4000;
    while (!state.convs.some((c) => c.id === cid) && Date.now() < until) await new Promise((r) => setTimeout(r, 100));
    location.hash = `#messages/${cid}`;
  } catch (e) {
    console.error(e);
    toast('Couldn\'t open the chat right now.', 'err');
  }
}

async function sendMessage(text) {
  const err = $('#msgError');
  err.textContent = '';
  const cid = state.activeConv;
  if (!cid || !needProfile()) return;
  const res = checkText(text, { maxLength: SITE.maxMessageLength, required: true, label: 'Message' });
  if (!res.ok) {
    state.strikes += 1;
    err.textContent = res.reason + (state.strikes >= 3 ? ' Remember the Golden Rules — they keep everyone safe 🛡️' : '');
    return false;
  }
  const wait = SITE.messageCooldownMs - (Date.now() - state.lastMsgAt);
  if (wait > 0) { err.textContent = `Hang on ${Math.ceil(wait / 1000)}s before your next message ⏳`; return false; }
  state.lastMsgAt = Date.now();
  try {
    await state.store.sendMessage(cid, text.trim());
    return true;
  } catch (e) {
    console.error(e);
    err.textContent = 'Message not sent — it may break a safety rule or the connection dropped.';
    return false;
  }
}

function wireComposer() {
  $('#composer').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('#msgInput');
    if (await sendMessage(input.value)) input.value = '';
    input.focus();
  });
}

// ---------------------------------------------------------------- counter
async function paintCounter() {
  try {
    const first = !sessionStorage.getItem('ss_counted');
    const n = await state.store.visits(first);
    sessionStorage.setItem('ss_counted', '1');
    $('#odometer').replaceChildren(...String(n).padStart(6, '0').split('').map((d) => el('span', { class: 'digit', text: d })));
    $('#statVisits').textContent = n.toLocaleString();
  } catch (e) {
    console.error(e);
  }
}

// ---------------------------------------------------------------- boot
function renderAll() {
  renderHome();
  renderMarket();
  renderConvs();
}

async function boot() {
  renderStatic();
  wireFilters();
  wireAddForm();
  wireComposer();
  $('#meChip').addEventListener('click', () => showGate(Boolean(state.profile)));
  paintMe();

  state.store = await createStore(FIREBASE_CONFIG);
  const banner = $('#modeBanner');
  if (state.store.mode === 'demo') {
    banner.hidden = false;
    banner.textContent = state.store.fellBack
      ? '⚠️ Couldn\'t connect to the live server, so you\'re in demo mode. Cards and chats stay on this device only.'
      : '🧪 Demo mode: cards and chats are saved on this device only, and the other traders are pretend. The site owner can switch on live trading.';
  }

  state.store.subscribeListings((rows) => {
    state.listings = rows.filter((l) => TIER_IDS.includes(l.type));
    renderHome();
    renderMarket();
  });
  state.store.subscribeConversations((rows) => {
    state.convs = rows;
    renderConvs();
    // A chat link opened before the chat list had loaded (live mode).
    const [page, arg] = location.hash.replace(/^#/, '').split('/');
    if (page === 'messages' && arg && !state.activeConv && rows.some((c) => c.id === arg)) openChat(arg);
    if (state.activeConv && !$('#chatLive').hidden) {
      const c = rows.find((x) => x.id === state.activeConv);
      if (c) $('#chatAbout').textContent = c.listingTitle ? `About: ${c.listingTitle}` : '';
    }
  });

  window.addEventListener('hashchange', route);
  route();
  paintCounter();
  if (!state.profile) showGate();
}

boot().catch((e) => {
  console.error(e);
  toast('Something went wrong loading SwapStars. Please refresh.', 'err');
});
