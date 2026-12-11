import React, { useEffect, useRef, useState } from 'react';
import { api, fmtTime } from '../api.js';
import { Attachment, Linkify } from './Inbox.jsx';
import { toast } from '../ui.jsx';

// Simulated customer WhatsApp. Messages go to the same intake agent a real
// WhatsApp Business webhook would call.
const SUGGESTIONS = {
  '+923001110001': [
    'Assalam o alaikum bhai, 2 shalwar kameez silwane hain wash n wear, ban collar, agle jumma tak',
    'haan purane naap theek hain, bas kameez 1 inch lambi kar dein',
    'haan',
  ],
  '+923001110002': ['abbu ke liye bhi ek kurta, cotton, 20 tarikh tak', 'ji purane naap use karein', 'mera suit kab tak ready hoga?'],
  '+923001110007': ['bhai pichla suit jo diya uske bazu tang hain, alteration karni hai'],
  new: [
    'Salam, mujhe ek sherwani banwani hai embroidery wali, shaadi hai 20 dec ko',
    'mera naam Omar hai. chest 40 lambai 42 kamar 35 teera 18 bazu 25 gala 15.5 shalwar 40',
    'kapra aap ka, jamawar',
    'ji theek hai',
  ],
};

export default function Phone({ state, phone, setPhone, refresh, onClose }) {
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [newNum] = useState(() => `+92333${Math.floor(1000000 + Math.random() * 8999999)}`);
  const bottom = useRef(null);

  const isKnown = state.customers.some((c) => c.phone === phone);
  const load = () => api(`/whatsapp/thread?phone=${encodeURIComponent(phone)}`).then((t) => setMsgs(t.messages));
  useEffect(() => {
    load();
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [phone]);
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' });
  }, [msgs.length, busy]);

  const pending = state.drafts.filter((d) => d.phone === phone).length;
  const cust = state.customers.find((c) => c.phone === phone);
  const sugg = SUGGESTIONS[phone] || (!cust || !cust.members.length ? SUGGESTIONS.new : ['Assalam o alaikum, ek shalwar kameez chahiye agle hafte tak', 'haan', 'mera order kab tak ready hoga?']);

  const send = async (t) => {
    const body = (t ?? text).trim();
    if (!body) return;
    setText('');
    setBusy(true);
    setMsgs((m) => [...m, { id: 'tmp', direction: 'in', text: body, at: new Date().toISOString() }]);
    try {
      await api('/whatsapp/inbound', { method: 'POST', body: { phone, text: body } });
      await Promise.all([load(), refresh()]);
    } catch (e) {
      toast(e.message, 'error');
    }
    setBusy(false);
  };

  const people = [...state.customers].filter((c) => c.name).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <aside className="phone-wrap">
      <div className="phone">
        <div className="phone-top">
          <select value={isKnown || phone === newNum ? phone : 'other'} onChange={(e) => setPhone(e.target.value === 'new' ? newNum : e.target.value)}>
            <option value={newNum}>New customer ({newNum})</option>
            {people.map((c) => (
              <option key={c.id} value={c.phone}>
                {c.name} {c.members.length > 1 ? '(family)' : ''}
              </option>
            ))}
            {!isKnown && phone !== newNum && <option value="other">{phone}</option>}
          </select>
          <button className="x" onClick={onClose} title="Hide phone">
            ✕
          </button>
        </div>
        <div className="wa-head">
          <div className="wa-av">AN</div>
          <div>
            <b>Al-Noor Tailors</b>
            <span>{busy ? 'AI is reading…' : pending ? 'Owner is reviewing a reply…' : 'online'}</span>
          </div>
        </div>
        <div className="wa-body">
          <div className="wa-note">Simulated WhatsApp · customer's view</div>
          {msgs.map((m) => (
            <div key={m.id} className={`wa-msg ${m.direction === 'in' ? 'out' : 'in'}`}>
              {m.attachment && <Attachment a={m.attachment} />}
              <Linkify text={m.text} />
              <span className="t">{fmtTime(m.at).split(',').pop()}</span>
            </div>
          ))}
          {busy && <div className="wa-typing">● ● ●</div>}
          <div ref={bottom} />
        </div>
        <div className="wa-sugg">
          {sugg.map((s) => (
            <button key={s} onClick={() => send(s)} disabled={busy} title={s}>
              {s.length > 38 ? s.slice(0, 36) + '…' : s}
            </button>
          ))}
        </div>
        <form
          className="wa-input"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type in Roman Urdu, Urdu or English…" disabled={busy} />
          <button disabled={busy || !text.trim()}>➤</button>
        </form>
      </div>
    </aside>
  );
}
