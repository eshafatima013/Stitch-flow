import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_FILE = path.join(os.tmpdir(), `stitchflow-test-${process.pid}.json`);
process.env.AI_MODE = 'offline';
const { handle } = await import('../src/router.js');
const call = (method, p, body) => handle({ method, path: p, body, query: {} });

test('repeat customer: saved profile reused, one change applied, owner approval required', async () => {
  await call('POST', '/api/demo/reset');
  let r = await call('POST', '/api/whatsapp/inbound', { phone: '+923001110001', text: '2 shalwar kameez wash n wear, agle jumma tak' });
  assert.match(r.body.drafts[0].text, /purane naap/);
  r = await call('POST', '/api/whatsapp/inbound', { phone: '+923001110001', text: 'haan, bas kameez 1 inch lambi' });
  assert.match(r.body.drafts[0].text, /41→42/);
  r = await call('POST', '/api/whatsapp/inbound', { phone: '+923001110001', text: 'haan' });
  const orderId = r.body.orderId;
  const state = (await call('GET', '/api/state')).body;
  const o = state.orders.find((x) => x.id === orderId);
  assert.equal(o.status, 'confirmed');
  assert.equal(o.measurements.length, 42);
  // Nothing reached the customer without approval
  const thread = (await handle({ method: 'GET', path: '/api/whatsapp/thread', query: { phone: '+923001110001' } })).body;
  assert.equal(thread.messages.filter((m) => m.direction === 'out' && m.at > o.createdAt).length, 0);
  assert.ok(state.drafts.length >= 3);
});

test('overbooked tailor gets a rebalance suggestion that keeps the specialist on embroidery', async () => {
  await call('POST', '/api/demo/reset');
  const state = (await call('GET', '/api/state')).body;
  const reb = state.alerts.find((a) => a.id === 'rebalance-w_rafiq');
  assert.ok(reb, 'expected a rebalance alert for Ustad Rafiq');
  assert.equal(reb.fix.orderId, 'SF-1090');
  assert.equal(reb.fix.workerId, 'w_bilal');
  await call('POST', '/api/alerts/apply', { orderId: reb.fix.orderId, workerId: reb.fix.workerId });
  const after = (await call('GET', '/api/state')).body;
  assert.ok(!after.alerts.some((a) => a.kind === 'deadline' && a.level === 'high'));
});

test('ready needs photo + QC; delivered creates a one-time verified review link', async () => {
  await call('POST', '/api/demo/reset');
  let r = await call('POST', '/api/orders/SF-1099/stage', { stage: 'ready' });
  assert.equal(r.status, 400);
  await call('POST', '/api/orders/SF-1099/photo', { demo: true });
  const s = (await call('GET', '/api/state')).body.settings;
  r = await call('POST', '/api/orders/SF-1099/stage', { stage: 'ready', qcChecked: s.qcChecklist });
  assert.equal(r.body.order.status, 'ready');
  r = await call('POST', '/api/orders/SF-1099/stage', { stage: 'delivered' });
  const token = r.body.order.reviewToken;
  r = await call('POST', `/api/review/${token}`, { rating: 2, text: 'bazu tang hain' });
  assert.deepEqual(r.body.issues, ['Sleeves tight']);
  r = await call('POST', `/api/review/${token}`, { rating: 5, text: 'again' });
  assert.equal(r.status, 409);
});
