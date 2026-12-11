// Production intelligence: workload, ETAs, deadline risk and assignment suggestions.
import { GARMENTS, EMBROIDERY_HOURS, STAGE_REMAINING, SKILL_LABELS } from './catalog.js';

const DAY = 86400000;
export const ACTIVE = ['confirmed', 'cutting', 'stitching', 'finishing', 'qc'];

export function workHours(o) {
  const g = GARMENTS[o.garment] || GARMENTS['Shalwar Kameez'];
  const q = o.quantity || 1;
  return g.hours * q + (o.embroidery ? EMBROIDERY_HOURS * q : 0);
}
export const remainingHours = (o) => workHours(o) * (STAGE_REMAINING[o.status] ?? 1);

export function requiredSkills(o) {
  const g = GARMENTS[o.garment] || GARMENTS['Shalwar Kameez'];
  const s = [g.skill];
  if (o.embroidery) s.push('embroidery');
  return s;
}

const canDo = (w, skill) => w.skills.includes(skill) || (skill === 'kurta' && w.skills.includes('shalwar_kameez')) || skill === 'alteration';

// Deadline is end of the working day on the delivery date (PKT ~ 19:00 = 14:00 UTC).
export const deadlineMs = (o) => (o.dueAt ? new Date(o.dueAt).getTime() : new Date(o.deliveryDate).getTime() + 2 * 3600e3);

function workerQueue(workerId, orders) {
  return orders
    .filter((o) => o.assignedTo === workerId && ACTIVE.includes(o.status))
    .sort((a, b) => deadlineMs(a) - deadlineMs(b));
}

// Simulate each tailor working through the queue in deadline order.
export function computeSchedule(orders, workers, now = Date.now()) {
  const byOrder = {};
  const byWorker = {};
  for (const w of workers) {
    const q = workerQueue(w.id, orders);
    let hours = 0;
    for (const o of q) {
      hours += remainingHours(o);
      const eta = now + (hours / w.dailyHours) * DAY;
      byOrder[o.id] = { eta, slackDays: (deadlineMs(o) - eta) / DAY };
    }
    const backlogHours = hours;
    const in3Days = q.filter((o) => deadlineMs(o) - now < 3 * DAY).reduce((s, o) => s + remainingHours(o), 0);
    byWorker[w.id] = {
      backlogHours: Math.round(backlogHours * 10) / 10,
      backlogDays: Math.round((backlogHours / w.dailyHours) * 10) / 10,
      loadPct: Math.round((in3Days / (w.dailyHours * 3)) * 100),
      activeCount: q.length,
      pieces: q.reduce((s, o) => s + (o.quantity || 1), 0),
      queue: q.map((o) => o.id),
    };
  }
  return { byOrder, byWorker };
}

export function riskOf(o, sched, now = Date.now()) {
  if (!ACTIVE.includes(o.status)) return null;
  if (!o.assignedTo) {
    const days = (deadlineMs(o) - now) / DAY;
    return days < 2 ? { level: 'high', reason: 'Not assigned to any tailor yet and due soon' } : { level: 'watch', reason: 'Waiting for a tailor' };
  }
  const s = sched.byOrder[o.id];
  if (!s) return null;
  if (s.slackDays < 0) return { level: 'high', reason: `Will miss the deadline by about ${Math.ceil(-s.slackDays * 8)} working hour${Math.ceil(-s.slackDays * 8) > 1 ? "s" : ""}`, ...s };
  if (s.slackDays < 0.3) return { level: 'medium', reason: 'Very little buffer left before delivery', ...s };
  return { level: 'ok', ...s };
}

function workerStats(w, orders, complaints, reviews, skill) {
  const theirReviews = reviews.filter((r) => r.workerId === w.id);
  const skillReviews = theirReviews.filter((r) => (GARMENTS[r.garment]?.skill || '') === skill);
  const avg = (arr) => (arr.length ? arr.reduce((s, r) => s + r.rating, 0) / arr.length : null);
  const delivered = orders.filter((o) => o.assignedTo === w.id && ['delivered', 'ready'].includes(o.status) && o.garment !== 'Alteration').length;
  const comp = complaints.filter((c) => c.workerId === w.id).length;
  return {
    rating: avg(theirReviews),
    skillRating: avg(skillReviews),
    skillReviewCount: skillReviews.length,
    reviewCount: theirReviews.length,
    alterationRate: delivered ? comp / delivered : 0,
    complaints: comp,
    delivered,
  };
}

