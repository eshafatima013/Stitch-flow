// AI layer. Uses Claude on Amazon Bedrock when AWS credentials are available,
// and falls back to the offline rules engine so the demo never breaks.
import { understand as rulesUnderstand } from './rules.js';
import { COMPLAINT_CATEGORIES, GARMENTS, MEASUREMENT_FIELDS } from '../domain/catalog.js';

const MODEL = process.env.BEDROCK_MODEL_ID || 'anthropic.claude-opus-5-5';
const REGION = process.env.BEDROCK_REGION || process.env.AWS_REGION || 'us-east-1';
const TIMEOUT_MS = +(process.env.BEDROCK_TIMEOUT_MS || 20000);

const state = { client: null, lastError: null, lastOkAt: null, disabledUntil: 0, calls: 0 };

function bedrockConfigured() {
  if (process.env.AI_MODE === 'offline') return false;
  if (process.env.AI_MODE === 'bedrock') return true;
  return !!(
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.AWS_BEARER_TOKEN_BEDROCK ||
    process.env.AWS_ACCESS_KEY_ID ||
    process.env.AWS_PROFILE
  );
}

export function aiStatus() {
  const configured = bedrockConfigured();
  return {
    mode: configured && Date.now() > state.disabledUntil ? 'bedrock' : 'offline',
    configured,
    model: configured ? MODEL : null,
    region: configured ? REGION : null,
    lastError: state.lastError,
    lastOkAt: state.lastOkAt,
    calls: state.calls,
  };
}

async function client() {
  if (state.client) return state.client;
  const { AnthropicBedrockMantle } = await import('@anthropic-ai/bedrock-sdk');
  state.client = new AnthropicBedrockMantle({ awsRegion: REGION, maxRetries: 1, timeout: TIMEOUT_MS });
  return state.client;
}

async function callClaude(system, user, maxTokens = 2000) {
  if (!bedrockConfigured() || Date.now() < state.disabledUntil) return null;
  try {
    const c = await client();
    state.calls++;
    const res = await c.messages.create({
      model: MODEL,
      max_tokens: maxTokens,
      output_config: { effort: 'low' },
      system,
      messages: [{ role: 'user', content: user }],
    });
    if (res.stop_reason === 'refusal') throw new Error('Model declined the request');
    const text = res.content
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('');
    state.lastOkAt = new Date().toISOString();
    state.lastError = null;
    return text;
  } catch (e) {
    state.lastError = `${e?.name || 'Error'}: ${String(e?.message || e).slice(0, 300)}`;
    // Back off for a minute so a missing permission doesn't slow every message.
    state.disabledUntil = Date.now() + 60_000;
    console.error('[bedrock]', state.lastError);
    return null;
  }
}

