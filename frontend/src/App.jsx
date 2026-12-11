import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import Today from './views/Today.jsx';
import Inbox from './views/Inbox.jsx';
import Orders from './views/Orders.jsx';
import Production from './views/Production.jsx';
import Team from './views/Team.jsx';
import Insights from './views/Insights.jsx';
import Customers from './views/Customers.jsx';
import OrderModal from './views/OrderModal.jsx';
import Phone from './views/Phone.jsx';
import Trust from './views/Trust.jsx';
import Review from './views/Review.jsx';
import { Toasts, toast } from './ui.jsx';

function useHash() {
  const [hash, setHash] = useState(window.location.hash || '#/');
  useEffect(() => {
    const on = () => setHash(window.location.hash || '#/');
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

export default function App() {
  const hash = useHash();
  if (hash.startsWith('#/trust')) return <Trust />;
  const m = hash.match(/^#\/review\/([\w-]+)/);
  if (m) return <Review token={m[1]} />;
  return <OwnerApp hash={hash} />;
}

const NAV = [
  ['today', 'Today', '☀'],
  ['inbox', 'WhatsApp inbox', '✉'],
  ['orders', 'Job cards', '▤'],
  ['production', 'Production', '⚙'],
  ['team', 'Team', '☺'],
  ['insights', 'Insights', '◎'],
  ['customers', 'Naap profiles', '✂'],
];

function OwnerApp({ hash }) {
  const view = (hash.match(/^#\/(\w+)/) || [])[1] || 'today';
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [openOrder, setOpenOrder] = useState(null);
  const [phoneOpen, setPhoneOpen] = useState(window.innerWidth > 1180);
  const [phoneNumber, setPhoneNumber] = useState('+923001110001');
  const [inboxPhone, setInboxPhone] = useState(null);

  const refresh = useCallback(async () => {
    try {
      setState(await api('/state'));
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 2500);
    return () => clearInterval(t);
  }, [refresh]);

  const act = useCallback(
    async (fn, ok) => {
      try {
        const r = await fn();
        if (ok) toast(ok);
        await refresh();
        return r;
      } catch (e) {
        toast(e.message, 'error');
        return null;
      }
    },
    [refresh]
  );

  if (!state)
    return (
      <div className="loading">
        <div className="logo big">StitchFlow</div>
        <p>{error ? `Can't reach the server: ${error}` : 'Loading the workshop…'}</p>
      </div>
    );

  const ctx = { state, refresh, act, openOrder: setOpenOrder, go: (v) => (window.location.hash = `#/${v}`), inboxPhone, setInboxPhone, setPhoneNumber, setPhoneOpen };
  const pending = state.drafts.length;
  const highAlerts = state.alerts.filter((a) => a.level === 'high').length;

  return (
    <div className={`shell ${phoneOpen ? 'with-phone' : ''}`}>
      <header className="topbar">
        <div className="brand">
          <span className="logo">StitchFlow</span>
          <span className="shop">{state.settings.shopName} · {state.settings.city}</span>
        </div>
        <div className="top-right">
          <span className="pill demo" title="All names, numbers, orders and reviews in this demo are made up">Demo data · made-up</span>
          <span className={`pill ai ${state.ai.mode}`} title={state.ai.lastError || (state.ai.mode === 'bedrock' ? `Model: ${state.ai.model} (${state.ai.region})` : 'Rules engine for Roman Urdu / Urdu / English')}>
            AI: {state.ai.mode === 'bedrock' ? 'Claude on Amazon Bedrock' : 'offline rules'}
          </span>
          <span className="pill store" title="Where data is stored">{state.storage === 'dynamodb' ? 'DynamoDB' : 'Local storage'}</span>
          <a className="btn ghost sm" href="#/trust" target="_blank" rel="noreferrer">Public trust page ↗</a>
          <button className="btn ghost sm" onClick={() => setPhoneOpen((v) => !v)}>{phoneOpen ? 'Hide' : 'Show'} customer phone</button>
          <button
            className="btn ghost sm"
            onClick={() => window.confirm('Reset all demo data?') && act(() => api('/demo/reset', { method: 'POST' }), 'Demo data reset')}
          >
            Reset demo
          </button>
        </div>
      </header>
      <nav className="sidenav">
        {NAV.map(([id, label, icon]) => (
          <a key={id} href={`#/${id}`} className={view === id ? 'active' : ''}>
            <span className="ic">{icon}</span>
            {label}
            {id === 'inbox' && pending > 0 && <span className="badge">{pending}</span>}
            {id === 'today' && highAlerts > 0 && <span className="badge red">{highAlerts}</span>}
          </a>
        ))}
        <div className="nav-foot">
          <label className="switch" title="Demo only. Off = every AI reply waits for your approval.">
            <input type="checkbox" checked={!!state.settings.autoSend} onChange={(e) => act(() => api('/settings', { method: 'POST', body: { autoSend: e.target.checked } }))} />
            <span>Auto-send AI replies</span>
          </label>
          <p className="muted tiny">{state.settings.autoSend ? 'AI replies go out without review.' : 'Owner approves every message before it reaches a customer.'}</p>
        </div>
      </nav>
      <main className="main">
        {view === 'today' && <Today {...ctx} />}
        {view === 'inbox' && <Inbox {...ctx} />}
        {view === 'orders' && <Orders {...ctx} />}
        {view === 'production' && <Production {...ctx} />}
        {view === 'team' && <Team {...ctx} />}
        {view === 'insights' && <Insights {...ctx} />}
        {view === 'customers' && <Customers {...ctx} />}
      </main>
      {phoneOpen && <Phone state={state} phone={phoneNumber} setPhone={setPhoneNumber} refresh={refresh} onClose={() => setPhoneOpen(false)} />}
      {openOrder && <OrderModal id={openOrder} {...ctx} onClose={() => setOpenOrder(null)} />}
      <Toasts />
    </div>
  );
}
