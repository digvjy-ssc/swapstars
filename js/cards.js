// Card types and the card renderer. All user text is inserted with
// textContent (never innerHTML) so nobody can inject code into the page.

export const TIERS = [
  { id: 'base',      label: 'Base Card',        tag: 'SQUAD',        desc: 'The everyday squad card every collection starts with.' },
  { id: 'star',      label: 'Star Player',      tag: 'STAR PLAYER',  desc: 'A shiny pick of each team\'s top talent.' },
  { id: 'motm',      label: 'Man of the Match', tag: 'MAN OF THE MATCH', desc: 'Big-game heroes with a fiery orange finish.' },
  { id: 'limited',   label: 'Limited Edition',  tag: 'LIMITED EDITION',  desc: 'Bronze-gold foil — harder to find than normal packs.' },
  { id: '100club',   label: '100 Club',         tag: '100 CLUB',     desc: 'Only the very best — players rated a perfect 100. Super rare!' },
  { id: 'hof',       label: 'Hall of Fame',     tag: 'HALL OF FAME', desc: 'Golden icons and all-time legends of the beautiful game.' },
  { id: 'blackedge', label: 'Black Edge',       tag: 'BLACK EDGE',   desc: 'Sleek black-bordered chase card with a thin gold line. Collectors love these.' },
  { id: 'infinite',  label: 'Infinite',         tag: 'INFINITE ∞',   desc: 'The ultimate holographic card that shimmers in every colour. Ultra-rare!' },
];
export const TIER_IDS = TIERS.map((t) => t.id);
export const SPECIAL = new Set(['100club', 'hof', 'blackedge', 'infinite']);
export const tierInfo = (id) => TIERS.find((t) => t.id === id) || TIERS[0];

/** Tiny safe DOM builder. Strings become text nodes, never HTML. */
export function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return n;
}

const SVGNS = 'http://www.w3.org/2000/svg';
function silhouette() {
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('sil');
  const add = (tag, a) => {
    const e = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(a)) e.setAttribute(k, v);
    svg.append(e);
    return e;
  };
  add('circle', { cx: 50, cy: 33, r: 15 });
  add('path', { d: 'M17 98c1-24 15-37 33-37s32 13 33 37z' });
  add('circle', { cx: 80, cy: 84, r: 9, class: 'sil-ball' });
  return svg;
}

const WATERMARK = { '100club': '100', infinite: '∞', hof: '★', blackedge: '◆' };

/**
 * Render a trading card.
 * @param {{player?:string, club?:string, type?:string, number?:string, image?:string}} c
 */
export function renderCard(c, { small = false } = {}) {
  const t = tierInfo(c.type);
  const photo = el('div', { class: 'tcard-photo' });
  if (c.image && /^data:image\/jpeg;base64,/.test(c.image)) {
    photo.append(el('img', { src: c.image, alt: `Photo of ${c.player || 'card'}`, loading: 'lazy', decoding: 'async' }));
  } else {
    photo.append(silhouette());
  }
  const card = el('article', { class: `tcard tier-${t.id}${small ? ' small' : ''}${SPECIAL.has(t.id) ? ' special' : ''}` },
    el('div', { class: 'tcard-inner' },
      WATERMARK[t.id] ? el('span', { class: 'tcard-wm', 'aria-hidden': 'true', text: WATERMARK[t.id] }) : null,
      el('div', { class: 'tcard-top' },
        el('span', { class: 'tcard-tier', text: t.tag }),
        c.number ? el('span', { class: 'tcard-num', text: `#${String(c.number).replace(/^#/, '')}` }) : null,
      ),
      photo,
      el('div', { class: 'tcard-plate' },
        el('div', { class: 'tcard-name', text: c.player || 'Player Name' }),
        el('div', { class: 'tcard-club', text: c.club || 'Club' }),
      ),
    ),
    el('div', { class: 'tcard-shine', 'aria-hidden': 'true' }),
  );
  attachTilt(card);
  return card;
}

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function attachTilt(card) {
  if (reduceMotion) return;
  card.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    card.style.setProperty('--rx', `${(0.5 - y) * 14}deg`);
    card.style.setProperty('--ry', `${(x - 0.5) * 16}deg`);
    card.style.setProperty('--mx', `${x * 100}%`);
    card.style.setProperty('--my', `${y * 100}%`);
  });
  card.addEventListener('pointerleave', () => {
    card.style.setProperty('--rx', '0deg');
    card.style.setProperty('--ry', '0deg');
  });
}

/** Shrink an uploaded image and re-encode it as JPEG (this strips EXIF/GPS data). */
export async function processPhoto(file) {
  if (!file) return '';
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Please choose a JPG, PNG or WebP photo.');
  if (file.size > 12 * 1024 * 1024) throw new Error('That photo is too big (max 12 MB).');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('Could not read that photo — try another one.'));
      i.src = url;
    });
    const MAX = 640;
    const scale = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    for (const q of [0.75, 0.6, 0.45, 0.3]) {
      const data = canvas.toDataURL('image/jpeg', q);
      if (data.length < 280_000) return data;
    }
    throw new Error('Could not make that photo small enough — try cropping it to just the card.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
