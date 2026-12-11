// HTTP API, shared by the local server and the AWS Lambda handler.
import crypto from 'node:crypto';
import { getStore } from './store.js';
import { seed, suitSvg } from './seed.js';
import { aiStatus, briefing, analyseReview } from './ai/index.js';
import { sentimentOf, classifyComplaint } from './ai/rules.js';
import { handleInbound, custIdFor } from './domain/intake.js';
import { computeSchedule, riskOf, suggestAssignment, buildAlerts, ACTIVE } from './domain/planner.js';
import { complaintPatterns, reviewInsights, trustStats, fallbackBriefing } from './domain/radar.js';
import { loadAll, getSettings, saveSettings, logActivity, sendDraft, uid, fmtDate } from './domain/common.js';
import { STAGES, STAGE_LABELS, FIT_NOTE_FOR } from './domain/catalog.js';
import { savePhoto, photoUrlFor, readPhoto } from './photos.js';

class HttpError extends Error {
  constructor(status, msg) {
    super(msg);
    this.status = status;
  }
}
const need = (v, msg = 'Not found') => {
  if (!v) throw new HttpError(404, msg);
  return v;
};

let seeding = null;
async function ensureSeeded() {
  const s = await getStore().get('settings', 'shop');
  if (s) return;
  seeding ??= seed().finally(() => (seeding = null));
  await seeding;
}

async function withPhoto(o) {
  if (o.photoKey && !o.photoUrl) o.photoUrl = await photoUrlFor(o.photoKey);
  return o;
}

async function buildState() {
  const store = getStore();
  const data = await loadAll();
  const [drafts, settings, activity, messages] = await Promise.all([store.list('drafts'), getSettings(), store.list('activity'), store.list('messages')]);
  const now = Date.now();
  const sched = computeSchedule(data.orders, data.workers, now);
  const orders = await Promise.all(
    data.orders.map(async (o) => {
      const r = riskOf(o, sched, now);
      if (ACTIVE.includes(o.status) && !o.assignedTo) o.suggestion = suggestAssignment(o, data, now);
      return withPhoto({ ...o, risk: r, eta: sched.byOrder[o.id]?.eta ? new Date(sched.byOrder[o.id].eta).toISOString() : null });
    })
  );
  const rev = reviewInsights(data);
  const workers = data.workers.map((w) => ({ ...w, load: sched.byWorker[w.id], reviews: rev.perWorker.find((p) => p.workerId === w.id) }));
  const alerts = buildAlerts(data, now);
  const patterns = complaintPatterns(data, now, settings.actedPatterns);
  // Conversations list for the inbox
  const convo = {};
  for (const m of messages) {
    const c = (convo[m.phone] ??= { phone: m.phone, customerId: m.customerId, last: null, count: 0 });
    c.count++;
    if (!c.last || m.at > c.last.at) c.last = m;
  }
  const custById = Object.fromEntries(data.customers.map((c) => [c.id, c]));
  const conversations = Object.values(convo)
    .map((c) => ({ ...c, name: custById[c.customerId]?.name || c.phone, pending: drafts.filter((d) => d.phone === c.phone && d.status === 'pending').length }))
    .sort((a, b) => b.last.at.localeCompare(a.last.at));
  return {
    now: new Date(now).toISOString(),
    ai: aiStatus(),
    storage: store.kind(),
    settings,
    workers,
    orders: orders.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    customers: data.customers,
    drafts: drafts.filter((d) => d.status === 'pending').sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    complaints: data.complaints.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    reviews: data.reviews.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    alerts,
    patterns,
    reviewInsights: rev,
    trust: trustStats(data),
    conversations,
    activity: activity.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30),
    stages: STAGES.map((s) => ({ id: s, label: STAGE_LABELS[s] })),
  };
}

let briefCache = { at: 0, key: '', value: null };

const routes = [];
const route = (method, pattern, fn) => {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '$');
  routes.push({ method, re, keys, fn });
};

route('GET', '/api/health', async () => ({ ok: true, ai: aiStatus(), storage: getStore().kind() }));
route('GET', '/api/state', async () => buildState());

route('POST', '/api/demo/reset', async () => {
  await seed();
  briefCache = { at: 0, key: '', value: null };
  return { ok: true };
});

route('POST', '/api/settings', async ({ body }) => {
  const s = await getSettings();
  if (typeof body.autoSend === 'boolean') s.autoSend = body.autoSend;
  await saveSettings(s);
  return s;
});

// ---- WhatsApp (simulated phone) ----
route('POST', '/api/whatsapp/inbound', async ({ body }) => {
  const text = String(body.text || '').trim().slice(0, 1000);
  const phone = String(body.phone || '').trim();
  if (!text || !/^\+?\d{7,15}$/.test(phone.replace(/\s/g, ''))) throw new HttpError(400, 'phone and text are required');
  const r = await handleInbound(phone.replace(/\s/g, ''), text, { name: body.name });
  return { understanding: r.understanding, drafts: r.drafts, orderId: r.order?.id || null };
});

