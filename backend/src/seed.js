// Made-up demo data (no real people). Dates are relative to the moment of seeding,
// so the demo always shows "due tomorrow" risks no matter when it is reset.
import { getStore, putMany } from './store.js';
import { QC_DEFAULT } from './domain/catalog.js';

const DAY = 86400000;

export function suitSvg(color = '#1f6f5c', garment = 'Shalwar Kameez', accent = '#e9c46a') {
  const long = /Sherwani|Prince/.test(garment);
  const vest = /Waistcoat/.test(garment);
  const ladies = /Ladies|Lehenga/.test(garment);
  const body = vest
    ? `<path d="M120 70 L160 62 L200 70 L215 210 L105 210 Z" fill="${color}"/><path d="M160 62 L160 210" stroke="${accent}" stroke-width="2"/><circle cx="160" cy="100" r="3" fill="${accent}"/><circle cx="160" cy="130" r="3" fill="${accent}"/><circle cx="160" cy="160" r="3" fill="${accent}"/>`
    : `<path d="M115 70 L160 58 L205 70 L250 120 L232 135 L208 108 L212 ${long ? 250 : 215} L108 ${long ? 250 : 215} L112 108 L88 135 L70 120 Z" fill="${color}"/>
       <path d="M150 60 L160 95 L170 60" fill="none" stroke="${accent}" stroke-width="3"/>
       ${ladies || /embroid/i.test(garment) ? `<path d="M135 75 Q160 120 185 75" fill="none" stroke="${accent}" stroke-width="4" stroke-dasharray="3 3"/>` : ''}
       ${long ? `<circle cx="160" cy="120" r="3" fill="${accent}"/><circle cx="160" cy="150" r="3" fill="${accent}"/><circle cx="160" cy="180" r="3" fill="${accent}"/>` : ''}
       ${!long && !ladies ? `<path d="M125 ${long ? 255 : 218} L122 290 L152 290 L158 230 L162 230 L168 290 L198 290 L195 218 Z" fill="${shade(color)}"/>` : ''}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320"><rect width="320" height="320" fill="#f4efe6"/><rect x="0" y="292" width="320" height="28" fill="#e6dccb"/><path d="M160 40 L160 58" stroke="#8a7f70" stroke-width="3"/><path d="M130 50 Q160 30 190 50" fill="none" stroke="#8a7f70" stroke-width="3"/>${body}<text x="10" y="311" font-family="sans-serif" font-size="11" fill="#6b5e4b">Demo photo · ${garment}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}
function shade(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, (n >> 16) - 30), g = Math.max(0, ((n >> 8) & 255) - 30), b = Math.max(0, (n & 255) - 30);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

const pktDate = (now, plusDays) => {
  const d = new Date(now + 5 * 3600e3 + plusDays * DAY);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12)).toISOString();
};

export async function seed() {
  const store = getStore();
  await store.clear();
  const now = Date.now();
  const iso = (ms) => new Date(ms).toISOString();

  const workers = [
    { id: 'w_rafiq', name: 'Ustad Rafiq', title: 'Master tailor (15 yrs)', skills: ['shalwar_kameez', 'kurta', 'sherwani', 'waistcoat', 'embroidery', 'coat'], primarySkill: 'embroidery', dailyHours: 8, color: '#b5523b' },
    { id: 'w_bilal', name: 'Bilal', title: 'Tailor', skills: ['shalwar_kameez', 'kurta', 'waistcoat'], primarySkill: 'shalwar_kameez', dailyHours: 8, color: '#2a7f62' },
    { id: 'w_naveed', name: 'Naveed', title: 'Tailor', skills: ['shalwar_kameez', 'kurta', 'coat'], primarySkill: 'coat', dailyHours: 8, color: '#3d5a98' },
    { id: 'w_shazia', name: 'Shazia', title: 'Ladies wear & embroidery', skills: ['ladies', 'embroidery', 'shalwar_kameez'], primarySkill: 'ladies', dailyHours: 7, color: '#8e4585' },
  ];

  const M = (length, chest, waist, hip, shoulder, sleeve, collar, shalwarLength, pancha, cuff) => ({ length, chest, waist, hip, shoulder, sleeve, collar, shalwarLength, pancha, cuff });
  const cust = (n, name, members, extra = {}) => ({
    id: `c_92300111000${n}`,
    phone: `+92300111000${n}`,
    name,
    members,
    createdAt: iso(now - 200 * DAY),
    intake: null,
    demo: true,
    ...extra,
  });
  const mem = (label, name, measurements, measuredDaysAgo = 30, fitNotes = []) => ({ id: `m_${label.toLowerCase()}_${name.split(' ')[0].toLowerCase()}`, label, name, measurements, measuredAt: iso(now - measuredDaysAgo * DAY), fitNotes });

  const customers = [
    cust(1, 'Ali Raza', [mem('Self', 'Ali Raza', M(41, 40, 36, 42, 18, 24, 15.5, 39, 7.5, 9.5), 95, [{ note: 'Sleeves came out tight last time: keep the bazu 0.5 inch looser.', field: 'sleeve', orderId: 'SF-1061', at: iso(now - 40 * DAY) }])]),
    cust(2, 'Hamza Sheikh', [mem('Self', 'Hamza Sheikh', M(40, 39, 34, 40, 17.5, 23.5, 15, 38, 7, 9)), mem('Abbu', 'Tariq Sheikh', M(42, 44, 42, 46, 19, 24, 16.5, 39, 8, 10), 120)].map((m, i) => (i === 0 ? { ...m, measuredAt: iso(now - 30 * DAY) } : m))),
    cust(3, 'Usman Tariq', [mem('Self', 'Usman Tariq', M(42, 41, 35, 42, 18.5, 25, 15.5, 40, 7.5, 9.5), 10)]),
    cust(4, 'Faisal Mehmood', [mem('Self', 'Faisal Mehmood', M(40, 42, 38, 43, 18, 24, 16, 39, 8, 10), 60)]),
    cust(5, 'Zain Abbasi', [mem('Self', 'Zain Abbasi', M(39, 38, 32, 39, 17, 23, 14.5, 38, 7, 9), 45)]),
    cust(6, 'Sana Iqbal', [mem('Self', 'Sana Iqbal', M(38, 36, 30, 38, 14.5, 21, 13.5, 37, 6.5, 8), 20)]),
    cust(7, 'Kashif Malik', [mem('Self', 'Kashif Malik', M(41, 41, 36, 42, 18, 24.5, 15.5, 39, 7.5, 9.5), 70)]),
    cust(8, 'Ahmed Qureshi', [mem('Self', 'Ahmed Qureshi', M(40, 40, 35, 41, 17.5, 24, 15, 39, 7.5, 9.5), 50)]),
    cust(9, 'Bilqees Akhtar', [mem('Self', 'Bilqees Akhtar', M(39, 38, 33, 40, 15, 21.5, 14, 37, 6.5, 8), 80)]),
  ];
  const byName = Object.fromEntries(customers.map((c) => [c.name.split(' ')[0], c]));

  const base = (id, c, garment, extra) => ({
    id,
    phone: c.phone,
    customerId: c.id,
    customerName: c.name,
    memberLabel: 'Self',
    garment,
    quantity: 1,
    fabric: 'Wash & Wear',
    design: [],
    embroidery: false,
    urgent: false,
    measurements: { ...c.members[0].measurements },
    measurementSource: 'profile',
    measurementChanges: [],
    fitNotes: [],
    channel: 'whatsapp',
    demo: true,
    ...extra,
  });

  // Active work in the workshop. Rafiq's three urgent jobs are due ~36h after seeding,
  // so the overbooking story looks the same whenever the demo is reset.
  const dueAt = new Date(now + 36 * 3600e3).toISOString();
  const soon = pktDate(now + 36 * 3600e3, 0);
  const active = [
    base('SF-1090', byName.Hamza, 'Shalwar Kameez', { quantity: 2, status: 'cutting', assignedTo: 'w_rafiq', deliveryDate: soon, dueAt, design: ['Shirt collar', 'Side pockets'], createdAt: iso(now - 4 * DAY) }),
    base('SF-1091', byName.Zain, 'Kurta', { status: 'stitching', embroidery: true, assignedTo: 'w_rafiq', deliveryDate: soon, dueAt, fabric: 'Cotton', design: ['Sherwani (ban) collar'], occasion: 'mehndi', createdAt: iso(now - 5 * DAY) }),
    base('SF-1092', byName.Faisal, 'Waistcoat', { status: 'finishing', assignedTo: 'w_rafiq', deliveryDate: soon, dueAt, fabric: 'Karandi', createdAt: iso(now - 6 * DAY) }),
    base('SF-1093', byName.Usman, 'Sherwani', { status: 'cutting', embroidery: true, assignedTo: 'w_rafiq', deliveryDate: pktDate(now, 6), fabric: 'Jamawar', design: ['Sherwani (ban) collar'], occasion: 'shaadi', createdAt: iso(now - 3 * DAY) }),
    base('SF-1094', byName.Kashif, 'Kurta', { status: 'cutting', assignedTo: 'w_bilal', deliveryDate: pktDate(now, 4), fabric: 'Cotton', createdAt: iso(now - 2 * DAY) }),
    base('SF-1095', byName.Ahmed, 'Pant Coat', { status: 'stitching', assignedTo: 'w_naveed', deliveryDate: pktDate(now, 5), fabric: 'Customer\'s own fabric', createdAt: iso(now - 4 * DAY) }),
    base('SF-1096', byName.Hamza, 'Shalwar Kameez', { memberLabel: 'Abbu', measurements: { ...byName.Hamza.members[1].measurements }, status: 'cutting', assignedTo: 'w_naveed', deliveryDate: pktDate(now, 3), createdAt: iso(now - 2 * DAY) }),
    base('SF-1097', byName.Sana, 'Ladies Suit', { quantity: 2, status: 'stitching', assignedTo: 'w_shazia', deliveryDate: pktDate(now, 3), fabric: 'Lawn', embroidery: false, createdAt: iso(now - 3 * DAY) }),
    base('SF-1098', byName.Bilqees, 'Ladies Suit', { status: 'confirmed', embroidery: true, deliveryDate: pktDate(now, 4), fabric: 'Chiffon', design: ['Round daaman'], createdAt: iso(now - 1 * DAY) }),
    base('SF-1099', byName.Faisal, 'Shalwar Kameez', { status: 'qc', assignedTo: 'w_bilal', deliveryDate: pktDate(now, 2), createdAt: iso(now - 5 * DAY) }),
  ];
  active.forEach((o) => {
    o.confirmedAt = o.createdAt;
    o.stageHistory = [{ stage: 'confirmed', at: o.createdAt }];
    o.price = 0;
  });

  // Delivered history (for reviews, ComplaintRadar and the trust page)
  const colors = ['#1f6f5c', '#2f4858', '#6d597a', '#b56576', '#355070', '#e0e1dd', '#3a5a40', '#8d6e63', '#264653', '#5e548e', '#9c6644', '#3d405b', '#81b29a', '#6b705c'];
  const hist = [
    ['SF-1061', 'Ali', 'Shalwar Kameez', 'w_naveed', 48, 0],
    ['SF-1062', 'Kashif', 'Shalwar Kameez', 'w_naveed', 44, 0],
    ['SF-1063', 'Ahmed', 'Shalwar Kameez', 'w_naveed', 38, 1],
    ['SF-1064', 'Zain', 'Kurta', 'w_bilal', 36, 0],
    ['SF-1065', 'Usman', 'Shalwar Kameez', 'w_bilal', 33, 0],
    ['SF-1066', 'Faisal', 'Waistcoat', 'w_rafiq', 30, 0],
    ['SF-1067', 'Hamza', 'Shalwar Kameez', 'w_bilal', 27, 0],
    ['SF-1068', 'Sana', 'Ladies Suit', 'w_shazia', 25, 0],
    ['SF-1069', 'Ahmed', 'Sherwani', 'w_rafiq', 22, 0],
    ['SF-1070', 'Kashif', 'Pant Coat', 'w_naveed', 18, 0],
    ['SF-1071', 'Ali', 'Shalwar Kameez', 'w_bilal', 15, 0],
    ['SF-1072', 'Bilqees', 'Ladies Suit', 'w_shazia', 12, 1],
    ['SF-1073', 'Zain', 'Shalwar Kameez', 'w_naveed', 9, 0],
    ['SF-1074', 'Usman', 'Kurta', 'w_rafiq', 6, 0],
  ];
  const delivered = hist.map(([id, cn, garment, w, daysAgo, late], i) => {
    const c = byName[cn];
    const due = now - daysAgo * DAY;
    return base(id, c, garment, {
      status: 'delivered',
      assignedTo: w,
      embroidery: id === 'SF-1069' || id === 'SF-1074',
      fabric: garment === 'Ladies Suit' ? 'Lawn' : garment === 'Sherwani' ? 'Jamawar' : 'Wash & Wear',
      deliveryDate: new Date(due).toISOString(),
      createdAt: iso(due - 7 * DAY),
      confirmedAt: iso(due - 7 * DAY),
      deliveredAt: iso(due + (late ? 1.5 * DAY : -0.2 * DAY)),
      photoUrl: suitSvg(colors[i % colors.length], garment),
      price: 0,
      reviewToken: `rv${id.slice(3)}demo`,
      stageHistory: [],
    });
  });

  const R = (orderId, rating, text, praise = [], issues = [], daysAgo) => {
    const o = delivered.find((x) => x.id === orderId);
    const c = customers.find((x) => x.id === o.customerId);
    return {
      id: `rev_${orderId}`,
      orderId,
      token: o.reviewToken,
      rating,
      text,
      praise,
      issues,
      sentiment: rating >= 4 ? 'positive' : rating === 3 ? 'neutral' : 'negative',
      workerId: o.assignedTo,
      garment: o.garment,
      embroidery: !!o.embroidery,
      customerFirstName: `${c.name.split(' ')[0]} ${c.name.split(' ')[1][0]}.`,
      photoUrl: o.photoUrl,
      verified: true,
      createdAt: iso(now - daysAgo * DAY),
      demo: true,
    };
  };
  const reviews = [
    R('SF-1061', 3, 'Kapra acha tha lekin bazu tang reh gaye, alteration karwani pari.', [], ['Sleeves tight'], 46),
    R('SF-1062', 2, 'Sleeves bohat tight thay aur collar bhi theek nahi tha.', [], ['Sleeves tight', 'Collar issue'], 42),
    R('SF-1063', 3, 'Late mila aur bazu tang.', [], ['Sleeves tight', 'Late delivery'], 36),
    R('SF-1064', 5, 'Bilkul perfect fitting, time pe mila. Shukriya!', ['Perfect fitting', 'On time'], [], 35),
    R('SF-1065', 5, 'Zabardast silai, fitting bhi perfect.', ['Perfect fitting', 'Neat stitching'], [], 32),
    R('SF-1066', 5, 'Waistcoat ki finishing kamaal ki thi.', ['Neat stitching'], [], 29),
    R('SF-1067', 4, 'Acha kaam, bas thora late.', ['Neat stitching'], [], 26),
    R('SF-1068', 5, 'Beautiful work and very polite staff.', ['Good behaviour', 'Neat stitching'], [], 24),
    R('SF-1069', 5, 'Sherwani ki embroidery shaadi mein sab ne pasand ki! Ustad Rafiq ka kaam lajawab.', ['Beautiful embroidery', 'Perfect fitting'], [], 21),
    R('SF-1070', 5, 'Pant coat perfect fit, bilkul branded jaisa.', ['Perfect fitting'], [], 17),
    R('SF-1071', 5, 'Is baar fitting bilkul sahi thi. Naap save hone ka faida hua.', ['Perfect fitting', 'On time'], [], 14),
    R('SF-1072', 4, 'Achi silai, ek din late tha.', ['Neat stitching'], ['Late delivery'], 10),
    R('SF-1074', 5, 'Kurta ki kadhai bohat khoobsurat.', ['Beautiful embroidery'], [], 5),
  ];

  const C = (orderId, category, text, daysAgo) => {
    const o = delivered.find((x) => x.id === orderId);
    return { id: `cmp_${orderId}_${category.replace(/\W/g, '')}`, orderId, customerId: o.customerId, memberLabel: 'Self', workerId: o.assignedTo, garment: o.garment, category, text, source: 'whatsapp', createdAt: iso(now - daysAgo * DAY), demo: true };
  };
  const complaints = [
    C('SF-1061', 'Sleeves tight', 'Bhai bazu bohat tang hain, alteration karni hai', 47),
    C('SF-1062', 'Sleeves tight', 'sleeves tight hain', 43),
    C('SF-1062', 'Collar issue', 'gala bhi tang hai', 43),
    C('SF-1063', 'Sleeves tight', 'bazu theek nahi bane, tang hain', 37),
    C('SF-1067', 'Sleeves tight', 'bazu thore tang hain', 26),
    C('SF-1066', 'Collar issue', 'collar thora tedha hai', 29),
    C('SF-1073', 'Sleeves tight', 'is baar bhi bazu tang hain yaar', 8),
  ];

  const messages = [
    { id: 'msg_seed1', phone: byName.Hamza.phone, customerId: byName.Hamza.id, direction: 'in', text: 'Assalam o alaikum, 2 shalwar kameez shirt collar wale, kal tak mil jayenge?', at: iso(now - 4 * DAY) },
    { id: 'msg_seed2', phone: byName.Hamza.phone, customerId: byName.Hamza.id, direction: 'out', text: 'Wa alaikum assalam Hamza bhai! Ji order SF-1090 confirm hai, InshaAllah waqt pe tayyar hoga.', at: iso(now - 4 * DAY + 600000), approvedBy: 'owner', aiDrafted: true },
    { id: 'msg_seed3', phone: byName.Ali.phone, customerId: byName.Ali.id, direction: 'in', text: 'Shukriya bhai, is baar fitting bilkul sahi thi', at: iso(now - 14 * DAY) },
    { id: 'msg_seed4', phone: byName.Ali.phone, customerId: byName.Ali.id, direction: 'out', text: 'Shukriya Ali bhai! Aap ke naap save hain, agli baar bas message kar dijiye ga.', at: iso(now - 14 * DAY + 600000), approvedBy: 'owner', aiDrafted: true },
  ];

  await putMany('workers', workers);
  await putMany('customers', customers);
  await putMany('orders', [...active, ...delivered]);
  await putMany('reviews', reviews);
  await putMany('complaints', complaints);
  await putMany('messages', messages);
  await store.put('settings', { id: 'shop', shopName: 'Al-Noor Tailors', city: 'Rawalpindi', nextOrderNo: 1100, autoSend: false, qcChecklist: [...QC_DEFAULT], actedPatterns: [], seededAt: iso(now) });
  await store.put('activity', { id: 'act_seed', type: 'system', text: 'Demo data loaded (all names, numbers and orders are made up).', at: iso(now) });
  return { ok: true };
}
