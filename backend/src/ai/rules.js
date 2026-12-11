// Offline understanding of WhatsApp messages in Roman Urdu, Urdu script and English.
// Used when Bedrock is not configured, and as a safety net when the model call fails.
import { COMPLAINT_CATEGORIES } from '../domain/catalog.js';

const norm = (s) =>
  ` ${String(s || '')
    .toLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/[^\p{L}\p{N}.\s/-]/gu, ' ')
    .replace(/\s+/g, ' ')} `;

const has = (t, words) => words.some((w) => new RegExp(`(^|\\s)${w}(\\s|$)`, 'u').test(t));

export function detectLanguage(text) {
  const s = String(text || '');
  if (/[؀-ۿ]/.test(s)) return 'urdu';
  const t = norm(s).replace(/\./g, ' ');
  const urduWords = ['hai', 'hain', 'ka', 'ki', 'ke', 'mein', 'mujhe', 'chahiye', 'karna', 'karni', 'kar', 'aap', 'bhai', 'tak', 'wala', 'wali', 'hy', 'kya', 'nahi', 'haan', 'han', 'ji', 'jee', 'sahi', 'theek', 'acha', 'achi', 'bohat', 'bahut', 'kapra', 'naap', 'silai', 'sila', 'banwana', 'tayyar'];
  const hits = urduWords.filter((w) => has(t, [w])).length;
  const enWords = ['i', 'need', 'want', 'my', 'the', 'is', 'are', 'please', 'with', 'for', 'by', 'when', 'will', 'can', 'you', 'it', 'and', 'to', 'of', 'a'];
  const en = enWords.filter((w) => has(t, [w])).length;
  return hits >= 1 && hits >= en ? 'roman_urdu' : 'english';
}

const NUM_WORDS = { ek: 1, aik: 1, one: 1, do: 2, two: 2, teen: 3, three: 3, char: 4, chaar: 4, four: 4, panch: 5, paanch: 5, five: 5, chay: 6, che: 6, six: 6, 'ایک': 1, 'دو': 2, 'تین': 3, 'چار': 4 };

const GARMENT_PATTERNS = [
  ['Sherwani', /sherwani|شیروانی/],
  ['Prince Coat', /prince coat|prince/],
  ['Pant Coat', /pant coat|3 piece|three piece|2 piece suit|two piece|coat pant|paint coat/],
  ['Waistcoat', /waist ?coat|wasket|waskat|vasket|ویسٹ/],
  ['Lehenga', /lehenga|lehnga|لہنگا/],
  ['Ladies Suit', /ladies suit|zanana|female suit|frock|ammi ka suit|amma ka suit|begum ka suit/],
  ['School Uniform', /uniform|وردی/],
  ['Kurta Pajama', /kurta pajama|kurta pyjama|kurta shalwar/],
  ['Kurta', /kurta|kurtay|kurte|کرتا/],
  ['Shalwar Kameez', /shalwar|salwar|kameez|qameez|suit|joda|jora|jore|joray|شلوار|قمیض|سوٹ|جوڑا/],
];

const FABRICS = [
  ['Wash & Wear', /wash ?(n|and|&)? ?wear|wash wear|w&w/],
  ['Cotton', /cotton|kaatan|کاٹن/],
  ['Lawn', /lawn|لان/],
  ['Khaddar', /khaddar|khadar|کھدر/],
  ['Karandi', /karandi|karhandi/],
  ['Boski', /boski/],
  ['Linen', /linen|lilan/],
  ['Silk', /silk|resham/],
  ['Jamawar', /jamawar|jamawaar/],
  ['Chiffon', /chiffon/],
  ['Velvet', /velvet|makhmal/],
];

