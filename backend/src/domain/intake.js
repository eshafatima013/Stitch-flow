// KaamCard: the WhatsApp intake agent. Turns customer messages into a job card,
// asks for what is missing, reuses saved measurements (Naap Profile), handles
// complaints (ComplaintRadar) and status questions. Every reply is a DRAFT that
// the owner approves before it goes to the customer.
import { getStore } from '../store.js';
import { understandMessage, polishReply } from '../ai/index.js';
import { GARMENTS, MEASUREMENT_FIELDS, REQUIRED_MEASUREMENTS, FIT_NOTE_FOR, STAGE_LABELS } from './catalog.js';
import { suggestAssignment, computeSchedule, deadlineMs, ACTIVE } from './planner.js';
import { uid, loadAll, getSettings, saveSettings, logActivity, fmtDate, ago, priceEstimate, sendDraft } from './common.js';

const L = (lang, ru, en) => (lang === 'english' ? en : ru);
const first = (c) => (c.name ? c.name.split(' ')[0] : '');

export const custIdFor = (phone) => `c_${String(phone).replace(/\D/g, '')}`;

function memberFor(cust, label) {
  const want = (label || 'Self').toLowerCase();
  return cust.members.find((m) => m.label.toLowerCase() === want) || null;
}

const profileComplete = (m) => m && REQUIRED_MEASUREMENTS.every((k) => m.measurements?.[k] != null);

function measList(meas) {
  return Object.entries(MEASUREMENT_FIELDS)
    .filter(([k]) => meas?.[k] != null)
    .map(([k, label]) => `${label.split(' / ')[0]} ${meas[k]}`)
    .join(', ');
}

function orderLine(o, lang) {
  const parts = [`${o.quantity > 1 ? o.quantity + '× ' : ''}${o.garment || '?'}`];
  if (o.fabric) parts.push(o.fabric);
  if (o.design?.length) parts.push(o.design.join(', '));
  if (o.embroidery) parts.push('embroidery');
  if (o.deliveryDate) parts.push(lang === 'english' ? `by ${fmtDate(o.deliveryDate)}` : `${fmtDate(o.deliveryDate)} tak`);
  return parts.join(', ');
}