function parseJson(text) {
  if (!text) return null;
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

const UNDERSTAND_SYSTEM = `You are the order desk assistant of a small tailoring shop in Pakistan. Customers write on WhatsApp in Roman Urdu, Urdu script or English, often mixed, informal and with typos.
Read ONE new customer message (with context) and return ONLY a JSON object, no prose, with this shape:
{
 "intent": "order" | "complaint" | "status" | "thanks" | "greeting" | "other",
 "language": "roman_urdu" | "urdu" | "english",
 "customerName": string|null,
 "fields": {
   "garment": one of ${JSON.stringify(Object.keys(GARMENTS).filter((g) => g !== 'Alteration'))} or null,
   "quantity": integer|null,
   "fabric": string|null,
   "fabricSource": "customer"|"shop"|null,
   "design": string[] (short English design notes like "Sherwani (ban) collar", "Cuffs", "Round daaman", "Side pockets"),
   "embroidery": boolean|null,
   "urgent": boolean|null,
   "deliveryDate": ISO date string (YYYY-MM-DD) or null,
   "occasion": string|null,
   "memberLabel": "Self"|"Abbu"|"Ammi"|"Bhai"|"Beta"|"Begum"|other short label|null
 },
 "measurementSet": { field: inches } absolute values the customer gave,
 "measurementDeltas": { field: +/- inches } relative changes like "kameez 1 inch lambi" => {"length": 1},
 "profileAnswer": "yes"|"no"|null   (answer to "use your saved measurements?" or "confirm the order?"),
 "complaint": { "category": one of ${JSON.stringify(COMPLAINT_CATEGORIES)}, "text": string } | null
}
Measurement field keys: ${Object.keys(MEASUREMENT_FIELDS).join(', ')}.
Rules: only include fields the message actually states; use null otherwise. Resolve relative dates ("Friday tak", "kal", "15 tarikh", "agle hafte") against TODAY given in the context (Pakistan time). "suit"/"jora" for men means Shalwar Kameez. A complaint is about an already delivered item (tight sleeves, wrong length, bad stitching, late). If an order is in progress, follow-up details belong to that order (intent "order").`;

export async function understandMessage(text, ctx = {}) {
  const base = rulesUnderstand(text, ctx);
  const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
  const user = JSON.stringify({
    today,
    orderInProgress: ctx.intakeActive ? ctx.orderSummary : null,
    lastQuestionAsked: ctx.lastQuestion || null,
    savedProfile: ctx.profileSummary || null,
    recentMessages: (ctx.history || []).slice(-6),
    newMessage: text,
  });
  const out = parseJson(await callClaude(UNDERSTAND_SYSTEM, user, 1500));
  if (!out) return { ...base, source: 'rules' };
  // Merge: model output wins, rules fill gaps. Validate everything.
  const f = out.fields || {};
  const fields = { ...base.fields };
  if (f.garment && GARMENTS[f.garment]) fields.garment = f.garment;
  if (Number.isInteger(f.quantity) && f.quantity > 0 && f.quantity < 50) fields.quantity = f.quantity;
  if (typeof f.fabric === 'string' && f.fabric) fields.fabric = f.fabric;
  if (f.fabricSource === 'customer' || f.fabricSource === 'shop') fields.fabricSource = f.fabricSource;
  if (Array.isArray(f.design) && f.design.length) fields.design = f.design.filter((d) => typeof d === 'string').slice(0, 8);
  if (typeof f.embroidery === 'boolean') fields.embroidery = f.embroidery || !!base.fields.embroidery;
  if (typeof f.urgent === 'boolean') fields.urgent = f.urgent || !!base.fields.urgent;
  if (typeof f.deliveryDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(f.deliveryDate)) fields.deliveryDate = `${f.deliveryDate.slice(0, 10)}T12:00:00.000Z`;
  if (typeof f.occasion === 'string' && f.occasion) fields.occasion = f.occasion;
  if (typeof f.memberLabel === 'string' && f.memberLabel) fields.memberLabel = f.memberLabel.slice(0, 20);
  const cleanNums = (o, allowNeg) =>
    Object.fromEntries(
      Object.entries(o || {}).filter(([k, v]) => MEASUREMENT_FIELDS[k] && typeof v === 'number' && (allowNeg ? Math.abs(v) <= 6 && v !== 0 : v >= 3 && v <= 70))
    );
  const intents = ['order', 'complaint', 'status', 'thanks', 'greeting', 'other'];
  return {
    intent: intents.includes(out.intent) ? out.intent : base.intent,
    language: ['roman_urdu', 'urdu', 'english'].includes(out.language) ? out.language : base.language,
    customerName: typeof out.customerName === 'string' && out.customerName.length < 40 ? out.customerName : base.customerName,
    fields,
    measurementSet: { ...base.measurementSet, ...cleanNums(out.measurementSet) },
    measurementDeltas: { ...base.measurementDeltas, ...cleanNums(out.measurementDeltas, true) },
    profileAnswer: ['yes', 'no'].includes(out.profileAnswer) ? out.profileAnswer : base.profileAnswer,
    complaint:
      out.complaint && COMPLAINT_CATEGORIES.includes(out.complaint.category)
        ? { category: out.complaint.category, text: String(out.complaint.text || text) }
        : base.complaint,
    source: 'bedrock',
  };
}

const REPLY_SYSTEM = `You write WhatsApp replies for a small Pakistani tailoring shop. You are polite, warm and brief, like a good shop manager ("bhai", "ji", "InshaAllah" are fine).
You get a draft reply and the customer's language. Rewrite the draft in that language (roman_urdu = Urdu in Latin letters, urdu = Urdu script, english = simple English). Keep every fact, number, date, question and list item exactly. Do not invent prices, dates or promises. Max 90 words. Return only the reply text.`;

export async function polishReply(draft, language) {
  const out = await callClaude(REPLY_SYSTEM, JSON.stringify({ language, draft }), 800);
  if (!out || out.length < 5) return { text: draft, source: 'template' };
  return { text: out.trim(), source: 'bedrock' };
}

const INSIGHT_SYSTEM = `You are the operations analyst for a small tailoring shop in Pakistan. You get JSON with workload, deadline risks, complaint/alteration patterns and verified customer reviews.
Write a short morning briefing for the owner in simple English (a few Roman Urdu words are fine). Return ONLY JSON:
{"headline": string (max 14 words), "actions": [{"title": string (max 10 words), "why": string (max 30 words), "type": "assign"|"deadline"|"quality"|"customer"|"growth"}] (3 to 5 items, most urgent first)}
Use only facts from the data. Name tailors and order ids when relevant.`;

export async function briefing(data, fallback) {
  const out = parseJson(await callClaude(INSIGHT_SYSTEM, JSON.stringify(data), 1500));
  if (out && typeof out.headline === 'string' && Array.isArray(out.actions)) {
    return { ...out, actions: out.actions.slice(0, 5), source: 'bedrock' };
  }
  return { ...fallback, source: 'rules' };
}

const REVIEW_SYSTEM = `Classify a customer review of a tailoring order (Roman Urdu, Urdu or English). Return ONLY JSON:
{"sentiment":"positive"|"neutral"|"negative","issues": subset of ${JSON.stringify(COMPLAINT_CATEGORIES)},"praise": string[] (short English tags like "Perfect fitting","On time","Neat stitching","Good behaviour")}`;

export async function analyseReview(text, rating, fallback) {
  if (!text || text.trim().length < 3) return { ...fallback, source: 'rules' };
  const out = parseJson(await callClaude(REVIEW_SYSTEM, JSON.stringify({ rating, text }), 600));
  if (out && ['positive', 'neutral', 'negative'].includes(out.sentiment)) {
    return {
      sentiment: out.sentiment,
      issues: (out.issues || []).filter((i) => COMPLAINT_CATEGORIES.includes(i)),
      praise: (out.praise || []).filter((p) => typeof p === 'string').slice(0, 4),
      source: 'bedrock',
    };
  }
  return { ...fallback, source: 'rules' };
}
