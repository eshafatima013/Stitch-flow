import React from 'react';
import { api, fmtDate } from '../api.js';
import { Section, Stars, Empty, Avatar } from '../ui.jsx';

export default function Insights({ state, act, openOrder }) {
  const workers = Object.fromEntries(state.workers.map((w) => [w.id, w]));
  const ri = state.reviewInsights;
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Insights</h1>
          <p className="muted">ComplaintRadar reads every alteration request and verified review, finds patterns, and suggests a fix. You approve the fix; the QC checklist and customer fit notes update themselves.</p>
        </div>
      </div>

      <Section title="ComplaintRadar · patterns" right={<span className="muted tiny">{state.complaints.length} complaints & alterations in 60 days</span>}>
        {!state.patterns.length && <Empty>No repeated problems found. 👌</Empty>}
        <div className="patterns">
          {state.patterns.map((p) => (
            <div key={p.id} className={`pattern sev-${p.severity} ${p.acted ? 'acted' : ''}`}>
              <div className="row between">
                <b>{p.category}</b>
                <span className="chip">{p.count}× · {p.garmentGroup}</span>
              </div>
              <p>{p.insight}</p>
              <div className="bars">
                {p.workerBreakdown.map((wb) => (
                  <span key={wb.workerId} className="bar-item">
                    <Avatar worker={workers[wb.workerId]} size={20} /> {wb.name} <b>{wb.count}</b>
                  </span>
                ))}
              </div>
              <p className="fix">💡 {p.recommendation}</p>
              {p.sample?.length > 0 && <p className="muted tiny">Customers said: {p.sample.map((s) => `"${s}"`).join(' · ')}</p>}
              <div className="row gap">
                {p.acted ? (
                  <span className="chip ok">✓ Fix approved{p.qcItem ? ', added to QC checklist' : ''}</span>
                ) : (
                  <button className="btn sm" onClick={() => act(() => api('/insights/approve-fix', { method: 'POST', body: { patternId: p.id } }), 'Fix approved. QC checklist updated.')}>
                    Approve fix
                  </button>
                )}
                <span className="muted tiny">Orders: {p.orderIds.join(', ')}</span>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <div className="grid-2">
        <Section title="AsliReview · per tailor" right={ri.average && <span><Stars n={ri.average} /> {ri.average} avg</span>}>
          <table className="table compact">
            <thead>
              <tr>
                <th>Tailor</th>
                <th>Rating</th>
                <th>Best at</th>
                <th>Praise / issues</th>
              </tr>
            </thead>
            <tbody>
              {ri.perWorker.map((w) => (
                <tr key={w.workerId}>
                  <td className="row gap">
                    <Avatar worker={workers[w.workerId]} size={22} /> {w.name}
                  </td>
                  <td>{w.rating ? <><Stars n={w.rating} size={12} /> {w.rating} <span className="muted tiny">({w.count})</span></> : '—'}</td>
                  <td>{w.bestSkill ? `${w.bestSkill.skill} (${w.bestSkill.rating}★)` : '—'}</td>
                  <td className="tiny">
                    {w.topPraise.join(', ')}
                    {w.topIssues.length ? <span className="bad-text"> · {w.topIssues.join(', ')}</span> : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
        <Section title="Quality checklist (learned)">
          <ol className="qc-list">
            {state.settings.qcChecklist.map((q, i) => (
              <li key={q} className={i >= 3 ? 'learned' : ''}>
                {q} {i >= 3 && <span className="chip tiny-chip">added from ComplaintRadar</span>}
              </li>
            ))}
          </ol>
          <p className="muted tiny">Every order must pass this list and have a photo before it can be marked Ready.</p>
        </Section>
      </div>

      <Section title="Latest verified reviews" right={<a href="#/trust" target="_blank" rel="noreferrer">Public trust page ↗</a>}>
        <div className="reviews">
          {state.reviews.slice(0, 8).map((r) => (
            <div key={r.id} className="review" onClick={() => openOrder(r.orderId)}>
              {r.photoUrl && <img src={r.photoUrl} alt="" />}
              <div>
                <Stars n={r.rating} /> <span className="chip verified">✓ Verified order {r.orderId}</span>
                <p>"{r.text}"</p>
                <p className="muted tiny">
                  {r.customerFirstName} · {r.garment} by {workers[r.workerId]?.name} · {fmtDate(r.createdAt)}
                  {r.issues?.length ? <span className="bad-text"> · issues: {r.issues.join(', ')}</span> : ''}
                </p>
              </div>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}
