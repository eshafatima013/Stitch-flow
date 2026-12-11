import React, { useEffect, useRef, useState } from 'react';
import { api, fmtDate, fmtTime, resizeImage, STAGE_LABEL } from '../api.js';
import { Avatar, DueChip, RiskChip, StageChip, Stars } from '../ui.jsx';
import { JobCardPreview } from './Inbox.jsx';

const FLOW = ['confirmed', 'cutting', 'stitching', 'finishing', 'qc', 'ready', 'delivered'];

export default function OrderModal({ id, state, act, onClose }) {
  const o = state.orders.find((x) => x.id === id);
  const [sug, setSug] = useState(null);
  const fileRef = useRef(null);
  const workers = Object.fromEntries(state.workers.map((w) => [w.id, w]));

  useEffect(() => {
    if (!o || o.status === 'intake' || o.status === 'delivered') return;
    api(`/orders/${id}/suggest`).then(setSug).catch(() => {});
  }, [id, o?.assignedTo, o?.status]);

  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  if (!o) return null;
  const idx = FLOW.indexOf(o.status);
  const next = idx >= 0 && idx < FLOW.length - 1 ? FLOW[idx + 1] : null;
  const qc = state.settings.qcChecklist;
  const checked = o.qcChecked || [];
  const review = state.reviews.find((r) => r.orderId === o.id);
  const complaints = state.complaints.filter((c) => c.orderId === o.id);

  const advance = () => act(() => api(`/orders/${o.id}/stage`, { method: 'POST', body: { stage: next, qcChecked: checked } }), `${o.id} → ${STAGE_LABEL[next]}`);
  const toggleQc = (item) => act(() => api(`/orders/${o.id}/qc`, { method: 'POST', body: { checked: checked.includes(item) ? checked.filter((x) => x !== item) : [...checked, item] } }));
  const upload = async (file) => {
    if (!file) return;
    const dataUrl = await resizeImage(file);
    act(() => api(`/orders/${o.id}/photo`, { method: 'POST', body: { dataUrl } }), 'Photo proof saved');
  };

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h2>
              {o.id} · {o.quantity > 1 ? `${o.quantity}× ` : ''}
              {o.garment || 'New order'}
            </h2>
            <p className="muted">
              {o.customerName}
              {o.memberLabel && o.memberLabel !== 'Self' ? ` (for ${o.memberLabel})` : ''} · via WhatsApp · created {fmtTime(o.createdAt)}
            </p>
          </div>
          <div className="row gap">
            <StageChip status={o.status} />
            <DueChip date={o.deliveryDate} status={o.status} />
            <RiskChip risk={o.risk} />
            <button className="btn ghost sm" onClick={onClose}>
              ✕
            </button>
          </div>
        </div>

        <div className="modal-grid">
          <div>
            <JobCardPreview o={o} />
            {o.parentOrderId && <p className="muted tiny">Free alteration for {o.parentOrderId} (from ComplaintRadar).</p>}
            {o.risk && o.risk.level !== 'ok' && <p className="warn-box">⏰ {o.risk.reason}</p>}

            {o.status !== 'intake' && (
              <div className="block">
                <h4>Production</h4>
                <div className="stepper">
                  {FLOW.map((s, i) => (
                    <span key={s} className={i <= idx ? 'done' : ''}>
                      {STAGE_LABEL[s]}
                    </span>
                  ))}
                </div>
                {(o.status === 'qc' || o.status === 'finishing') && (
                  <div className="qc">
                    <h5>Quality checklist {qc.length > 3 && <span className="chip tiny-chip">includes AI-learned steps</span>}</h5>
                    {qc.map((item, i) => (
                      <label key={item} className={i >= 3 ? 'learned' : ''}>
                        <input type="checkbox" checked={checked.includes(item)} onChange={() => toggleQc(item)} /> {item}
                      </label>
                    ))}
                  </div>
                )}
                {['finishing', 'qc', 'ready', 'delivered'].includes(o.status) && (
                  <div className="photo-proof">
                    <h5>Photo proof</h5>
                    {o.photoUrl ? <img src={o.photoUrl} alt="Finished piece" /> : <p className="muted tiny">Take a photo of the finished piece before handover. It's sent to the customer and shown with their verified review.</p>}
                    <div className="row gap">
                      <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => upload(e.target.files[0])} />
                      <button className="btn ghost sm" onClick={() => fileRef.current.click()}>
                        {o.photoUrl ? 'Replace photo' : 'Upload / take photo'}
                      </button>
                      {!o.photoUrl && (
                        <button className="btn ghost sm" onClick={() => act(() => api(`/orders/${o.id}/photo`, { method: 'POST', body: { demo: true } }), 'Demo photo added')}>
                          Use demo photo
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {next && (
                  <button className="btn" onClick={advance} disabled={!o.assignedTo && next !== 'confirmed'}>
                    Move to {STAGE_LABEL[next]} →
                  </button>
                )}
                {next === 'delivered' && <p className="muted tiny">Marking delivered drafts a verified-review link for the customer (you approve it first).</p>}
              </div>
            )}

            {(review || complaints.length > 0) && (
              <div className="block">
                <h4>After delivery</h4>
                {review && (
                  <div className="review-mini">
                    <Stars n={review.rating} /> <span className="chip verified">✓ Verified order</span>
                    <p>"{review.text}"</p>
                  </div>
                )}
                {complaints.map((c) => (
                  <p key={c.id} className="warn-box">
                    🧵 {c.category}: "{c.text}" <span className="muted tiny">({c.source}, {fmtDate(c.createdAt)})</span>
                  </p>
                ))}
              </div>
            )}
          </div>

          <div>
            {o.status !== 'intake' && o.status !== 'delivered' && (
              <div className="block assign">
                <h4>Tailor assignment</h4>
                <div className="row gap">
                  <Avatar worker={workers[o.assignedTo]} size={34} />
                  <div>
                    <b>{workers[o.assignedTo]?.name || 'Not assigned yet'}</b>
                    {o.assignedTo && <p className="muted tiny">{o.followedAi ? 'Owner approved the AI suggestion' : 'Assigned by owner'}</p>}
                  </div>
                </div>
                {sug && (
                  <>
                    <p className="ai-sug">🤖 {sug.summary}</p>
                    <div className="ranked">
                      {sug.ranked.map((r, i) => (
                        <div key={r.workerId} className={`rank ${!r.canDo ? 'cant' : ''} ${i === 0 ? 'top' : ''}`}>
                          <div className="rank-head">
                            <Avatar worker={workers[r.workerId]} />
                            <b>{r.name}</b>
                            <span className="score">{r.canDo ? `score ${r.score}` : 'lacks skill'}</span>
                            {o.assignedTo !== r.workerId && r.canDo && (
                              <button className={`btn sm ${i === 0 ? '' : 'ghost'}`} onClick={() => act(() => api(`/orders/${o.id}/assign`, { method: 'POST', body: { workerId: r.workerId } }), `${o.id} assigned to ${r.name}`)}>
                                {i === 0 ? 'Approve' : 'Assign'}
                              </button>
                            )}
                            {o.assignedTo === r.workerId && <span className="chip">current</span>}
                          </div>
                          <ul>
                            {r.reasons.map((x, j) => (
                              <li key={j}>{x}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
            {o.stageHistory?.length > 0 && (
              <div className="block">
                <h4>History</h4>
                <ul className="activity">
                  {o.stageHistory.map((h, i) => (
                    <li key={i}>
                      <span className="muted tiny">{fmtTime(h.at)}</span> {STAGE_LABEL[h.stage]}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
