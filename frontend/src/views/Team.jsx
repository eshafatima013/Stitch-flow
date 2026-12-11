import React from 'react';
import { SKILLS, fmtDate } from '../api.js';
import { Avatar, Stars } from '../ui.jsx';

export default function Team({ state, openOrder }) {
  const orders = Object.fromEntries(state.orders.map((o) => [o.id, o]));
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Team</h1>
          <p className="muted">Live workload from job cards, skills, and quality from verified reviews and alterations. StitchFlow uses this to suggest who should stitch what.</p>
        </div>
      </div>
      <div className="team-grid">
        {state.workers.map((w) => {
          const load = w.load;
          const pct = Math.min(100, Math.round((load.backlogDays / 3) * 100));
          const comp = state.complaints.filter((c) => c.workerId === w.id).length;
          const rv = w.reviews;
          return (
            <div key={w.id} className="card worker">
              <div className="row gap">
                <Avatar worker={w} size={44} />
                <div>
                  <h3>{w.name}</h3>
                  <p className="muted tiny">{w.title}</p>
                </div>
                <div className="grow" />
                {rv?.rating && (
                  <div className="right">
                    <Stars n={rv.rating} /> <b>{rv.rating}</b>
                    <p className="muted tiny">{rv.count} verified reviews</p>
                  </div>
                )}
              </div>
              <div className="loadbar" title={`${load.backlogHours} hours queued`}>
                <div className={pct > 85 ? 'bad' : pct > 55 ? 'warn' : ''} style={{ width: `${Math.max(4, pct)}%` }} />
              </div>
              <p className="tiny">
                <b>{load.backlogDays} days</b> of work queued ({load.backlogHours} h, {load.pieces} pieces){' '}
                {load.backlogDays < 0.6 ? <span className="chip ok">Free capacity</span> : load.backlogDays > 2.5 ? <span className="chip risk-high">Overbooked</span> : null}
              </p>
              <div className="chips">
                {w.skills.map((s) => (
                  <span key={s} className={`chip ${s === w.primarySkill ? 'primary' : ''}`}>
                    {SKILLS[s]}
                  </span>
                ))}
              </div>
              {rv?.bestSkill && (
                <p className="tiny">
                  🏅 Best at <b>{rv.bestSkill.skill.toLowerCase()}</b>: {rv.bestSkill.rating}★ ({rv.bestSkill.count} reviews)
                </p>
              )}
              {rv?.topPraise?.length > 0 && <p className="tiny muted">Customers say: {rv.topPraise.join(', ')}</p>}
              <p className="tiny">
                Alterations / complaints (60 days): <b className={comp >= 3 ? 'bad-text' : ''}>{comp}</b>
                {rv?.topIssues?.length ? <span className="muted"> · mostly {rv.topIssues.join(', ').toLowerCase()}</span> : ''}
              </p>
              <h5>Queue</h5>
              <ul className="queue">
                {load.queue.map((id) => {
                  const o = orders[id];
                  return (
                    <li key={id} onClick={() => openOrder(id)} className={`lvl-${o.risk?.level || 'ok'}`}>
                      <b>{id}</b> {o.quantity > 1 ? `${o.quantity}× ` : ''}
                      {o.garment}
                      {o.embroidery ? ' + embroidery' : ''} <span className="muted tiny">· {fmtDate(o.deliveryDate)}</span>
                    </li>
                  );
                })}
                {!load.queue.length && <li className="muted">Nothing assigned</li>}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