const DESIGN = [
  ['Sherwani (ban) collar', /ban collar|bain|sherwani collar|ban ?gala|nehru collar|band gala/],
  ['Shirt collar', /shirt collar|shirt kalar|collar wala|kalar wala/],
  ['Cuffs', /cuff|kaf /],
  ['Round daaman', /gol daman|gol daaman|round daman|round daaman|gol ghera/],
  ['Straight daaman', /seedha daman|straight daman|square daman|chakor/],
  ['Side pockets', /side pocket|side jaib|side jeb/],
  ['Front pocket', /front pocket|samne jeb|aagay jeb|agay jeb|front jeb/],
  ['Pleats', /pleat/],
  ['Plain buttons', /plain button/],
  ['Fancy buttons', /fancy button|fancy batan/],
  ['Kurta style', /kurta style/],
];

const EMBROIDERY = /embroider|kadhai|kadai|karhai|kashida|kaam wala|kam wala|zari|dabka|tilla|کڑھائی/;

const MEMBERS = [
  ['Abbu', /abbu|abu ji|papa|walid|father|abba|اباّ|ابو/],
  ['Ammi', /ammi|amma|mama|walida|mother|امی/],
  ['Bhai', /bhai ke liye|bhai ka|bhai ki|brother|bhaijan|chote bhai|bare bhai|bara bhai|chota bhai/],
  ['Beta', /beta|bete|betay|son|bachay|bache/],
  ['Begum', /begum|wife|biwi|zauja/],
  ['Self', /mere liye|apne liye|mera suit|for me|myself|mera apna/],
];

const MEASURE_WORDS = {
  length: ['kameez length', 'qameez length', 'length', 'lambai', 'kameez', 'qameez', 'lambaai', 'kameez length', 'qameez length', 'لمبائی'],
  chest: ['chest', 'seena', 'sina', 'chhati', 'chati', 'chaati', 'سینہ'],
  waist: ['waist', 'kamar', 'کمر'],
  hip: ['hip', 'hips', 'ghera', 'daman', 'daaman', 'گھیرا'],
  shoulder: ['shoulder', 'teera', 'tera', 'kandha', 'kandhay', 'kandhe', 'کندھا', 'تیرا'],
  sleeve: ['sleeve', 'sleeves', 'bazu', 'baazu', 'aasteen', 'asteen', 'بازو', 'آستین'],
  collar: ['collar', 'gala', 'neck', 'kalar', 'گلا', 'کالر'],
  cuff: ['cuff'],
  shalwarLength: ['shalwar length', 'shalwar', 'pajama', 'pajama length', 'trouser', 'شلوار'],
  pancha: ['pancha', 'paincha', 'bottom', 'پائنچہ'],
};

const DAYS = [
  [0, ['sunday', 'itwar', 'itwaar', 'اتوار']],
  [1, ['monday', 'peer', 'somwar', 'پیر']],
  [2, ['tuesday', 'mangal', 'منگل']],
  [3, ['wednesday', 'budh', 'بدھ']],
  [4, ['thursday', 'jumerat', 'jumeraat', 'جمعرات']],
  [5, ['friday', 'jumma', 'juma', 'jummah', 'جمعہ']],
  [6, ['saturday', 'hafta', 'haftay', 'saturday', 'ہفتہ']],
];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function toISODate(d) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12)).toISOString();
}

