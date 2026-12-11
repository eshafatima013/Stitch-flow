import React from 'react';
import { fmtDate } from '../api.js';
import { Avatar, DueChip, RiskChip } from '../ui.jsx';

const COLS = ['confirmed', 'cutting', 'stitching', 'finishing', 'qc', 'ready'];
const LABEL = { confirmed: 'Confirmed', cutting: 'Cutting', stitching: 'Stitching', finishing: 'Finishing', qc: 'Quality check', ready: 'Ready for pickup' };

export default function Production({ state, openOrder }) {
  const workers = Object.fromEntries(state.workers.map((w) => [w.id, w]));
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Production board</h1>
          <p className="muted">Every job card from confirmation to pickup. Red = will miss the deadline at the current workload.</p>
        </div>
      </div>
      <div className="kanban">
        {COLS.map((c) => {
          const list = state.orders.filter((o) => o.status === c).sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate));
          return (
            <div key={c} className="col">
              <div className="col-head">
                {LABEL[c]} <span className="muted">{list.length}</span>
              </div>
              {list.map((o) => (
                <button key={o.id} className={`kcard lvl-${o.risk?.level || 'ok'}`} onClick={() => openOrder(o.id)}>
                  <div className="row between">
                    <b>{o.id}</b>
                    <Avatar worker={workers[o.assignedTo]} size={24} />
                  </div>
                  <div>
                    {o.quantity > 1 ? `${o.quantity}× ` : ''}
                    {o.garment}
                    {o.embroidery ? ' · embroidery' : ''}
                  </div>
                  <div className="muted tiny">
                    {o.customerName}
                    {o.memberLabel && o.memberLabel !== 'Self' ? ` (${o.memberLabel})` : ''} · {fmtDate(o.deliveryDate)}
                  </div>
                  <div className="row gap wrap">
                    <DueChip date={o.deliveryDate} status={o.status} />
                    <RiskChip risk={o.risk} />
                    {o.garment === 'Alteration' && <span className="chip">free fix</span>}
                    {o.photoUrl && <span className="chip">📷</span>}
                  </div>
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
