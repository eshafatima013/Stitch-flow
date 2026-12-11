import crypto from 'node:crypto';
import { getStore } from '../store.js';
import { GARMENTS, QC_DEFAULT } from './catalog.js';

export const uid = (p) => `${p}_${crypto.randomBytes(5).toString('hex')}`;

export async function loadAll() {
  const s = getStore();
  const [orders, workers, complaints, reviews, customers] = await Promise.all([
    s.list('orders'),
    s.list('workers'),
    s.list('complaints'),
    s.list('reviews'),
    s.list('customers'),
  ]);
  return { orders, workers, complaints, reviews, customers };
}

export async function getSettings() {
  const s = (await getStore().get('settings', 'shop')) || {};
  return {
    id: 'shop',
    shopName: 'Al-Noor Tailors',
    city: 'Rawalpindi',
    nextOrderNo: 1100,
    autoSend: false,
    qcChecklist: [...QC_DEFAULT],
    actedPatterns: [],
    ...s,
  };
}
export const saveSettings = (s) => getStore().put('settings', s);

export async function logActivity(type, text, extra = {}) {
  await getStore().put('activity', { id: uid('act'), type, text, at: new Date().toISOString(), ...extra });
}

// Dates shown in Pakistan time
export function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(new Date(iso).getTime() + 5 * 3600e3);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export function ago(iso) {
  if (!iso) return 'a while ago';
  const days = Math.round((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days < 1) return 'today';
  if (days < 30) return `${days} days ago`;
  const m = Math.round(days / 30);
  return `${m} month${m > 1 ? 's' : ''} ago`;
}

export function priceEstimate(o) {
  const g = GARMENTS[o.garment] || GARMENTS['Shalwar Kameez'];
  let p = g.price * (o.quantity || 1);
  if (o.embroidery) p += 3000 * (o.quantity || 1);
  if (o.fabricSource === 'shop') p += 2200 * (o.quantity || 1);
  if (o.urgent) p = Math.round((p * 1.2) / 100) * 100;
  return p;
}

// Owner-approved send: the only path by which a message reaches a customer.
export async function sendDraft(draftId, text, origin) {
  const store = getStore();
  const d = await store.get('drafts', draftId);
  if (!d || d.status !== 'pending') return null;
  let body = (text ?? d.text).replaceAll('{{origin}}', origin || '');
  d.status = 'sent';
  d.sentText = body;
  d.sentAt = new Date().toISOString();
  await store.put('drafts', d);
  await store.put('messages', {
    id: uid('msg'),
    phone: d.phone,
    customerId: d.customerId,
    direction: 'out',
    text: body,
    at: d.sentAt,
    orderId: d.orderId,
    approvedBy: 'owner',
    aiDrafted: true,
    attachment: d.attachment || null,
  });
  return d;
}