export function parseDeliveryDate(text, now = new Date()) {
  const t = norm(text);
  const base = new Date(now.getTime() + 5 * 3600 * 1000); // Pakistan time
  const addDays = (n) => toISODate(new Date(base.getTime() + n * 86400000));
  if (has(t, ['aaj', 'today', 'آج'])) return addDays(0);
  if (has(t, ['parson', 'parso', 'پرسوں'])) return addDays(2);
  if (has(t, ['kal', 'tomorrow', 'کل'])) return addDays(1);
  let m = t.match(/(\d+)\s*(din|days|day|دن)/);
  if (m) return addDays(+m[1]);
  m = t.match(/(\d+)\s*(hafte|haftay|weeks|week|ہفتے)/);
  if (m) return addDays(7 * +m[1]);
  if (/agle hafte|agle haftay|next week|aglay haftay|اگلے ہفتے/.test(t)) return addDays(7);
  // "15 dec", "15 december", "dec 15"
  m = t.match(/(\d{1,2})\s*(st|nd|rd|th)?\s*(?:of\s+)?\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/) ;
  let m2 = t.match(/(?:^|\s)(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s*(\d{1,2})/);
  if (m || m2) {
    const day = m ? +m[1] : +m2[2];
    const mon = MONTHS.indexOf(m ? m[3] : m2[1]);
    let d = new Date(Date.UTC(base.getUTCFullYear(), mon, day, 12));
    if (d.getTime() < base.getTime() - 86400000) d = new Date(Date.UTC(base.getUTCFullYear() + 1, mon, day, 12));
    return d.toISOString();
  }
  // "15 tarikh", "20 tareekh"
  m = t.match(/(\d{1,2})\s*(tarikh|tareekh|tareek|tarik|تاریخ|date)/);
  if (m) {
    const day = +m[1];
    let d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), day, 12));
    if (d.getTime() < base.getTime() - 86400000) d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, day, 12));
    return d.toISOString();
  }
  // 18/12
  m = t.match(/(\d{1,2})\/(\d{1,2})/);
  if (m) {
    let d = new Date(Date.UTC(base.getUTCFullYear(), +m[2] - 1, +m[1], 12));
    if (d.getTime() < base.getTime() - 86400000) d = new Date(Date.UTC(base.getUTCFullYear() + 1, +m[2] - 1, +m[1], 12));
    return d.toISOString();
  }
  for (const [dow, words] of DAYS) {
    if (has(t, words)) {
      let diff = (dow - base.getUTCDay() + 7) % 7;
      if (diff === 0) diff = 7;
      return addDays(diff);
    }
  }
  return null;
}

function parseNumber(tok) {
  if (tok == null) return null;
  if (/^\d+(\.\d+)?$/.test(tok)) return parseFloat(tok);
  return NUM_WORDS[tok] ?? null;
}

export function parseMeasurements(text) {
  const t = norm(text).replace(/(\d)\s*(inch|inches|in|انچ)\b/g, '$1');
  const set = {};
  const deltas = {};
  for (const [field, words] of Object.entries(MEASURE_WORDS)) {
    for (const w of words) {
      const we = w.replace(/\s+/g, '\\s+');
      // delta: "kameez 1 inch lambi", "bazu half inch khule", "length 1 barha do"
      let m = t.match(new RegExp(`${we}\\s+(\\d+(?:\\.\\d+)?|half|aadha|adha)\\s*(?:inch|inches)?\\s*(lamb\\S*|barh\\S*|zyada|ziada|khul\\S*|dheel\\S*|bar[ai]|kam|chot\\S*|tang|chhot\\S*|less|more|longer|shorter|loose|tight)`));
      if (!m) m = t.match(new RegExp(`(\\d+(?:\\.\\d+)?|half|aadha|adha)\\s*(?:inch|inches)?\\s*(lamb\\S*|barh\\S*|zyada|ziada|khul\\S*|dheel\\S*|kam|chot\\S*|tang|chhot\\S*|longer|shorter|loose|tight)\\s+${we}`));
      if (m) {
        const amt = /half|aadha|adha/.test(m[1]) ? 0.5 : parseFloat(m[1]);
        const dir = /kam|chot|chhot|tang|less|shorter|tight/.test(m[2]) ? -1 : 1;
        if (amt > 0 && amt <= 4) {
          deltas[field] = dir * amt;
          break;
        }
      }
      // absolute: "chest 42", "42 chest", "lambai: 40"
      m = t.match(new RegExp(`(?:^|\\s)${we}\\s*[:=-]?\\s*(\\d{1,2}(?:\\.\\d+)?)(?!\\.?\\d)(?!\\s*(?:inch\\s*)?(?:lambi\\b|lamba\\b|barh|zyada|khul|kam\\b|kam\\s|chot|tang\\b|din\\b|tarikh|dec\\b))`));
      let min = 5;
      if (!m) {
        m = t.match(new RegExp(`(?:^|\\s)(\\d{1,2}(?:\\.\\d+)?)\\s+${we}(?:\\s|$)`));
        min = 10;
      }
      if (m) {
        const v = parseFloat(m[1]);
        if (v >= min && v <= 70) {
          set[field] = v;
          break;
        }
      }
    }
  }
  // Avoid treating "shalwar" in "shalwar kameez" as a measurement
  return { set, deltas };
}