const fmtDay = (ms) => new Date(ms + 5 * 3600e3).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export function suggestAssignment(order, { orders, workers, complaints, reviews }, now = Date.now(), exclude = []) {
  const others = orders.filter((o) => o.id !== order.id);
  const sched = computeSchedule(others, workers, now);
  const skills = requiredSkills(order);
  const hours = workHours(order) * (STAGE_REMAINING[order.status] ?? 1);
  const daysLeft = (deadlineMs(order) - now) / DAY;

  // Upcoming jobs that need rare skills: keep those specialists free.
  const rareNeeds = others.filter(
    (o) => (o.status === 'intake' || (ACTIVE.includes(o.status) && !o.assignedTo)) && (o.embroidery || ['sherwani', 'coat', 'ladies'].includes(GARMENTS[o.garment]?.skill))
  );

  const ranked = workers
    .filter((w) => !exclude.includes(w.id) && w.active !== false)
    .map((w) => {
      const reasons = [];
      const missing = skills.filter((s) => !canDo(w, s));
      const load = sched.byWorker[w.id];
      const etaDays = (load.backlogHours + hours) / w.dailyHours;
      const slack = daysLeft - etaDays;
      const st = workerStats(w, orders, complaints, reviews, skills[0]);
      let score = 50;
      if (missing.length) {
        score -= 200;
        reasons.push(`No recorded skill in ${missing.map((s) => SKILL_LABELS[s]).join(', ')}`);
      } else if (w.primarySkill === skills[skills.length - 1] || (skills.length === 1 && w.primarySkill === skills[0])) {
        score += 10;
        reasons.push(`Specialist in ${SKILL_LABELS[w.primarySkill]}`);
      }
      score -= load.backlogDays * 9;
      if (load.backlogDays < 0.6) reasons.push(load.backlogHours ? `Light workload (${load.backlogHours} h queued)` : 'Free right now');
      else reasons.push(`${load.activeCount} job${load.activeCount > 1 ? 's' : ''} queued (${load.backlogDays} days of work)`);
      if (slack >= 1) {
        score += 20;
        reasons.push(`Can finish by ${fmtDay(now + etaDays * DAY)}, ${slack.toFixed(1)} days before the deadline`);
      } else if (slack >= 0) {
        score += 4;
        reasons.push(`Finishes just in time (${fmtDay(now + etaDays * DAY)})`);
      } else {
        score -= 35;
        reasons.push(`Would finish after the deadline (${fmtDay(now + etaDays * DAY)})`);
      }
      const r = st.skillRating ?? st.rating;
      if (r != null) {
        score += (r - 4) * 12;
        if (st.skillRating != null && st.skillReviewCount >= 2) reasons.push(`${st.skillRating.toFixed(1)}★ on ${SKILL_LABELS[skills[0]].toLowerCase()} (verified reviews)`);
        else reasons.push(`${r.toFixed(1)}★ overall rating`);
      }
      if (st.alterationRate > 0.4 && st.delivered >= 3) {
        score -= st.alterationRate * 40;
        reasons.push(`High alteration rate (${Math.round(st.alterationRate * 100)}% of jobs came back)`);
      }
      let reserveFor = null;
      const needsSpecial = skills.some((s) => ['embroidery', 'sherwani', 'coat', 'ladies'].includes(s));
      if (!needsSpecial) {
        const r2 = rareNeeds.find((o) => requiredSkills(o).every((s) => canDo(w, s)) && requiredSkills(o).some((s) => ['embroidery', 'sherwani', 'coat', 'ladies'].includes(s)));
        if (r2 && load.backlogDays > 0.3) {
          score -= 12;
          reserveFor = r2.id;
          reasons.push(`Better kept free for ${r2.embroidery ? 'embroidery' : r2.garment.toLowerCase()} job ${r2.id}`);
        }
      }
      return {
        workerId: w.id,
        name: w.name,
        score: Math.round(score),
        etaDays: Math.round(etaDays * 10) / 10,
        etaLabel: fmtDay(now + etaDays * DAY),
        slackDays: Math.round(slack * 10) / 10,
        backlogDays: load.backlogDays,
        canDo: !missing.length,
        reserveFor,
        reasons,
      };
    })
    .sort((a, b) => b.score - a.score);

  const best = ranked[0];
  let summary = 'No tailor available.';
  if (best) {
    const qty = order.quantity > 1 ? `${order.quantity}× ` : '';
    summary = `Assign ${order.id} (${qty}${order.garment}${order.embroidery ? ' with embroidery' : ''}) to ${best.name}: ${best.reasons
      .filter((r) => !/^Better kept/.test(r))
      .slice(0, 3)
      .map((r) => r[0].toLowerCase() + r.slice(1))
      .join('; ')}.`;
    const reserved = ranked.find((r) => r.reserveFor);
    if (reserved && reserved.workerId !== best.workerId) summary += ` Keep ${reserved.name} free for ${reserved.reserveFor}, which needs their recorded skill.`;
    if (best.slackDays < 0) summary += ' Warning: even the best option misses the deadline. Ask the customer for more time.';
  }
  return { orderId: order.id, ranked, best: best?.workerId || null, summary, at: new Date(now).toISOString() };
}

