import React, { useEffect, useState } from 'react';
import { api, fmtDate } from '../api.js';
import { Stars } from '../ui.jsx';

const TAGS = ['Perfect fitting', 'On time', 'Neat stitching', 'Good behaviour', 'Beautiful embroidery', 'Fair price'];

export default function Review({ token }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [tags, setTags] = useState([]);
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/review/${token}`).then(setD).catch((e) => setErr(e.message));
  }, [token]);

  const submit = async () => {
    setBusy(true);
    try {
      setDone(await api(`/review/${token}`, { method: 'POST', body: { rating, text, tags } }));
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };

  if (err) return <div className="public narrow"><p className="warn-box">{err}</p></div>;
  if (!d) return <div className="loading">Loading…</div>;
  const o = d.order;
  return (
    <div className="public narrow">
      <header className="pub-head">
        <div className="pub-logo">AN</div>
        <div>
          <h1>{d.shopName}</h1>
          <p>Rate your order · {o.id}</p>
        </div>
      </header>
      <div className="card review-form">
        {o.photoUrl && <img className="review-photo" src={o.photoUrl} alt="Your finished piece" />}
        <p>
          Assalam o alaikum {o.customerFirstName}! How was your <b>{o.quantity > 1 ? `${o.quantity}× ` : ''}{o.garment}</b> (delivered {fmtDate(o.deliveredAt)})?
        </p>
        {d.alreadyReviewed || done ? (
          <div className="thanks">
            <h2>Shukriya! 🙏</h2>
            <p>Your review is saved as a <b>verified order review</b>.</p>
            {(done || d.review) && <Stars n={(done || d.review).rating} size={22} />}
            {done?.issues?.length > 0 && <p className="muted">Sorry about the {done.issues.join(', ').toLowerCase()}. The shop has been notified and will contact you to fix it.</p>}
            <a className="btn" href="#/trust">See the shop's trust page</a>
          </div>
        ) : (
          <>
            <div className="star-pick">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} className={n <= rating ? 'on' : ''} onClick={() => setRating(n)} aria-label={`${n} stars`}>
                  ★
                </button>
              ))}
            </div>
            <div className="chips">
              {TAGS.map((t) => (
                <button key={t} className={`chip link ${tags.includes(t) ? 'primary' : ''}`} onClick={() => setTags((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))}>
                  {t}
                </button>
              ))}
            </div>
            <textarea rows={3} placeholder="Kuch likhna chahein? (Urdu, Roman Urdu ya English)" value={text} onChange={(e) => setText(e.target.value)} />
            <button className="btn full" disabled={!rating || busy} onClick={submit}>
              {busy ? 'Saving…' : 'Submit review'}
            </button>
            <p className="muted tiny">Only the customer of this order can use this link. Your phone number is never shown.</p>
          </>
        )}
      </div>
    </div>
  );
}