export function classifyComplaint(text) {
  const t = norm(text);
  const sleeve = /bazu|baazu|sleeve|aasteen|asteen/.test(t);
  const tight = /tang|tight|chusat|chust|phans/.test(t);
  const loose = /dheel|loose|khula|khuli|bara ho|bari ho/.test(t);
  if (sleeve && tight) return 'Sleeves tight';
  if (sleeve && loose) return 'Sleeves loose';
  if (/gala|collar|kalar/.test(t) && /(tang|tight|dheel|loose|ghalat|wrong|kharab|masla|theek nahi|problem)/.test(t)) return 'Collar issue';
  if (/(bohat|bahut|zyada|too)\s*(lamb|long)|lambi ho gayi|lamba ho gaya|lambi hai|too long/.test(t)) return 'Too long';
  if (/(bohat|bahut|zyada|too)\s*(chot|short)|choti ho gayi|chota ho gaya|choti hai|too short/.test(t)) return 'Too short';
  if (tight) return 'Tight fitting';
  if (loose) return 'Loose fitting';
  if (/der|late|delay|time pe nahi|waqt pe nahi|abhi tak nahi/.test(t)) return 'Late delivery';
  if (/design ghalat|wrong design|design theek nahi|jaisa kaha tha waisa nahi|different design/.test(t)) return 'Wrong design';
  if (/silai|stitch|dhaga|thread|udh|udhar|khul gayi|khul gaya|kharab|uneven|tedha|tedhi|tehra/.test(t)) return 'Stitching quality';
  return null;
}

export function sentimentOf(text, rating) {
  if (rating != null) return rating >= 4 ? 'positive' : rating === 3 ? 'neutral' : 'negative';
  const t = norm(text);
  if (/zabardast|bohat acha|bahut acha|behtareen|perfect|excellent|great|shukriya|love|kamal|maza/.test(t)) return 'positive';
  if (classifyComplaint(text)) return 'negative';
  return 'neutral';
}

