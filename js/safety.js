// Kid-safety text filter. Runs before anything a user types is saved or sent.
// The same core checks (phone numbers, links, @, other apps) are enforced
// again on the server by firestore.rules, so they can't be skipped.

// Strong words: blocked even when hidden inside other letters ("f.u.c.k").
const STRONG = [
  'fuck', 'shit', 'bitch', 'bastard', 'asshole', 'cunt', 'wanker', 'twat',
  'slut', 'whore', 'porn', 'nigg', 'faggot', 'retard', 'motherf',
  'madarchod', 'behenchod', 'bhenchod', 'chutiya', 'bhosdi', 'bsdk', 'gandu',
];

// Words blocked only as whole words (so "Salah" or "Essex" are fine).
const WORDS = [
  'dick', 'piss', 'crap', 'bollocks', 'prick', 'idiot', 'stupid', 'dumb',
  'loser', 'moron', 'ugly', 'fat', 'shut up', 'hate you', 'kill', 'die',
  'suicide', 'sex', 'sexy', 'nude', 'nudes', 'naked', 'boobs', 'kiss',
  'harami', 'kamina', 'kutta', 'kutte', 'saala', 'pagal',
];

const RULES = [
  {
    re: /(\d[\s\-.()]*){7,}/,
    reason: '📵 No phone numbers please. Keep all chat on SwapStars.',
  },
  {
    re: /@|\b[a-z0-9._%+-]+\s*(\(at\)|\[at\])\s*[a-z0-9.-]+/i,
    reason: '✉️ No emails or @usernames please.',
  },
  {
    re: /(https?:|www\.|\.(com|in|net|org|io|co|uk|me|gg|ly|app|xyz)\b)/i,
    reason: '🔗 Links are not allowed.',
  },
  {
    re: /\b(whats\s?app|wa\.me|insta(gram)?|snap(chat)?|telegram|discord|tik\s?tok|facebook|fb|messenger|youtube|twitter|signal|kik|roblox|fortnite|psn|xbox|steam|gmail|dm me)\b/i,
    reason: '📱 Please don\'t move to other apps or games. Chat here only.',
  },
  {
    re: /\b(address|street|road|lane|flat no|apartment|house no|pin\s?code|postcode|zip\s?code|school|my class|which class|where (do )?(you|u) live|where r u|meet|meet up|meetup|come over|my place|your place|my house|your house|location|live location)\b/i,
    reason: '🏠 Don\'t share where you live or go to school, and don\'t arrange to meet. A parent should help with any swap in person.',
  },
  {
    re: /\b(how old|your age|ur age|real name|full name|surname|your name|ur name|photo of (you|u)|pic of (you|u)|selfie|send (a )?pic|send (a )?photo|video call|voice call|call me|phone|mobile|my number|your number|ur number|password|otp)\b/i,
    reason: '🙈 Keep your private info private — no real names, ages, photos of yourself or passwords.',
  },
  {
    re: /(₹|\$|£|€|\b(rs\.?|rupees?|money|cash|pay|paid|paying|paytm|gpay|g pay|phonepe|upi|bank|price|sell|selling|buy|buying|bucks|dollars?|pounds?)\b)/i,
    reason: '💸 SwapStars is for swaps only — no buying, selling or money.',
  },
];

function normalise(text) {
  return text
    .toLowerCase()
    .replace(/[0]/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e')
    .replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't')
    .replace(/(.)\1{2,}/g, '$1$1'); // "fuuuuck" -> "fuuck"
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WORD_RES = WORDS.map((w) => new RegExp(`\\b${escapeRe(w)}\\b`, 'i'));

/**
 * Check a piece of user text.
 * @returns {{ok: true} | {ok: false, reason: string}}
 */
export function checkText(raw, { maxLength = 200, required = false, label = 'Text' } = {}) {
  const text = String(raw ?? '').trim();
  if (!text) return required ? { ok: false, reason: `${label} can't be empty.` } : { ok: true };
  if (text.length > maxLength) return { ok: false, reason: `${label} is too long (max ${maxLength} letters).` };
  if (/[<>{}]/.test(text)) return { ok: false, reason: 'Please don\'t use < > { } symbols.' };

  for (const r of RULES) {
    if (r.re.test(text)) return { ok: false, reason: r.reason };
  }

  const norm = normalise(text);
  const squashed = norm.replace(/[^a-z]/g, '');
  const rude = STRONG.some((w) => squashed.includes(w)) || WORD_RES.some((re) => re.test(norm));
  if (rude) return { ok: false, reason: '🤐 Let\'s keep it friendly — that word isn\'t allowed here.' };

  // Shouting: lots of letters, nearly all capitals.
  const letters = text.replace(/[^a-zA-Z]/g, '');
  if (letters.length > 12 && letters === letters.toUpperCase()) {
    return { ok: false, reason: '🔉 No need to shout — try lower-case letters.' };
  }
  return { ok: true };
}