async function draftReply(ctx, text, kind) {
  let finalText = text;
  let source = 'template';
  if (ctx.lang === 'urdu') {
    const p = await polishReply(text, 'urdu');
    finalText = p.text;
    source = p.source;
  }
  const d = {
    id: uid('d'),
    phone: ctx.phone,
    customerId: ctx.cust.id,
    customerName: ctx.cust.name || ctx.phone,
    orderId: ctx.order?.id || null,
    kind,
    text: finalText,
    source,
    understoodBy: ctx.u.source,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  await getStore().put('drafts', d);
  ctx.drafts.push(d);
  return d;
}

export async function handleInbound(phone, text, opts = {}) {
  const store = getStore();
  const now = Date.now();
  phone = String(phone).trim();
  const settings = await getSettings();
  let cust = await store.get('customers', custIdFor(phone));
  const isNew = !cust;
  if (!cust) {
    cust = { id: custIdFor(phone), phone, name: opts.name || null, members: [], createdAt: new Date().toISOString(), intake: null, demo: true };
  }
  await store.put('messages', { id: uid('msg'), phone, customerId: cust.id, direction: 'in', text, at: new Date().toISOString() });

  let order = cust.intake?.orderId ? await store.get('orders', cust.intake.orderId) : null;
  if (order && order.status !== 'intake') order = null;

  const history = (await store.list('messages'))
    .filter((m) => m.phone === phone)
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(-7, -1)
    .map((m) => `${m.direction === 'in' ? 'Customer' : 'Shop'}: ${m.text}`);
  const member0 = memberFor(cust, order?.memberLabel || 'Self');
  const u = await understandMessage(text, {
    now: new Date(now),
    intakeActive: !!order,
    orderSummary: order ? { ...pick(order, ['garment', 'quantity', 'fabric', 'design', 'embroidery', 'deliveryDate', 'memberLabel', 'measurementSource']) } : null,
    lastQuestion: cust.intake?.lastQuestion,
    profileSummary: member0 ? { member: member0.label, measurements: member0.measurements, savedAt: member0.measuredAt } : null,
    history,
  });
  if (u.customerName && !cust.name) cust.name = u.customerName;
  const ctx = { phone, cust, order, u, lang: u.language, drafts: [], isNew, now, settings };

  if (u.intent === 'complaint' && u.complaint) await handleComplaint(ctx);
  else if (u.intent === 'status' && !order) await handleStatus(ctx);
  else if (u.intent === 'order' || order) await handleOrder(ctx, text);
  else if (u.intent === 'thanks') await draftReply(ctx, L(ctx.lang, `Bohat shukriya ${first(cust)} ji! Aap ki khidmat hamesha haazir hai. 🙏`, `Thank you so much ${first(cust)}! Always happy to help. 🙏`), 'thanks');
  else {
    const name = cust.name ? `${first(cust)} ${L(ctx.lang, 'bhai', '')}`.trim() : '';
    const hasProfile = cust.members.some(profileComplete);
    await draftReply(
      ctx,
      L(
        ctx.lang,
        `Wa alaikum assalam ${name}! Al-Noor Tailors mein khush aamdeed. Bataiye kya silwana hai aur kis din tak chahiye?${hasProfile ? ' Aap ke naap hamare paas save hain, dobara dene ki zaroorat nahi.' : ''}`,
        `Hello ${name}! Welcome to Al-Noor Tailors. What would you like stitched, and by which date?${hasProfile ? ' We already have your measurements saved.' : ''}`
      ),
      'greeting'
    );
  }

  await store.put('customers', ctx.cust);
  if (ctx.order) await store.put('orders', ctx.order);
  if (settings.autoSend) for (const d of ctx.drafts) await sendDraft(d.id, d.text);
  return { understanding: u, drafts: ctx.drafts, order: ctx.order, customer: ctx.cust };
}

function pick(o, keys) {
  return Object.fromEntries(keys.map((k) => [k, o[k]]));
}

async function newOrderId() {
  const s = await getSettings();
  const n = s.nextOrderNo || 1100;
  s.nextOrderNo = n + 1;
  await saveSettings(s);
  return `SF-${n}`;
}

async function handleOrder(ctx, text) {
  const { cust, u } = ctx;
  const store = getStore();
  const t = text.toLowerCase();
  let order = ctx.order;
  if (!order) {
    order = {
      id: await newOrderId(),
      status: 'intake',
      phone: ctx.phone,
      customerId: cust.id,
      customerName: cust.name || ctx.phone,
      memberLabel: 'Self',
      garment: null,
      quantity: null,
      fabric: null,
      design: [],
      embroidery: false,
      urgent: false,
      deliveryDate: null,
      measurements: {},
      measurementSource: null,
      measurementChanges: [],
      fitNotes: [],
      createdAt: new Date().toISOString(),
      channel: 'whatsapp',
      demo: true,
    };
    cust.intake = { orderId: order.id, lastQuestion: null };
    ctx.order = order;
    await logActivity('order', `New WhatsApp order started: ${order.id} from ${cust.name || ctx.phone}`);
  }
  const f = u.fields;
  const lastQ = cust.intake?.lastQuestion;
  const hasMeasContent = Object.keys(u.measurementSet).length || Object.keys(u.measurementDeltas).length;
  if (f.garment && (!order.garment || (!hasMeasContent && !u.profileAnswer && f.garment !== order.garment))) order.garment = f.garment;
  if (f.quantity) order.quantity = f.quantity;
  if (f.fabric) order.fabric = f.fabric;
  if (f.fabricSource) order.fabricSource = f.fabricSource;
  if (f.design?.length) order.design = [...new Set([...(order.design || []), ...f.design])];
  if (f.embroidery) order.embroidery = true;
  if (f.urgent) order.urgent = true;
  if (f.occasion) order.occasion = f.occasion;
  if (f.deliveryDate && lastQ !== 'date_change') order.deliveryDate = f.deliveryDate;
  if (f.memberLabel && f.memberLabel.toLowerCase() !== (order.memberLabel || 'self').toLowerCase()) {
    order.memberLabel = f.memberLabel;
    order.measurementSource = null;
    order.measurements = {};
  }
  order.customerName = cust.name || order.customerName;
  if (!order.quantity && order.garment) order.quantity = 1;

  let member = memberFor(cust, order.memberLabel);
  if (!member) {
    member = { id: uid('m'), label: order.memberLabel || 'Self', name: order.memberLabel === 'Self' ? cust.name : null, measurements: {}, measuredAt: null, fitNotes: [] };
    cust.members.push(member);
  }

  // Answers to the last question
  if (lastQ === 'reuse_profile') {
    if (u.profileAnswer === 'yes' || hasMeasContent) useProfile(order, member);
    else if (u.profileAnswer === 'no') {
      order.measurementSource = 'new';
      order.measurements = {};
    }
  } else if (!order.measurementSource && profileComplete(member) && Object.keys(u.measurementDeltas).length) {
    useProfile(order, member);
  }
  if (lastQ === 'date_change' && u.profileAnswer === 'yes' && cust.intake?.proposedDate) order.deliveryDate = cust.intake.proposedDate;
  if (lastQ === 'date_change' && f.deliveryDate) order.deliveryDate = f.deliveryDate;

  // New or changed measurements
  if (Object.keys(u.measurementSet).length) {
    if (!order.measurementSource) order.measurementSource = 'new';
    for (const [k, v] of Object.entries(u.measurementSet)) {
      if (order.measurementSource !== 'new' && order.measurements[k] != null && order.measurements[k] !== v) {
        order.measurementChanges.push({ field: k, from: order.measurements[k], to: v });
        order.measurementSource = 'profile+updated';
      }
      order.measurements[k] = v;
    }
  }
  for (const [k, d] of Object.entries(u.measurementDeltas)) {
    if (order.measurements[k] == null) continue;
    const from = order.measurements[k];
    order.measurements[k] = Math.round((from + d) * 4) / 4;
    order.measurementChanges.push({ field: k, from, to: order.measurements[k] });
    if (order.measurementSource === 'profile') order.measurementSource = 'profile+updated';
  }
  if (/shop (aa|a) ?(kar|ke|jaun|jaunga)|dukan (aa|a)|aa kar naap|a kar naap|visit the shop|come to the shop|naap (dene|de) (aa|a)/.test(t)) {
    order.measurementSource = 'at_shop';
  }

  // Confirmation of the full summary
  if (lastQ === 'confirm' && u.profileAnswer === 'yes' && !hasMeasContent && !f.deliveryDate && !f.garment) {
    return confirmOrder(ctx, order, member);
  }

  // What is still missing?
  const L2 = (ru, en) => L(ctx.lang, ru, en);
  const questions = [];
  let nextQ = null;
  if (!order.garment) questions.push(L2('Kya silwana hai? (shalwar kameez, kurta, waistcoat, sherwani...)', 'What would you like stitched? (shalwar kameez, kurta, waistcoat, sherwani...)'));
  if (!cust.name) questions.push(L2('Aap ka naam kya hai?', 'May I have your name?'));
  let profileQ = null;
  if (order.garment && !order.measurementSource) {
    if (profileComplete(member)) {
      profileQ = L2(
        `${member.label === 'Self' ? 'Aap' : member.label} ke purane naap hamare paas save hain (${ago(member.measuredAt)} update hue): ${measList(member.measurements)}. Yehi use karein? Koi tabdeeli ho to likh dein, jaise "kameez 1 inch lambi".`,
        `We have ${member.label === 'Self' ? 'your' : member.label + "'s"} saved measurements (updated ${ago(member.measuredAt)}): ${measList(member.measurements)}. Shall we use these? Tell us any change, e.g. "length 1 inch longer".`
      );
      if (member.fitNotes?.length) profileQ += L2(` (Note: ${member.fitNotes[member.fitNotes.length - 1].note})`, ` (Note: ${member.fitNotes[member.fitNotes.length - 1].note})`);
      nextQ = 'reuse_profile';
    } else {
      order.measurementSource = 'new';
    }
  }
  if (order.garment && order.measurementSource === 'new') {
    const miss = REQUIRED_MEASUREMENTS.filter((k) => order.measurements[k] == null);
    if (miss.length === REQUIRED_MEASUREMENTS.length)
      questions.push(L2(`Naap bhej dein (lambai, chest, kamar, teera, bazu, gala, shalwar) ya shop aa kar naap de dein.`, `Please send measurements (length, chest, waist, shoulder, sleeve, collar, shalwar) or visit the shop to be measured.`));
    else if (miss.length) questions.push(L2(`Bas yeh naap reh gaye: ${miss.map((k) => MEASUREMENT_FIELDS[k]).join(', ')}.`, `Just these measurements are missing: ${miss.map((k) => MEASUREMENT_FIELDS[k]).join(', ')}.`));
  }
  if (!order.deliveryDate) questions.push(L2('Kis din tak chahiye?', 'By which date do you need it?'));
  if (!order.fabric) questions.push(L2('Kapra aap denge ya shop se lena hai? Kaun sa kapra (wash & wear, cotton, khaddar...)?', 'Will you bring the fabric or buy it from us? Which fabric (wash & wear, cotton, khaddar...)?'));

  const ack = order.garment ? L2(`Note kar liya: ${orderLine(order, ctx.lang)}.`, `Noted: ${orderLine(order, ctx.lang)}.`) : '';
  const greet = ctx.isNew ? L2('Assalam o alaikum! Al-Noor Tailors mein khush aamdeed. ', 'Hello! Welcome to Al-Noor Tailors. ') : cust.name && !ctx.order?.garment ? `${cust.name} ${L2('bhai, ', ', ')}` : '';

  if (profileQ) {
    cust.intake.lastQuestion = 'reuse_profile';
    const extra = questions.slice(0, 2);
    await draftReply(ctx, `${greet}${ack} ${profileQ}${extra.length ? '\n' + extra.join('\n') : ''}`.trim(), 'clarify');
    return;
  }
  if (questions.length) {
    cust.intake.lastQuestion = 'details';
    await draftReply(ctx, `${greet}${ack}\n${questions.slice(0, 3).map((q) => `• ${q}`).join('\n')}`.trim(), 'clarify');
    return;
  }

  // Everything known: check if the date is realistic for the workshop.
  const data = await loadAll();
  const sug = suggestAssignment({ ...order, status: 'confirmed' }, data, ctx.now);
  const best = sug.ranked.find((r) => r.canDo) || sug.ranked[0];
  order.feasibility = best ? { slackDays: best.slackDays, etaLabel: best.etaLabel, worker: best.name } : null;
  if (best && best.slackDays < 0 && lastQ !== 'date_change') {
    const proposed = new Date(ctx.now + Math.ceil(best.etaDays + 0.5) * 86400000);
    const iso = new Date(Date.UTC(proposed.getUTCFullYear(), proposed.getUTCMonth(), proposed.getUTCDate(), 12)).toISOString();
    cust.intake.lastQuestion = 'date_change';
    cust.intake.proposedDate = iso;
    await draftReply(
      ctx,
      L2(
        `${ack}\nMaazrat, ${fmtDate(order.deliveryDate)} tak workshop mein kaam bohat zyada hai. Hum ${fmtDate(iso)} tak InshaAllah pakka de sakte hain. Chalega?`,
        `${ack}\nSorry, the workshop is fully booked until ${fmtDate(order.deliveryDate)}. We can surely deliver by ${fmtDate(iso)}. Is that okay?`
      ),
      'date_change'
    );
    return;
  }
  cust.intake.lastQuestion = 'confirm';
  const price = priceEstimate(order);
  const measNote =
    order.measurementSource === 'at_shop'
      ? L2('Naap: shop par lenge', 'Measurements: at the shop')
      : `${L2('Naap', 'Measurements')}: ${measList(order.measurements)}${order.measurementChanges.length ? ` (${L2('tabdeeli', 'changed')}: ${order.measurementChanges.map((c) => `${MEASUREMENT_FIELDS[c.field]} ${c.from}→${c.to}`).join(', ')})` : ''}`;
  await draftReply(
    ctx,
    L2(
      `Order ${order.id} ka khulasa:\n• ${orderLine(order, ctx.lang)}${order.memberLabel !== 'Self' ? ` (${order.memberLabel} ke liye)` : ''}\n• ${measNote}\n• Andaazan qeemat: Rs ${price.toLocaleString()} (owner confirm karenge)\nSab theek hai to "haan" likh dein.`,
      `Order ${order.id} summary:\n• ${orderLine(order, ctx.lang)}${order.memberLabel !== 'Self' ? ` (for ${order.memberLabel})` : ''}\n• ${measNote}\n• Estimated price: Rs ${price.toLocaleString()} (owner will confirm)\nReply "yes" to confirm.`
    ),
    'confirm'
  );
}

function useProfile(order, member) {
  order.measurements = { ...member.measurements };
  order.measurementSource = 'profile';
  order.fitNotes = [...(member.fitNotes || [])];
}

async function confirmOrder(ctx, order, member) {
  const { cust } = ctx;
  order.status = 'confirmed';
  order.confirmedAt = new Date().toISOString();
  order.price = priceEstimate(order);
  order.stageHistory = [{ stage: 'confirmed', at: order.confirmedAt }];
  // Save measurements to the Naap Profile for next time.
  if (order.measurementSource && order.measurementSource !== 'at_shop' && Object.keys(order.measurements).length) {
    const changed = JSON.stringify(member.measurements) !== JSON.stringify(order.measurements);
    member.measurements = { ...order.measurements };
    if (changed || !member.measuredAt) member.measuredAt = new Date().toISOString();
    if (!member.name && member.label === 'Self') member.name = cust.name;
  }
  cust.intake = null;
  const data = await loadAll();
  data.orders = data.orders.filter((o) => o.id !== order.id).concat(order);
  order.suggestion = suggestAssignment(order, data, ctx.now);
  await logActivity('order', `${order.id} confirmed by customer on WhatsApp. AI suggests ${order.suggestion.ranked[0]?.name || 'n/a'}.`);
  await draftReply(
    ctx,
    L(
      ctx.lang,
      `Shukriya ${first(cust)}! Order ${order.id} confirm ho gaya. ${fmtDate(order.deliveryDate)} tak InshaAllah tayyar hoga. Tayyar hone par photo ke sath message karenge.`,
      `Thank you ${first(cust)}! Order ${order.id} is confirmed and will be ready by ${fmtDate(order.deliveryDate)}. We'll send you a photo when it's ready.`
    ),
    'confirmed'
  );
}

async function handleComplaint(ctx) {
  const { cust, u } = ctx;
  const store = getStore();
  const orders = (await store.list('orders'))
    .filter((o) => o.customerId === cust.id && ['delivered', 'ready'].includes(o.status) && o.garment !== 'Alteration')
    .sort((a, b) => (b.deliveredAt || b.createdAt).localeCompare(a.deliveredAt || a.createdAt));
  const src = orders[0];
  if (!src) {
    await draftReply(ctx, L(ctx.lang, 'Maazrat ke aap ko takleef hui. Kis order ki baat kar rahe hain? Order number ya tasveer bhej dein.', 'Sorry for the trouble. Which order is this about? Please send the order number or a photo.'), 'complaint');
    return;
  }
  const cat = u.complaint.category;
  const complaint = {
    id: uid('cmp'),
    orderId: src.id,
    customerId: cust.id,
    memberLabel: src.memberLabel || 'Self',
    workerId: src.assignedTo,
    garment: src.garment,
    category: cat,
    text: u.complaint.text,
    source: 'whatsapp',
    createdAt: new Date().toISOString(),
    demo: true,
  };
  await store.put('complaints', complaint);
  // Learn: add a fit note to the customer's profile.
  const member = memberFor(cust, src.memberLabel);
  const fn = FIT_NOTE_FOR[cat];
  if (member && fn) {
    member.fitNotes = [...(member.fitNotes || []), { note: fn.note, field: fn.field, orderId: src.id, at: new Date().toISOString() }];
  }
  // Create a free alteration job.
  const alt = {
    id: await newOrderId(),
    status: 'confirmed',
    phone: ctx.phone,
    customerId: cust.id,
    customerName: cust.name || ctx.phone,
    memberLabel: src.memberLabel,
    garment: 'Alteration',
    quantity: 1,
    fabric: null,
    design: [`Fix: ${cat}`, `Original order ${src.id}`],
    embroidery: false,
    urgent: true,
    parentOrderId: src.id,
    complaintId: complaint.id,
    deliveryDate: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + 2, 12)).toISOString(),
    measurements: { ...(src.measurements || {}) },
    fitNotes: member?.fitNotes?.slice(-1) || [],
    measurementSource: 'profile',
    measurementChanges: [],
    createdAt: new Date().toISOString(),
    confirmedAt: new Date().toISOString(),
    stageHistory: [{ stage: 'confirmed', at: new Date().toISOString() }],
    price: 0,
    channel: 'whatsapp',
    demo: true,
  };
  const data = await loadAll();
  data.orders.push(alt);
  alt.suggestion = suggestAssignment(alt, data, ctx.now);
  await store.put('orders', alt);
  ctx.order = null;
  await logActivity('complaint', `ComplaintRadar: "${cat}" on ${src.id} (${src.garment}). Alteration job ${alt.id} created and fit note saved to ${cust.name || ctx.phone}'s profile.`);
  await draftReply(
    ctx,
    L(
      ctx.lang,
      `Maazrat ${first(cust)} ji, aap ko takleef hui. Order ${src.id} ka masla ("${cat}") note kar liya hai. Suit le aayein, ${fmtDate(alt.deliveryDate)} tak muft theek kar ke denge. Aap ke profile mein bhi note kar diya hai taa ke agli baar aisa na ho.`,
      `Sorry about this, ${first(cust)}. We've noted the issue on order ${src.id} ("${cat}"). Please bring it in and we'll fix it free of charge by ${fmtDate(alt.deliveryDate)}. We've also saved a note on your profile so it doesn't happen again.`
    ),
    'complaint'
  );
}

