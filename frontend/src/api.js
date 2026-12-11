export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const fmtDate = (iso) =>
  iso ? new Date(new Date(iso).getTime() + 5 * 3600e3).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : '—';

export const fmtTime = (iso) =>
  iso ? new Date(iso).toLocaleString('en-GB', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short', timeZone: 'Asia/Karachi' }) : '';

export function daysLeft(iso) {
  if (!iso) return null;
  const pk = (d) => {
    const x = new Date(d.getTime() + 5 * 3600e3);
    return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate());
  };
  return Math.round((pk(new Date(iso)) - pk(new Date())) / 86400000);
}

export function dueLabel(iso) {
  const d = daysLeft(iso);
  if (d == null) return 'No date';
  if (d < 0) return `${-d}d overdue`;
  if (d === 0) return 'Due today';
  if (d === 1) return 'Due tomorrow';
  return `Due in ${d} days`;
}

export const MEAS = {
  length: 'Length',
  chest: 'Chest',
  waist: 'Waist',
  hip: 'Hip',
  shoulder: 'Shoulder',
  sleeve: 'Sleeve',
  collar: 'Collar',
  cuff: 'Cuff',
  shalwarLength: 'Shalwar',
  pancha: 'Pancha',
};

export const SKILLS = {
  shalwar_kameez: 'Shalwar kameez',
  kurta: 'Kurta',
  sherwani: 'Sherwani',
  waistcoat: 'Waistcoat',
  coat: 'Coat / suit',
  ladies: 'Ladies wear',
  embroidery: 'Embroidery',
  alteration: 'Alterations',
};

export const STAGE_LABEL = {
  intake: 'Taking order',
  confirmed: 'Confirmed',
  cutting: 'Cutting',
  stitching: 'Stitching',
  finishing: 'Finishing',
  qc: 'Quality check',
  ready: 'Ready',
  delivered: 'Delivered',
};

// Shrink a photo in the browser before upload (keeps Lambda payloads small).
export function resizeImage(file, max = 900) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}
