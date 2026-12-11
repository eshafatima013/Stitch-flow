// ComplaintRadar + AsliReview analytics: patterns in alterations, complaints and verified reviews.
import { GARMENTS, SKILL_LABELS } from './catalog.js';

const DAY = 86400000;

// What the shop should change when a pattern shows up.
export const FIX_FOR = {
  'Sleeves tight': { qc: 'Measure sleeve opening (bazu) against the job card before pressing', training: 'Re-check sleeve pattern and seam allowance' },
  'Sleeves loose': { qc: 'Measure sleeve opening (bazu) against the job card before pressing', training: 'Re-check sleeve pattern' },
  'Too long': { qc: 'Measure kameez length after hemming', training: 'Mark length after cutting, not by eye' },
  'Too short': { qc: 'Measure kameez length after hemming', training: 'Leave 1 inch hem allowance when cutting' },
  'Tight fitting': { qc: 'Check chest and waist with tape before finishing', training: 'Add ease allowance per the fit notes' },
  'Loose fitting': { qc: 'Check chest and waist with tape before finishing', training: 'Follow the measurements, not a standard size' },
  'Collar issue': { qc: 'Measure collar (gala) after attaching', training: 'Use the collar template for each size' },
  'Stitching quality': { qc: 'Check seams for loose or uneven stitching under light', training: 'Service the machine and change needles weekly' },
  'Late delivery': { qc: null, training: 'Do not accept urgent jobs for a tailor above 100% load' },
  'Wrong design': { qc: 'Compare the finished piece with the design notes on the job card', training: 'Read design notes aloud when handing over the job' },
};

export function complaintPatterns(data, now = Date.now(), acted = []) {
  const { complaints, workers, orders } = data;
  const recent = complaints.filter((c) => now - new Date(c.createdAt).getTime() < 60 * DAY);
  const wName = (id) => workers.find((w) => w.id === id)?.name || 'Unknown';
  const groups = {};
  for (const c of recent) {
    const key = `${c.category}|${GARMENTS[c.garment]?.skill || 'other'}`;
    (groups[key] ??= []).push(c);
  }
  const patterns = [];
  for (const [key, list] of Object.entries(groups)) {
    if (list.length < 2) continue;
    const [category, skill] = key.split('|');
    const byWorker = {};
    for (const c of list) byWorker[c.workerId] = (byWorker[c.workerId] || 0) + 1;
    const top = Object.entries(byWorker).sort((a, b) => b[1] - a[1])[0];
    const concentrated = top && top[1] >= Math.max(2, Math.ceil(list.length * 0.6));
    const id = `pat-${category.toLowerCase().replace(/\W+/g, '-')}-${skill}`;
    const fix = FIX_FOR[category] || {};
    patterns.push({
      id,
      category,
      garmentGroup: SKILL_LABELS[skill] || skill,
      count: list.length,
      orderIds: [...new Set(list.map((c) => c.orderId))],
      workerBreakdown: Object.entries(byWorker).map(([w, n]) => ({ workerId: w, name: wName(w), count: n })),
      concentratedOn: concentrated ? { workerId: top[0], name: wName(top[0]), count: top[1] } : null,
      severity: list.length >= 4 ? 'high' : 'medium',
      insight: concentrated
        ? `"${category}" came back on ${list.length} ${(SKILL_LABELS[skill] || skill).toLowerCase()} orders in 60 days, ${top[1]} of them stitched by ${wName(top[0])}.`
        : `"${category}" came back on ${list.length} ${(SKILL_LABELS[skill] || skill).toLowerCase()} orders in 60 days, across different tailors. This points to the process, not one person.`,
      recommendation: concentrated
        ? `Review ${wName(top[0])}'s ${category.toLowerCase().startsWith('sleeve') ? 'sleeve' : 'finishing'} work. ${fix.training ? fix.training + '.' : ''}${fix.qc ? ` Add QC step: "${fix.qc}".` : ''}`
        : `${fix.training || 'Review the process'}.${fix.qc ? ` Add QC step: "${fix.qc}".` : ''}`,
      qcItem: fix.qc || null,
      acted: acted.includes(id),
      sample: list.slice(0, 3).map((c) => c.text),
    });
  }
  // Tailor whose alteration rate is far above the shop average
  const delivered = orders.filter((o) => ['delivered', 'ready'].includes(o.status) && o.garment !== 'Alteration');
  const shopRate = delivered.length ? recent.length / delivered.length : 0;
  for (const w of workers) {
    const d = delivered.filter((o) => o.assignedTo === w.id).length;
    const c = recent.filter((x) => x.workerId === w.id).length;
    if (d >= 3 && c / d > Math.max(0.3, shopRate * 1.6)) {
      const id = `pat-rate-${w.id}`;
      patterns.push({
        id,
        category: 'High alteration rate',
        garmentGroup: 'All',
        count: c,
        orderIds: recent.filter((x) => x.workerId === w.id).map((x) => x.orderId),
        workerBreakdown: [{ workerId: w.id, name: w.name, count: c }],
        concentratedOn: { workerId: w.id, name: w.name, count: c },
        severity: 'medium',
        insight: `${Math.round((c / d) * 100)}% of ${w.name}'s finished jobs came back for alteration (shop average ${Math.round(shopRate * 100)}%).`,
        recommendation: `Pair ${w.name} with a senior tailor for a week and route simple jobs to them until the rate drops.`,
        qcItem: null,
        acted: acted.includes(id),
        sample: [],
      });
    }
  }
  return patterns.sort((a, b) => b.count - a.count);
}

