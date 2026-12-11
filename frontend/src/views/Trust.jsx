import React, { useEffect, useState } from 'react';
import { api, fmtDate } from '../api.js';
import { Stars } from '../ui.jsx';

export default function Trust() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    api('/trust').then(setD).catch((e) => setErr(e.message));
  }, []);
  if (err) return <div className="loading">{err}</div>;
  if (!d) return <div className="loading">Loading…</div>;
  const s = d.stats;
  const max = Math.max(1, ...s.distribution.map((x) => x.count));
  return (
    <div className="public">
      <header className="pub-head">
        <div className="pub-logo">AN</div>
        <div>
          <h1>{d.shopName}</h1>
          <p>Tailoring · {d.city}</p>
        </div>
        <span className="pill demo">Demo data · made-up</span>
      </header>
      <section className="pub-stats">
        <div className="big-rating">
          <b>{s.average ?? '—'}</b>
          <Stars n={s.average} size={22} />
          <span>{s.verifiedReviews} verified reviews</span>
        </div>
        <div className="dist">
          {s.distribution.map((x) => (
            <div key={x.stars} className="dist-row">
              <span>{x.stars}★</span>
              <div className="dist-bar">
                <div style={{ width: `${(x.count / max) * 100}%` }} />
              </div>
              <span>{x.count}</span>
            </div>
          ))}
        </div>
        <div className="facts">
          <div>
            <b>{s.onTimePct ?? '—'}%</b>
            <span>delivered on time</span>
          </div>
          <div>
            <b>{s.ordersDelivered}</b>
            <span>orders delivered</span>
          </div>
        </div>
      </section>
      <section className="why">
        <h3>✓ Why you can trust these reviews</h3>
        <p>Every review here is linked to a real order. The shop can only send a review link after an order is delivered, each link works once, and the photo is the actual finished piece. Phone numbers and full names are never shown.</p>
      </section>
      {d.tailors.length > 0 && (
        <section>
          <h3>Our tailors</h3>
          <div className="pub-tailors">
            {d.tailors.map((t) => (
              <div key={t.name} className="pub-tailor">
                <b>{t.name}</b>
                <span>
                  <Stars n={t.rating} size={12} /> {t.rating} ({t.count})
                </span>
                {t.bestSkill && <span className="muted tiny">Best at {t.bestSkill.skill.toLowerCase()}</span>}
              </div>
            ))}
          </div>
        </section>
      )}
      <section>
        <h3>Verified reviews</h3>
        <div className="pub-reviews">
          {d.reviews.map((r) => (
            <article key={r.id} className="pub-review">
              {r.photoUrl && <img src={r.photoUrl} alt={`Finished ${r.garment}`} />}
              <div>
                <div className="row between">
                  <Stars n={r.rating} />
                  <span className="chip verified">✓ Verified order</span>
                </div>
                <p>"{r.text}"</p>
                <p className="muted tiny">
                  {r.customerFirstName} · {r.garment} · stitched by {r.tailor} · {fmtDate(r.createdAt)}
                </p>
                {r.praise?.length > 0 && (
                  <div className="chips">
                    {r.praise.map((p) => (
                      <span key={p} className="chip">
                        {p}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
      <footer className="pub-foot">Powered by StitchFlow · AsliReview verified reviews</footer>
    </div>
  );
}
