// Shop knowledge: garments, skills, stages, measurement fields.

export const GARMENTS = {
  'Shalwar Kameez': { skill: 'shalwar_kameez', hours: 4, price: 2500 },
  'Kurta Pajama': { skill: 'shalwar_kameez', hours: 4, price: 2300 },
  Kurta: { skill: 'kurta', hours: 3, price: 1800 },
  Sherwani: { skill: 'sherwani', hours: 12, price: 14000 },
  Waistcoat: { skill: 'waistcoat', hours: 5, price: 3500 },
  'Prince Coat': { skill: 'coat', hours: 10, price: 9000 },
  'Pant Coat': { skill: 'coat', hours: 12, price: 12000 },
  'Ladies Suit': { skill: 'ladies', hours: 4, price: 2800 },
  Lehenga: { skill: 'ladies', hours: 14, price: 18000 },
  'School Uniform': { skill: 'shalwar_kameez', hours: 2, price: 1500 },
  Alteration: { skill: 'alteration', hours: 1, price: 0 },
};

export const EMBROIDERY_HOURS = 4;

export const SKILL_LABELS = {
  shalwar_kameez: 'Shalwar kameez',
  kurta: 'Kurta',
  sherwani: 'Sherwani',
  waistcoat: 'Waistcoat',
  coat: 'Coat / suit',
  ladies: 'Ladies wear',
  embroidery: 'Embroidery',
  alteration: 'Alterations',
};

export const STAGES = ['intake', 'confirmed', 'cutting', 'stitching', 'finishing', 'qc', 'ready', 'delivered'];
export const STAGE_LABELS = {
  intake: 'Taking order',
  confirmed: 'Confirmed',
  cutting: 'Cutting',
  stitching: 'Stitching',
  finishing: 'Finishing',
  qc: 'Quality check',
  ready: 'Ready',
  delivered: 'Delivered',
};
// Share of the work left at each stage (used for ETA).
export const STAGE_REMAINING = { intake: 1, confirmed: 1, cutting: 1, stitching: 0.75, finishing: 0.3, qc: 0.1, ready: 0, delivered: 0 };

export const MEASUREMENT_FIELDS = {
  length: 'Kameez length',
  chest: 'Chest',
  waist: 'Waist',
  hip: 'Hip / daaman',
  shoulder: 'Shoulder',
  sleeve: 'Sleeve',
  collar: 'Collar / gala',
  cuff: 'Cuff',
  shalwarLength: 'Shalwar length',
  pancha: 'Pancha (bottom)',
};

// Fields required before stitching a kameez-style garment.
export const REQUIRED_MEASUREMENTS = ['length', 'chest', 'waist', 'shoulder', 'sleeve', 'collar', 'shalwarLength'];

export const COMPLAINT_CATEGORIES = [
  'Sleeves tight',
  'Sleeves loose',
  'Too long',
  'Too short',
  'Tight fitting',
  'Loose fitting',
  'Collar issue',
  'Stitching quality',
  'Late delivery',
  'Wrong design',
];

// How a complaint category changes the customer's saved profile next time.
export const FIT_NOTE_FOR = {
  'Sleeves tight': { field: 'sleeve', note: 'Sleeves came out tight last time: keep the bazu 0.5 inch looser.' },
  'Sleeves loose': { field: 'sleeve', note: 'Sleeves came out loose last time: keep the bazu 0.5 inch tighter.' },
  'Too long': { field: 'length', note: 'Kameez came out long last time: check length against the profile.' },
  'Too short': { field: 'length', note: 'Kameez came out short last time: add 0.5 inch to length.' },
  'Tight fitting': { field: 'chest', note: 'Fitting was tight last time: give 1 inch extra ease at chest/waist.' },
  'Loose fitting': { field: 'chest', note: 'Fitting was loose last time: reduce ease at chest/waist.' },
  'Collar issue': { field: 'collar', note: 'Collar needed fixing last time: re-check the gala size.' },
};

export const QC_DEFAULT = ['Measurements match the job card', 'Loose threads trimmed', 'Pressed and folded'];