async function handleStatus(ctx) {
  const { cust } = ctx;
  const data = await loadAll();
  const mine = data.orders
    .filter((o) => o.customerId === cust.id && o.status !== 'intake' && o.status !== 'delivered')
    .sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate));
  if (!mine.length) {
    await draftReply(ctx, L(ctx.lang, 'Is waqt aap ka koi order zair-e-takmeel nahi hai. Naya order dena ho to bata dein!', "You don't have an order in progress right now. Let us know if you'd like to place one!"), 'status');
    return;
  }
  const sched = computeSchedule(data.orders, data.workers, ctx.now);
  const lines = mine.map((o) => {
    if (o.status === 'ready') return L(ctx.lang, `• ${o.id} (${o.garment}): tayyar hai! Jab chahein le jayein.`, `• ${o.id} (${o.garment}): ready for pickup!`);
    const eta = sched.byOrder[o.id]?.eta;
    const onTrack = !eta || eta <= deadlineMs(o);
    return L(
      ctx.lang,
      `• ${o.id} (${o.garment}): abhi "${STAGE_LABELS[o.status]}" mein hai. ${onTrack ? `${fmtDate(o.deliveryDate)} tak InshaAllah tayyar hoga.` : 'Thori der ho sakti hai, owner aap ko khud update denge.'}`,
      `• ${o.id} (${o.garment}): currently in "${STAGE_LABELS[o.status]}". ${onTrack ? `On track for ${fmtDate(o.deliveryDate)}.` : 'It may be slightly late; the owner will update you.'}`
    );
  });
  ctx.order = null;
  await draftReply(ctx, `${L(ctx.lang, 'Ji', 'Hi')} ${first(cust)}!\n${lines.join('\n')}`, 'status');
  void ACTIVE;
}
