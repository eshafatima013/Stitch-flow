import React, { useEffect, useState } from 'react';
import { dueLabel, daysLeft, STAGE_LABEL } from './api.js';

let pushToast = () => {};
export const toast = (text, kind = 'ok') => pushToast({ text, kind, id: Math.random() });

export function Toasts() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    pushToast = (t) => {
      setItems((x) => [...x, t]);
      setTimeout(() => setItems((x) => x.filter((y) => y.id !== t.id)), 3800);
    };
  }, []);
  return (
    <div className="toasts">
      {items.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

export const Avatar = ({ worker, size = 28 }) =>
  worker ? (
    <span className="avatar" style={{ background: worker.color, width: size, height: size, fontSize: size * 0.42 }} title={worker.name}>
      {worker.name
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(-2)}
    </span>
  ) : (
    <span className="avatar empty" style={{ width: size, height: size }} title="Not assigned">
      ?
    </span>
  );

export function RiskChip({ risk }) {
  if (!risk || risk.level === 'ok') return null;
  const label = { high: 'At risk', medium: 'Tight', watch: 'Unassigned' }[risk.level];
  return <span className={`chip risk-${risk.level}`} title={risk.reason}>{label}</span>;
}

export function DueChip({ date, status }) {
  if (!date) return <span className="chip">No date</span>;
  const d = daysLeft(date);
  const cls = status === 'delivered' ? '' : d < 0 ? 'risk-high' : d <= 1 ? 'risk-medium' : '';
  return <span className={`chip ${cls}`}>{status === 'delivered' ? 'Delivered' : dueLabel(date)}</span>;
}

export const StageChip = ({ status }) => <span className={`chip stage stage-${status}`}>{STAGE_LABEL[status] || status}</span>;

export const Stars = ({ n, size = 14 }) => (
  <span className="stars" style={{ fontSize: size }} aria-label={`${n} out of 5`}>
    {'★★★★★'.slice(0, Math.round(n || 0))}
    <span className="off">{'★★★★★'.slice(Math.round(n || 0))}</span>
  </span>
);

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}

export function Section({ title, right, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(title || right) && (
        <div className="card-head">
          <h3>{title}</h3>
          <div>{right}</div>
        </div>
      )}
      {children}
    </section>
  );
}
