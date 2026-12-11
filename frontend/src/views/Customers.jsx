import React, { useState } from 'react';
import { MEAS, fmtDate } from '../api.js';
import { Empty } from '../ui.jsx';

export default function Customers({ state, openOrder }) {
  const [q, setQ] = useState('');
  const list = state.customers
    .filter((c) => !q || `${c.name} ${c.phone}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Naap profiles</h1>
          <p className="muted">Measurements saved once, linked to the customer's WhatsApp number, with family members and fit notes learned from alterations. No more lost registers.</p>
        </div>
        <input className="search" placeholder="Search name or number" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {!list.length && <Empty>No customers found.</Empty>}
      <div className="cust-grid">
        {list.map((c) => {
          const orders = state.orders.filter((o) => o.customerId === c.id);
          return (
            <div key={c.id} className="card cust">
              <div className="row between">
                <div>
                  <h3>{c.name || 'New customer'}</h3>
                  <p className="muted tiny">{c.phone} · {orders.length} orders</p>
                </div>
              </div>
              {c.members.map((m) => (
                <div key={m.id} className="member">
                  <div className="row between">
                    <b>{m.label === 'Self' ? 'Self' : m.label}{m.name && m.label !== 'Self' ? ` · ${m.name}` : ''}</b>
                    <span className="muted tiny">{m.measuredAt ? `updated ${fmtDate(m.measuredAt)}` : 'not measured'}</span>
                  </div>
                  <div className="meas-grid small">
                    {Object.entries(MEAS)
                      .filter(([k]) => m.measurements?.[k] != null)
                      .map(([k, l]) => (
                        <div key={k}>
                          <span>{l}</span>
                          <b>{m.measurements[k]}"</b>
                        </div>
                      ))}
                  </div>
                  {(m.fitNotes || []).map((n, i) => (
                    <div key={i} className="fitnote small">
                      ⚠ {n.note} <span className="muted tiny">(from {n.orderId})</span>
                    </div>
                  ))}
                </div>
              ))}
              <div className="row gap wrap">
                {orders.slice(0, 6).map((o) => (
                  <button key={o.id} className="chip link" onClick={() => openOrder(o.id)}>
                    {o.id}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