route('GET', '/api/whatsapp/thread', async ({ query }) => {
  const phone = query.phone;
  const msgs = (await getStore().list('messages')).filter((m) => m.phone === phone).sort((a, b) => a.at.localeCompare(b.at));
  const cust = await getStore().get('customers', custIdFor(phone));
  return { messages: msgs, customer: cust };
});

// ---- Owner approvals ----
route('POST', '/api/drafts/:id/approve', async ({ params, body }) => {
  const d = need(await sendDraft(params.id, body.text, body.origin), 'Draft not found or already handled');
  await logActivity('message', `Owner approved and sent a ${d.kind.replace('_', ' ')} reply to ${d.customerName}`);
  return d;
});
route('POST', '/api/drafts/:id/discard', async ({ params }) => {
  const s = getStore();
  const d = need(await s.get('drafts', params.id));
  d.status = 'discarded';
  await s.put('drafts', d);
  return d;
});

// ---- Orders / production ----
route('GET', '/api/orders/:id/suggest', async ({ params }) => {
  const data = await loadAll();
  const o = need(data.orders.find((x) => x.id === params.id));
  return suggestAssignment(o, data);
});

route('POST', '/api/orders/:id/assign', async ({ params, body }) => {
  const s = getStore();
  const o = need(await s.get('orders', params.id));
  const w = need(await s.get('workers', body.workerId), 'Worker not found');
  const prev = o.assignedTo;
  o.assignedTo = w.id;
  o.assignedAt = new Date().toISOString();
  o.assignmentApprovedBy = 'owner';
  o.followedAi = o.suggestion?.best === w.id || body.fromAlert === true;
  if (o.status === 'intake') throw new HttpError(400, 'Order is still being taken');
  await s.put('orders', o);
  await logActivity('assign', prev ? `${o.id} moved from ${(await s.get('workers', prev))?.name} to ${w.name} (owner approved)` : `${o.id} assigned to ${w.name} (owner approved${o.followedAi ? ' AI suggestion' : ''})`);
  return o;
});