// Deadline alerts and workload conflicts, with a suggested fix for each.
export function buildAlerts(data, now = Date.now()) {
  const { orders, workers } = data;
  const sched = computeSchedule(orders, workers, now);
  const alerts = [];
  const wName = (id) => workers.find((w) => w.id === id)?.name || 'Unassigned';
  const workerMoves = {};
  for (const w of workers) {
    const mv = bestRebalance(w, data, sched, now);
    if (mv) workerMoves[w.id] = mv;
  }
  for (const [wid, mv] of Object.entries(workerMoves)) {
    alerts.push({
      id: `rebalance-${wid}`,
      kind: 'workload',
      level: 'high',
      orderId: mv.orderId,
      title: `${wName(wid)} is overbooked: ${mv.atRisk.join(', ')} at risk`,
      detail: mv.explain,
      fix: { type: 'reassign', orderId: mv.orderId, workerId: mv.toWorkerId, text: `Move ${mv.orderId} to ${wName(mv.toWorkerId)}` },
    });
  }
  for (const o of orders) {
    const r = riskOf(o, sched, now);
    if (!r || r.level === 'ok' || r.level === 'watch') continue;
    let fix = null;
    const mv = o.assignedTo && workerMoves[o.assignedTo];
    if (mv && mv.atRisk.includes(o.id) && mv.resolves.includes(o.id)) {
      fix = { type: 'reassign', orderId: mv.orderId, workerId: mv.toWorkerId, text: mv.orderId === o.id ? `Move ${o.id} to ${wName(mv.toWorkerId)}` : `Free up ${wName(o.assignedTo)}: move ${mv.orderId} to ${wName(mv.toWorkerId)}` };
    } else if (o.assignedTo) {
      const alt = suggestAssignment(o, data, now, [o.assignedTo]).ranked.find((x) => x.canDo && x.slackDays >= 0.3);
      if (alt) fix = { type: 'reassign', orderId: o.id, workerId: alt.workerId, text: `Move ${o.id} from ${wName(o.assignedTo)} to ${alt.name} (ready by ${alt.etaLabel})` };
      else fix = { type: 'customer', text: `No tailor can finish in time. Message the customer to ask for one more day.` };
    } else {
      const s = suggestAssignment(o, data, now);
      if (s.best) fix = { type: 'reassign', orderId: o.id, workerId: s.best, text: `Assign ${o.id} to ${wName(s.best)} now` };
    }
    alerts.push({
      id: `risk-${o.id}`,
      kind: 'deadline',
      level: r.level,
      orderId: o.id,
      title: `${o.id} · ${o.quantity > 1 ? o.quantity + '× ' : ''}${o.garment} for ${o.customerName} due ${fmtDay(new Date(o.deliveryDate).getTime())}`,
      detail: `${r.reason}. Tailor: ${wName(o.assignedTo)}.`,
      fix,
    });
  }
  // Same-day clusters and overload per tailor
  for (const w of workers) {
    const load = sched.byWorker[w.id];
    const q = load.queue.map((id) => orders.find((o) => o.id === id));
    const byDay = {};
    for (const o of q) (byDay[o.deliveryDate.slice(0, 10)] ??= []).push(o);
    for (const [day, list] of Object.entries(byDay)) {
      if (list.length >= 2) {
        alerts.push({
          id: `cluster-${w.id}-${day}`,
          kind: 'conflict',
          level: 'medium',
          title: `${w.name} has ${list.length} orders due on ${fmtDay(new Date(day + 'T12:00:00Z').getTime())}`,
          detail: `${list.map((o) => o.id).join(', ')} are all due the same day. Spread them out before it becomes a rush.`,
          fix: null,
        });
      }
    }
    if (load.loadPct > 100) {
      alerts.push({
        id: `overload-${w.id}`,
        kind: 'workload',
        level: load.loadPct > 130 ? 'high' : 'medium',
        title: `${w.name} is overloaded (${load.loadPct}% of the next 3 days)`,
        detail: `${load.activeCount} jobs, ${load.backlogHours} hours of work queued.`,
        fix: null,
      });
    }
  }
  const order = { high: 0, medium: 1 };
  alerts.sort((a, b) => (a.kind === 'workload' && a.id.startsWith('rebalance') ? -1 : 0) - (b.kind === 'workload' && b.id.startsWith('rebalance') ? -1 : 0));
  return alerts.sort((a, b) => order[a.level] - order[b.level]);
}

