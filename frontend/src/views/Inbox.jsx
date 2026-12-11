import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api, fmtTime, fmtDate, MEAS } from '../api.js';
import { Empty, StageChip, toast } from '../ui.jsx';

export default function Inbox({ state, act, openOrder, inboxPhone, setInboxPhone, setPhoneNumber }) {
  const convos = state.conversations;
  const phone = inboxPhone || convos.find((c) => c.pending)?.phone || convos[0]?.phone;
  const [thread, setThread] = useState({ messages: [], customer: null });
  const bottom = useRef(null);

  useEffect(() => {
    if (!phone) return;
    let live = true;
    const load = () => api(`/whatsapp/thread?phone=${encodeURIComponent(phone)}`).then((t) => live && setThread(t));
    load();
    const t = setInterval(load, 2500);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [phone, state.drafts.length, state.conversations[0]?.last?.id]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' });
  }, [thread.messages.length, state.drafts.length]);

  const drafts = state.drafts.filter((d) => d.phone === phone);
  const cust = thread.customer;
  const orders = useMemo(() => state.orders.filter((o) => o.phone === phone), [state.orders, phone]);
  const current = orders.find((o) => o.status === 'intake') || orders.find((o) => o.id === drafts[drafts.length - 1]?.orderId) || orders[0];

  return (
    <div className="page inbox">
      <div className="convos card">
        <div className="card-head">
          <h3>Chats</h3>
        </div>
        {convos.map((c) => (
          <button key={c.phone} className={`convo ${c.phone === phone ? 'active' : ''}`} onClick={() => (setInboxPhone(c.phone), setPhoneNumber(c.phone))}>
            <div className="convo-top">
              <b>{c.name}</b>
              {c.pending > 0 && <span className="badge">{c.pending}</span>}
            </div>
            <span className="muted tiny">{c.last.direction === 'out' ? 'You: ' : ''}{c.last.text.slice(0, 48)}</span>
          </button>
        ))}
        {!convos.length && <Empty>No chats yet. Send a message from the customer phone →</Empty>}
      </div>

      <div className="chat card">
        <div className="card-head">
          <h3>{cust?.name || phone || 'Chat'}</h3>
          <span className="muted tiny">{phone}</span>
        </div>
        <div className="chat-body">
          {thread.messages.map((m) => (
            <div key={m.id} className={`bubble ${m.direction === 'in' ? 'them' : 'me'}`}>
              {m.attachment && <Attachment a={m.attachment} />}
              <Linkify text={m.text} />
              <span className="meta">
                {fmtTime(m.at)} {m.direction === 'out' && (m.aiDrafted ? '· AI draft, approved by owner' : '')}
              </span>
            </div>
          ))}
          {drafts.map((d) => (
            <DraftCard key={d.id} d={d} act={act} />
          ))}
          <div ref={bottom} />
        </div>
      </div>

      <div className="jobcard card">
        <div className="card-head">
          <h3>Job card</h3>
          {current && (
            <button className="btn ghost sm" onClick={() => openOrder(current.id)}>
              Open
            </button>
          )}
        </div>
        {current ? <JobCardPreview o={current} cust={cust} /> : <Empty>No order yet for this customer.</Empty>}
        {cust && <ProfileMini cust={cust} />}
      </div>
    </div>
  );
}

function DraftCard({ d, act }) {
  const [text, setText] = useState(d.text);
  useEffect(() => {
    setText(d.text);
  }, [d.id]);
  const shown = text.replaceAll('{{origin}}', window.location.origin);
  return (
    <div className="draft">
      <div className="draft-head">
        <span>🤖 AI drafted a <b>{d.kind.replace('_', ' ')}</b> reply</span>
        <span className="muted tiny">
          understood by {d.understoodBy === 'bedrock' ? 'Claude (Bedrock)' : d.understoodBy === 'rules' ? 'rules engine' : 'system'}
        </span>
      </div>
      <textarea value={shown} onChange={(e) => setText(e.target.value)} rows={Math.min(9, 2 + Math.ceil(shown.length / 60))} />
      {d.attachment && <p className="muted tiny">📎 Finished-piece photo will be attached</p>}
      <div className="draft-actions">
        <span className="muted tiny">Nothing is sent until you approve.</span>
        <button className="btn ghost sm" onClick={() => act(() => api(`/drafts/${d.id}/discard`, { method: 'POST' }), 'Draft discarded')}>
          Discard
        </button>
        <button className="btn sm" onClick={() => act(() => api(`/drafts/${d.id}/approve`, { method: 'POST', body: { text, origin: window.location.origin } }), 'Sent on WhatsApp')}>
          Approve & send
        </button>
      </div>
    </div>
  );
}