route('POST', '/api/orders/:id/stage', async ({ params, body }) => {
  const s = getStore();
  const o = need(await s.get('orders', params.id));
  const settings = await getSettings();
  const target = body.stage || STAGES[STAGES.indexOf(o.status) + 1];
  if (!STAGES.includes(target) || target === 'intake') throw new HttpError(400, 'Invalid stage');
  if (STAGES.indexOf(target) >= STAGES.indexOf('cutting') && !o.assignedTo) throw new HttpError(400, 'Assign a tailor first');
  if (target === 'ready') {
    if (!o.photoKey && !o.photoUrl) throw new HttpError(400, 'Add a photo of the finished piece first (photo proof)');
    const checked = body.qcChecked || o.qcChecked || [];
    const missingQc = settings.qcChecklist.filter((q) => !checked.includes(q));
    if (missingQc.length) throw new HttpError(400, `Complete the quality checklist first: ${missingQc[0]}`);
    o.qcChecked = checked;
  }
  o.status = target;
  o.stageHistory = [...(o.stageHistory || []), { stage: target, at: new Date().toISOString() }];
  let draft = null;
  if (target === 'ready') {
    draft = {
      id: uid('d'),
      phone: o.phone,
      customerId: o.customerId,
      customerName: o.customerName,
      orderId: o.id,
      kind: 'ready_notice',
      text: `Assalam o alaikum ${o.customerName.split(" ")[0]}! Aap ka order ${o.id} (${o.garment}) tayyar hai. Tasveer saath bhej rahe hain. Jab chahein shop se le jayein. Al-Noor Tailors`,
      attachment: o.photoKey ? { photoKey: o.photoKey } : { photoUrl: o.photoUrl },
      source: 'template',
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
  }
  if (target === 'delivered') {
    o.deliveredAt = new Date().toISOString();
    o.reviewToken ??= crypto.randomBytes(9).toString('base64url');
    draft = {
      id: uid('d'),
      phone: o.phone,
      customerId: o.customerId,
      customerName: o.customerName,
      orderId: o.id,
      kind: 'review_link',
      text: `Shukriya ${o.customerName.split(" ")[0]}! Umeed hai ${o.garment} pasand aaya hoga. 1 minute mein apni rai dein (sirf aap ka order, verified review): {{origin}}/#/review/${o.reviewToken}`,
      source: 'template',
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
  }
  if (draft) await s.put('drafts', draft);
  await s.put('orders', o);
  await logActivity('stage', `${o.id} moved to ${STAGE_LABELS[target]}${draft ? ' (message drafted for owner approval)' : ''}`);
  return { order: o, draft };
});

route('POST', '/api/orders/:id/qc', async ({ params, body }) => {
  const s = getStore();
  const o = need(await s.get('orders', params.id));
  o.qcChecked = Array.isArray(body.checked) ? body.checked.map(String) : [];
  await s.put('orders', o);
  return o;
});

route('POST', '/api/orders/:id/photo', async ({ params, body }) => {
  const s = getStore();
  const o = need(await s.get('orders', params.id));
  let dataUrl = body.dataUrl;
  if (body.demo) dataUrl = suitSvg(['#1f6f5c', '#2f4858', '#6d597a', '#355070', '#3a5a40'][Math.floor(Math.random() * 5)], o.garment);
  if (!/^data:image\/(png|jpe?g|webp|svg\+xml);base64,/.test(dataUrl || '')) throw new HttpError(400, 'Send a base64 image');
  if (dataUrl.length > 4_000_000) throw new HttpError(413, 'Image too large');
  const saved = await savePhoto(o.id, dataUrl);
  Object.assign(o, saved);
  await s.put('orders', o);
  await logActivity('photo', `Finished-piece photo added to ${o.id} (photo proof)`);
  return withPhoto(o);
});

route('GET', '/api/photos/:key', async ({ params }) => {
  const r = await readPhoto(decodeURIComponent(params.key));
  return { __raw: true, ...need(r) };
});

// ---- Alerts & insights ----
route('POST', '/api/alerts/apply', async ({ body }) => {
  const s = getStore();
  const o = need(await s.get('orders', body.orderId));
  const w = need(await s.get('workers', body.workerId));
  const prev = o.assignedTo;
  o.assignedTo = w.id;
  o.assignedAt = new Date().toISOString();
  o.assignmentApprovedBy = 'owner';
  await s.put('orders', o);
  await logActivity('assign', `Deadline fix approved: ${o.id} ${prev ? 'moved' : 'assigned'} to ${w.name}`);
  return o;
});

route('GET', '/api/insights/briefing', async ({ query }) => {
  const data = await loadAll();
  const settings = await getSettings();
  const now = Date.now();
  const sched = computeSchedule(data.orders, data.workers, now);
  const alerts = buildAlerts(data, now);
  const patterns = complaintPatterns(data, now, settings.actedPatterns);
  const reviewsInfo = reviewInsights(data);
  const unassigned = data.orders.filter((o) => ACTIVE.includes(o.status) && !o.assignedTo);
  const suggestions = unassigned.map((o) => suggestAssignment(o, data, now));
  const key = JSON.stringify([alerts.map((a) => a.id), patterns.map((p) => p.id + p.acted), suggestions.map((s) => s.best), data.reviews.length]);
  if (!query.refresh && briefCache.value && briefCache.key === key && now - briefCache.at < 10 * 60e3) return briefCache.value;
  const fb = fallbackBriefing({ alerts, patterns, suggestions, reviewsInfo, workers: data.workers, schedule: sched });
  const payload = {
    today: fmtDate(new Date().toISOString()),
    workers: data.workers.map((w) => ({ name: w.name, skills: w.skills, ...sched.byWorker[w.id], rating: reviewsInfo.perWorker.find((p) => p.workerId === w.id)?.rating })),
    deadlineAlerts: alerts.map((a) => ({ level: a.level, title: a.title, detail: a.detail, suggestedFix: a.fix?.text })),
    unassignedOrders: suggestions.map((s) => ({ orderId: s.orderId, aiSuggestion: s.summary })),
    complaintPatterns: patterns.map((p) => ({ insight: p.insight, recommendation: p.recommendation, alreadyFixed: p.acted })),
    reviewSummary: reviewsInfo,
  };
  const value = await briefing(payload, fb);
  briefCache = { at: now, key, value };
  return value;
});

route('POST', '/api/insights/approve-fix', async ({ body }) => {
  const settings = await getSettings();
  const data = await loadAll();
  const p = need(complaintPatterns(data, Date.now(), settings.actedPatterns).find((x) => x.id === body.patternId), 'Pattern not found');
  if (p.qcItem && !settings.qcChecklist.includes(p.qcItem)) settings.qcChecklist.push(p.qcItem);
  if (!settings.actedPatterns.includes(p.id)) settings.actedPatterns.push(p.id);
  await saveSettings(settings);
  await logActivity('quality', `Owner approved fix for "${p.category}": ${p.qcItem ? `added QC step "${p.qcItem}"` : p.recommendation}`);
  return settings;
});

// ---- Public: verified review + trust page (no phone numbers exposed) ----
route('GET', '/api/review/:token', async ({ params }) => {
  const data = await loadAll();
  const o = need(data.orders.find((x) => x.reviewToken === params.token && x.status === 'delivered'), 'Review link not valid');
  const settings = await getSettings();
  const existing = data.reviews.find((r) => r.orderId === o.id);
  await withPhoto(o);
  return {
    shopName: settings.shopName,
    order: { id: o.id, garment: o.garment, quantity: o.quantity, deliveredAt: o.deliveredAt, photoUrl: o.photoUrl, customerFirstName: o.customerName.split(' ')[0] },
    alreadyReviewed: !!existing,
    review: existing || null,
  };
});

route('POST', '/api/review/:token', async ({ params, body }) => {
  const s = getStore();
  const data = await loadAll();
  const o = need(data.orders.find((x) => x.reviewToken === params.token && x.status === 'delivered'), 'Review link not valid');
  if (data.reviews.find((r) => r.orderId === o.id)) throw new HttpError(409, 'This order already has a review');
  const rating = Math.round(Number(body.rating));
  if (!(rating >= 1 && rating <= 5)) throw new HttpError(400, 'Rating must be 1 to 5');
  const text = String(body.text || '').slice(0, 600);
  const tags = Array.isArray(body.tags) ? body.tags.map(String).slice(0, 6) : [];
  const fbIssue = classifyComplaint(text);
  const analysis = await analyseReview(text, rating, { sentiment: sentimentOf(text, rating), issues: fbIssue ? [fbIssue] : [], praise: tags });
  await withPhoto(o);
  const parts = o.customerName.split(' ');
  const review = {
    id: uid('rev'),
    orderId: o.id,
    token: o.reviewToken,
    rating,
    text,
    praise: [...new Set([...(tags || []), ...(analysis.praise || [])])].slice(0, 4),
    issues: analysis.issues,
    sentiment: analysis.sentiment,
    analysedBy: analysis.source,
    workerId: o.assignedTo,
    garment: o.garment,
    embroidery: !!o.embroidery,
    customerFirstName: `${parts[0]}${parts[1] ? ' ' + parts[1][0] + '.' : ''}`,
    photoUrl: o.photoKey ? null : o.photoUrl,
    photoKey: o.photoKey || null,
    verified: true,
    createdAt: new Date().toISOString(),
  };
  await s.put('reviews', review);
  // Negative review feeds ComplaintRadar and the customer's fit notes.
  for (const issue of review.issues) {
    await s.put('complaints', { id: uid('cmp'), orderId: o.id, customerId: o.customerId, memberLabel: o.memberLabel, workerId: o.assignedTo, garment: o.garment, category: issue, text, source: 'review', createdAt: review.createdAt });
    const fn = FIT_NOTE_FOR[issue];
    const cust = await s.get('customers', o.customerId);
    const m = cust?.members.find((x) => x.label === (o.memberLabel || 'Self'));
    if (fn && m) {
      m.fitNotes = [...(m.fitNotes || []), { note: fn.note, field: fn.field, orderId: o.id, at: review.createdAt }];
      await s.put('customers', cust);
    }
  }
  await logActivity('review', `Verified review for ${o.id}: ${'★'.repeat(rating)}${review.issues.length ? ` (issues: ${review.issues.join(', ')})` : ''}`);
  return review;
});

route('GET', '/api/trust', async () => {
  const data = await loadAll();
  const settings = await getSettings();
  const rev = reviewInsights(data);
  const reviews = await Promise.all(
    data.reviews
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(async (r) => ({
        id: r.id,
        rating: r.rating,
        text: r.text,
        praise: r.praise,
        garment: r.garment,
        customerFirstName: r.customerFirstName,
        tailor: data.workers.find((w) => w.id === r.workerId)?.name,
        photoUrl: r.photoKey ? await photoUrlFor(r.photoKey) : r.photoUrl,
        verified: true,
        orderRef: `${r.orderId.slice(0, 4)}•••`,
        createdAt: r.createdAt,
      }))
  );
  return {
    shopName: settings.shopName,
    city: settings.city,
    stats: trustStats(data),
    tailors: rev.perWorker.filter((w) => w.count).map((w) => ({ name: w.name, rating: w.rating, count: w.count, topPraise: w.topPraise, bestSkill: w.bestSkill })),
    reviews,
    demo: true,
  };
});

export async function handle({ method, path, query = {}, body = {} }) {
  try {
    if (path !== '/api/health') await ensureSeeded();
    for (const r of routes) {
      if (r.method !== method) continue;
      const m = path.match(r.re);
      if (!m) continue;
      const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      const result = await r.fn({ params, query, body: body || {} });
      if (result?.__raw) return { status: 200, raw: result };
      return { status: 200, body: result };
    }
    return { status: 404, body: { error: 'Not found' } };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, body: { error: e.message } };
    console.error(e);
    return { status: 500, body: { error: 'Server error', detail: String(e.message || e) } };
  }
}