export function understand(text, ctx = {}) {
  const raw = String(text || '');
  const t = norm(raw);
  const out = {
    intent: 'other',
    language: detectLanguage(raw),
    fields: {},
    measurementSet: {},
    measurementDeltas: {},
    profileAnswer: null,
    complaint: null,
    customerName: null,
  };

  // Yes / no answers (to "use saved measurements?" or "confirm order?")
  const yes = has(t, ['haan', 'han', 'haa', 'ji', 'jee', 'g', 'yes', 'yeah', 'ok', 'okay', 'theek', 'thik', 'bilkul', 'sahi', 'done', 'confirm', 'kar do', 'jee haan', 'ہاں', 'جی', 'ٹھیک']);
  const no = has(t, ['nahi', 'nahin', 'nai', 'no', 'nope', 'نہیں']) || /naya naap|new measurement|naye naap|naap badal/.test(t);
  if (no) out.profileAnswer = 'no';
  else if (yes) out.profileAnswer = 'yes';

  // Name
  let m = raw.match(/(?:mera naam|my name is|main|mai|i am|i'm|naam)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/);
  if (!m) m = raw.match(/(?:mera naam|my name is|naam)\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)\s+(?:hai|he|hy|ha)/i);
  if (m) {
    const n = m[1].replace(/\s+(hai|he|hy|ha|hoon|hun)$/i, '').trim();
    if (n.length > 1 && !/^(order|suit|kameez)$/i.test(n)) out.customerName = n.replace(/\b\w/g, (c) => c.toUpperCase());
  }

  // Garment + quantity
  for (const [g, re] of GARMENT_PATTERNS) {
    const gm = t.match(re);
    if (gm) {
      out.fields.garment = g;
      const before = t.slice(0, gm.index).trim().split(' ').slice(-2);
      for (let i = before.length - 1; i >= 0; i--) {
        const n = parseNumber(before[i]);
        if (n && Number.isInteger(n) && n <= 10) {
          out.fields.quantity = n;
          break;
        }
      }
      break;
    }
  }
  const qm = t.match(/(\d+|ek|aik|do|teen|char|chaar|panch|paanch)\s*(jore|joray|jora|joda|suit|suits|piece|pcs|kurtay|kurte|kameez)/);
  if (qm && !out.fields.quantity) out.fields.quantity = parseNumber(qm[1]);

  for (const [f, re] of FABRICS)
    if (re.test(t)) {
      out.fields.fabric = f;
      break;
    }
  if (/kapra (mera|apna|main|mai|hum)|apna kapra|mera kapra|own fabric|my fabric|kapra (de|day|dunga|laun|launga|bhej)/.test(t)) {
    out.fields.fabricSource = 'customer';
    out.fields.fabric ??= 'Customer\'s own fabric';
  }
  if (/kapra (aap|ap|shop|dukan)|aap ka kapra|ap ka kapra|shop ka kapra|fabric (you|aap)/.test(t)) out.fields.fabricSource = 'shop';

  const design = DESIGN.filter(([, re]) => re.test(t)).map(([d]) => d);
  if (design.length) out.fields.design = design;
  if (EMBROIDERY.test(t)) out.fields.embroidery = true;
  if (has(t, ['urgent', 'jaldi', 'zaroori', 'zaruri', 'asap', 'emergency', 'جلدی'])) out.fields.urgent = true;

  const date = parseDeliveryDate(raw, ctx.now || new Date());
  if (date) out.fields.deliveryDate = date;
  if (/eid|shaadi|shadi|wedding|baraat|barat|mehndi|walima|nikah|function/.test(t)) {
    const occ = t.match(/eid|shaadi|shadi|wedding|baraat|barat|mehndi|walima|nikah|function/)[0];
    out.fields.occasion = occ.replace('shadi', 'shaadi').replace('barat', 'baraat');
  }

  for (const [label, re] of MEMBERS)
    if (re.test(t)) {
      out.fields.memberLabel = label;
      break;
    }

  const meas = parseMeasurements(raw);
  // "shalwar" by itself is a garment word, not a measurement, unless a number follows
  out.measurementSet = meas.set;
  out.measurementDeltas = meas.deltas;

  // Intent
  const complaintCat = classifyComplaint(raw);
  const complaintCue = /alteration|theek kar|thik kar|sahi kar|masla|problem|complain|shikayat|kharab|ghalat|wapis|wapas|return|fitting|tang hai|tang hain|dheela|tight hai|loose hai|ho gayi|ho gaya|ban gayi|ban gaya|bana diya|nahi aaya|nahi aya|nahi aa raha/.test(t);
  const statusCue = /kab tak|kab milega|kab mile|ready hai|tayyar hai|tayar hai|status|kahan tak|kitna time|kab tayyar|kab ready|kab tak ready|where is my|when will/.test(t);
  const orderCue = !!out.fields.garment || /order|silwana|silwani|silai|sila|stitch|banwana|banwani|bana do|bana dein|banana|chahiye|chahiyay|chahye|tayyar karna|naap/.test(t);
  const reviewCue = /shukriya|thanks|thank you|zabardast|bohat acha|bahut acha|perfect|behtareen|kamal/.test(t);

  if (complaintCat && complaintCue && !ctx.intakeActive) out.intent = 'complaint';
  else if (complaintCat && complaintCue && ctx.intakeActive && /pichl|last|purana|pehle wala|delivered|jo diya/.test(t)) out.intent = 'complaint';
  else if (statusCue && !ctx.intakeActive) out.intent = 'status';
  else if (orderCue || ctx.intakeActive) out.intent = 'order';
  else if (reviewCue) out.intent = 'thanks';
  else if (has(t, ['salam', 'assalam', 'assalamualaikum', 'aoa', 'hello', 'hi', 'السلام'])) out.intent = 'greeting';
  if (out.intent === 'complaint') out.complaint = { category: complaintCat, text: raw };
  return out;
}

export { COMPLAINT_CATEGORIES };