export function Attachment({ a }) {
  const src = a.photoKey ? `/api/photos/${encodeURIComponent(a.photoKey)}` : a.photoUrl;
  return src ? <img className="attach" src={src} alt="Finished piece" /> : null;
}

export function Linkify({ text }) {
  const parts = String(text).split(/(https?:\/\/\S+)/g);
  return (
    <p>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noreferrer">
            {p}
          </a>
        ) : (
          <React.Fragment key={i}>{p}</React.Fragment>
        )
      )}
    </p>
  );
}

const FIELD_ROWS = [
  ['garment', 'Garment', (o) => (o.garment ? `${o.quantity > 1 ? o.quantity + '× ' : ''}${o.garment}` : null)],
  ['member', 'For', (o) => (o.memberLabel && o.memberLabel !== 'Self' ? o.memberLabel : 'Customer')],
  ['fabric', 'Fabric', (o) => o.fabric],
  ['design', 'Design', (o) => [...(o.design || []), o.embroidery ? 'Embroidery' : null].filter(Boolean).join(', ') || '—'],
  ['date', 'Delivery', (o) => (o.deliveryDate ? `${fmtDate(o.deliveryDate)}${o.occasion ? ` (${o.occasion})` : ''}` : null)],
];

export function JobCardPreview({ o }) {
  const srcLabel = { profile: 'Saved Naap Profile', 'profile+updated': 'Profile + changes', new: 'New measurements', at_shop: 'At the shop' }[o.measurementSource] || 'Not yet';
  return (
    <div className="jc">
      <div className="jc-top">
        <b>{o.id}</b> <StageChip status={o.status} />
        {o.urgent && <span className="chip risk-medium">Urgent</span>}
      </div>
      <table className="kv">
        <tbody>
          {FIELD_ROWS.map(([k, label, f]) => {
            const v = f(o);
            return (
              <tr key={k}>
                <th>{label}</th>
                <td className={v ? '' : 'missing'}>{v || 'Missing: AI is asking'}</td>
              </tr>
            );
          })}
          <tr>
            <th>Measurements</th>
            <td className={o.measurementSource ? '' : 'missing'}>{srcLabel}</td>
          </tr>
        </tbody>
      </table>
      {Object.keys(o.measurements || {}).length > 0 && (
        <div className="meas-grid">
          {Object.entries(MEAS)
            .filter(([k]) => o.measurements[k] != null)
            .map(([k, l]) => {
              const ch = (o.measurementChanges || []).find((c) => c.field === k);
              return (
                <div key={k} className={ch ? 'changed' : ''} title={ch ? `Changed from ${ch.from}` : ''}>
                  <span>{l}</span>
                  <b>{o.measurements[k]}"</b>
                </div>
              );
            })}
        </div>
      )}
      {(o.fitNotes || []).length > 0 && (
        <div className="fitnote">
          ⚠ Fit note from past alterations: {o.fitNotes[o.fitNotes.length - 1].note}
        </div>
      )}
      {o.feasibility && o.status === 'intake' && (
        <p className="muted tiny">Capacity check: best tailor {o.feasibility.worker} can finish by {o.feasibility.etaLabel}.</p>
      )}
      {o.suggestion && !o.assignedTo && o.status !== 'intake' && <p className="ai-sug">🤖 {o.suggestion.summary}</p>}
    </div>
  );
}

function ProfileMini({ cust }) {
  if (!cust.members?.length) return null;
  return (
    <div className="profile-mini">
      <h4>Naap Profile</h4>
      {cust.members.map((m) => (
        <div key={m.id} className="pm-row">
          <b>{m.label}</b>
          <span className="muted tiny">{Object.keys(m.measurements || {}).length ? `${Object.keys(m.measurements).length} measurements saved` : 'No measurements yet'}</span>
        </div>
      ))}
    </div>
  );
}
