import React, { useState } from 'react';
import { fmtDate } from '../api.js';
import { Avatar, DueChip, RiskChip, StageChip } from '../ui.jsx';

const FILTERS = [
  ['open', 'Open', (o) => o.status !== 'delivered'],
  ['intake', 'Taking order', (o) => o.status === 'intake'],
  ['unassigned', 'Unassigned', (o) => o.status !== 'intake' && o.status !== 'delivered' && !o.assignedTo],
  ['risk', 'At risk', (o) => ['high', 'medium'].includes(o.risk?.level)],
  ['delivered', 'Delivered', (o) => o.status === 'delivered'],
  ['all', 'All', () => true],
];

export default function Orders({ state, openOrder }) {
  const [f, setF] = useState('open');
  const fn = FILTERS.find((x) => x[0] === f)[2];
  const list = state.orders.filter(fn);
  const workers = Object.fromEntries(state.workers.map((w) => [w.id, w]));
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Job cards</h1>
          <p className="muted">Created by the AI from WhatsApp chats. Click any card for details, assignment and photo proof.</p>
        </div>
      </div>
      <div className="tabs">
        {FILTERS.map(([id, label, ff]) => (
          <button key={id} className={f === id ? 'active' : ''} onClick={() => setF(id)}>
            {label} <span className="muted">{state.orders.filter(ff).length}</span>
          </button>
        ))}
      </div>
      <div className="card table-card">
        <table className="table">
          <thead>
            <tr>
              <th>Order</th>
              <th>Customer</th>
              <th>Item</th>
              <th>Delivery</th>
              <th>Stage</th>
              <th>Tailor</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {list.map((o) => (
              <tr key={o.id} onClick={() => openOrder(o.id)}>
                <td>
                  <b>{o.id}</b>
                </td>
                <td>
                  {o.customerName}
                  {o.memberLabel && o.memberLabel !== 'Self' ? <span className="muted"> ({o.memberLabel})</span> : ''}
                </td>
                <td>
                  {o.garment ? `${o.quantity > 1 ? o.quantity + '× ' : ''}${o.garment}` : <span className="muted">asking…</span>}
                  {o.embroidery && <span className="chip">embroidery</span>}
                </td>
                <td>
                  {fmtDate(o.deliveryDate)} <DueChip date={o.deliveryDate} status={o.status} />
                </td>
                <td>
                  <StageChip status={o.status} /> <RiskChip risk={o.risk} />
                </td>
                <td>
                  {o.assignedTo ? (
                    <span className="row gap">
                      <Avatar worker={workers[o.assignedTo]} size={22} /> {workers[o.assignedTo]?.name}
                    </span>
                  ) : o.status === 'intake' ? (
                    '—'
                  ) : (
                    <span className="chip risk-watch">AI suggests {o.suggestion?.ranked?.[0]?.name || '…'}</span>
                  )}
                </td>
                <td className="muted">›</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