const SPECIAL = ['embroidery', 'sherwani', 'coat', 'ladies'];

// Find the single move that clears the most deadline risk for an overbooked tailor,
// preferring to move standard work away so the specialist keeps the specialist jobs.
function bestRebalance(w, data, sched, now) {
  const { orders, workers } = data;
  const mine = orders.filter((o) => o.assignedTo === w.id && ACTIVE.includes(o.status));
  const risky = (sc, list) => list.filter((o) => ['high', 'medium'].includes(riskOf(o, sc, now)?.level)).map((o) => o.id);
  const atRisk = risky(sched, mine);
  if (!atRisk.length) return null;
  let best = null;
  for (const c of mine) {
    for (const x of workers) {
      if (x.id === w.id || !requiredSkills(c).every((s) => canDo(x, s))) continue;
      const sim = orders.map((o) => (o.id === c.id ? { ...o, assignedTo: x.id } : o));
      const sc = computeSchedule(sim, workers, now);
      const affected = sim.filter((o) => (o.assignedTo === w.id || o.assignedTo === x.id) && ACTIVE.includes(o.status));
      const after = risky(sc, affected);
      const special = requiredSkills(c).some((s) => SPECIAL.includes(s));
      const score = after.length * 10 + (special ? 3 : 0) + sc.byWorker[x.id].backlogDays;
      if (after.length < atRisk.length && (!best || score < best.score)) {
        best = { score, orderId: c.id, toWorkerId: x.id, special, after, order: c, to: x };
      }
    }
  }
  if (!best) return null;
  const c = best.order;
  const keep = mine.filter((o) => o.id !== c.id && requiredSkills(o).some((s) => SPECIAL.includes(s)));
  const what = `${c.quantity > 1 ? c.quantity + '× ' : ''}${c.garment}${best.special ? '' : ' (standard stitching)'}`;
  return {
    orderId: c.id,
    toWorkerId: best.to.id,
    atRisk,
    resolves: atRisk.filter((id) => !best.after.includes(id)),
    explain: `Move ${c.id} ${what} to ${best.to.name}, who has free time and the skill.${keep.length ? ` Keep ${w.name} on ${keep.map((o) => `${o.id} ${o.embroidery ? `${o.garment.toLowerCase()} with embroidery` : o.garment.toLowerCase()}`).join(' and ')} because of their recorded skill.` : ''} This clears ${atRisk.length - best.after.length} of ${atRisk.length} deadline risks.`,
  };
}
