import React, { useEffect, useState } from 'react';
import { api, fmtTime } from '../api.js';
import { Section, Empty } from '../ui.jsx';

const TYPE_ICON = { assign: '👤', deadline: '⏰', quality: '🧵', customer: '💬', growth: '📈' };

export default function Today({ state, act, openOrder, go }) {
  const [brief, setBrief] = useState(null);
  const [loading, setLoading] = useState(false);
  const loadBrief = async (refresh) => {
    setLoading(true);
    try {
      setBrief(await api(`/insights/briefing${refresh ? '?refresh=1' : ''}`));
    } catch {}
    setLoading(false);
  };
  const alertKey = state.alerts.map((a) => a.id).join(',') + state.patterns.filter((p) => p.acted).length;
  useEffect(() => {
    loadBrief();
  }, [alertKey]);

  const active = state.orders.filter((o) => ['confirmed', 'cutting', 'stitching', 'finishing', 'qc'].includes(o.status));
  const dueSoon = active.filter((o) => new Date(o.deliveryDate) - Date.now() < 2 * 86400000).length;
  const intake = state.orders.filter((o) => o.status === 'intake').length;
  const ready = state.orders.filter((o) => o.status === 'ready').length;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Assalam o alaikum 👋</h1>
          <p className="muted">Here's what needs your attention in the workshop today.</p>
        </div>
      </div>

      <div className="kpis">
        <Kpi label="In production" value={active.length} sub={`${dueSoon} due in 48h`} onClick={() => go('production')} />
        <Kpi label="New on WhatsApp" value={intake} sub="being taken by AI" onClick={() => go('inbox')} />
        <Kpi label="Waiting for you" value={state.drafts.length} sub="replies to approve" tone={state.drafts.length ? 'warn' : ''} onClick={() => go('inbox')} />
        <Kpi label="Deadline risks" value={state.alerts.filter((a) => a.kind === 'deadline').length} sub="orders" tone={state.alerts.some((a) => a.level === 'high') ? 'bad' : ''} />
        <Kpi label="Verified rating" value={state.trust.average ? `${state.trust.average}★` : '—'} sub={`${state.trust.verifiedReviews} reviews · ${ready} ready`} onClick={() => go('insights')} />
      </div>

      <div className="grid-2">
        <Section
          className="briefing"
          title={
            <>
              AI briefing <span className={`src ${brief?.source}`}>{brief?.source === 'bedrock' ? 'Claude · Bedrock' : 'rules'}</span>
            </>
          }
          right={
            <button className="btn ghost sm" onClick={() => loadBrief(true)} disabled={loading}>
              {loading ? 'Thinking…' : 'Refresh'}
            </button>
          }
        >
          {!brief ? (
            <p className="muted">Reading today's workload, deadlines and complaints…</p>
          ) : (
            <>
              <p className="headline">{brief.headline}</p>
              <ol className="actions">
                {brief.actions.map((a, i) => (
                  <li key={i}>
                    <span className="ai-ic">{TYPE_ICON[a.type] || '•'}</span>
                    <div>
                      <b>{a.title}</b>
                      <p>{a.why}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </>
          )}
        </Section>

        <Section title="Production alerts" right={<span className="muted tiny">You approve every change</span>}>
          {!state.alerts.length && <Empty>All deadlines are on track. 🎉</Empty>}
          <div className="alerts">
            {state.alerts.map((a) => (
              <div key={a.id} className={`alert lvl-${a.level}`}>
                <div className="alert-body">
                  <b>{a.title}</b>
                  <p>{a.detail}</p>
                  {a.fix?.text && <p className="fix">💡 {a.fix.text}</p>}
                </div>
                <div className="alert-actions">
                  {a.fix?.type === 'reassign' && (
                    <button className="btn sm" onClick={() => act(() => api('/alerts/apply', { method: 'POST', body: { orderId: a.fix.orderId, workerId: a.fix.workerId } }), 'Change approved and applied')}>
                      Approve fix
                    </button>
                  )}
                  {a.orderId && (
                    <button className="btn ghost sm" onClick={() => openOrder(a.orderId)}>
                      Open
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Section>
      </div>

      <div className="grid-2">
        <Section title="Waiting for your approval" right={<a href="#/inbox">Open inbox →</a>}>
          {!state.drafts.length && <Empty>No replies waiting. New WhatsApp messages will show up here.</Empty>}
          {state.drafts.slice(0, 4).map((d) => (
            <div key={d.id} className="mini-draft">
              <b>{d.customerName}</b> <span className="chip">{d.kind.replace('_', ' ')}</span>
              <p>{d.text.replace('{{origin}}', window.location.origin).slice(0, 160)}{d.text.length > 160 ? '…' : ''}</p>
            </div>
          ))}
        </Section>
        <Section title="Activity">
          <ul className="activity">
            {state.activity.slice(0, 9).map((a) => (
              <li key={a.id}>
                <span className="muted tiny">{fmtTime(a.at)}</span> {a.text}
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </div>
  );
}

function Kpi({ label, value, sub, tone = '', onClick }) {
  return (
    <button className={`kpi ${tone}`} onClick={onClick}>
      <span className="kpi-label">{label}</span>
      <span className="kpi-value">{value}</span>
      <span className="kpi-sub">{sub}</span>
    </button>
  );
}