export function reviewInsights(data) {
  const { reviews, workers } = data;
  const avg = (arr) => (arr.length ? Math.round((arr.reduce((s, r) => s + r.rating, 0) / arr.length) * 10) / 10 : null);
  const perWorker = workers.map((w) => {
    const rs = reviews.filter((r) => r.workerId === w.id);
    const praise = {};
    const issues = {};
    for (const r of rs) {
      for (const p of r.praise || []) praise[p] = (praise[p] || 0) + 1;
      for (const i of r.issues || []) issues[i] = (issues[i] || 0) + 1;
    }
    const bySkill = {};
    for (const r of rs) {
      const s = r.embroidery || (r.praise || []).includes('Beautiful embroidery') ? 'embroidery' : GARMENTS[r.garment]?.skill || 'other';
      (bySkill[s] ??= []).push(r);
    }
    const bestSkill = Object.entries(bySkill)
      .filter(([, l]) => l.length >= 2)
      .map(([s, l]) => ({ skill: SKILL_LABELS[s] || s, rating: avg(l), count: l.length }))
      .filter((x) => x.rating >= 4)
      .sort((a, b) => b.rating - a.rating)[0];
    return {
      workerId: w.id,
      name: w.name,
      rating: avg(rs),
      count: rs.length,
      topPraise: Object.entries(praise).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([p]) => p),
      topIssues: Object.entries(issues).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([p]) => p),
      bestSkill,
    };
  });
  return { average: avg(reviews), count: reviews.length, perWorker };
}

export function trustStats(data) {
  const { reviews, orders } = data;
  const delivered = orders.filter((o) => o.status === 'delivered' && o.garment !== 'Alteration');
  const onTime = delivered.filter((o) => o.deliveredAt && new Date(o.deliveredAt).getTime() <= new Date(o.deliveryDate).getTime() + 14 * 3600e3);
  const dist = [5, 4, 3, 2, 1].map((s) => ({ stars: s, count: reviews.filter((r) => r.rating === s).length }));
  return {
    average: reviews.length ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10 : null,
    verifiedReviews: reviews.length,
    ordersDelivered: delivered.length,
    onTimePct: delivered.length ? Math.round((onTime.length / delivered.length) * 100) : null,
    distribution: dist,
  };
}

export function fallbackBriefing({ alerts, patterns, suggestions, reviewsInfo, workers, schedule }) {
  const actions = [];
  const seen = new Set();
  for (const a of alerts.filter((x) => x.fix?.text && x.level === 'high')) {
    const k = `${a.fix.orderId}-${a.fix.workerId}-${a.fix.type}`;
    if (seen.has(k) || actions.length >= 2) continue;
    seen.add(k);
    actions.push({ title: a.fix.text, why: a.kind === 'workload' ? `${a.title}. ${a.detail}` : `${a.title}. ${a.detail}`, type: 'deadline' });
  }
  for (const s of suggestions.slice(0, 1)) actions.push({ title: `Assign ${s.orderId}`, why: s.summary, type: 'assign' });
  for (const p of patterns.filter((x) => !x.acted).slice(0, 1)) actions.push({ title: `Fix: ${p.category.toLowerCase()}`, why: p.insight, type: 'quality' });
  const star = reviewsInfo.perWorker.filter((w) => w.bestSkill).sort((a, b) => b.bestSkill.rating - a.bestSkill.rating)[0];
  if (star) actions.push({ title: `Promote ${star.name}'s ${star.bestSkill.skill.toLowerCase()} work`, why: `${star.bestSkill.rating}★ from ${star.bestSkill.count} verified reviews. Feature it on the trust page and WhatsApp status.`, type: 'growth' });
  const free = workers.filter((w) => schedule.byWorker[w.id]?.backlogDays < 0.5).map((w) => w.name);
  const high = alerts.filter((a) => a.level === 'high').length;
  const headline = high
    ? `${high} order${high > 1 ? 's' : ''} at risk today${free.length ? `; ${free.join(', ')} ${free.length > 1 ? 'have' : 'has'} free capacity` : ''}`
    : `All deadlines on track${free.length ? `; ${free.join(', ')} can take new work` : ''}`;
  return { headline, actions: actions.slice(0, 5) };
}
