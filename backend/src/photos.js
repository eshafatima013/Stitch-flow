// Finished-piece photos ("photo proof"). Stored in Amazon S3 when PHOTO_BUCKET is set,
// otherwise kept inline as a data URL for local demos.
import crypto from 'node:crypto';

const BUCKET = process.env.PHOTO_BUCKET;
let s3;
async function client() {
  if (!s3) {
    const mod = await import('@aws-sdk/client-s3');
    s3 = { mod, c: new mod.S3Client({}) };
  }
  return s3;
}

export async function savePhoto(orderId, dataUrl) {
  if (!BUCKET) return { photoUrl: dataUrl, photoKey: null };
  const m = dataUrl.match(/^data:(image\/[\w+.-]+);base64,(.*)$/);
  const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' }[m[1]] || 'bin';
  const key = `${orderId}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const { mod, c } = await client();
  await c.send(new mod.PutObjectCommand({ Bucket: BUCKET, Key: `photos/${key}`, Body: Buffer.from(m[2], 'base64'), ContentType: m[1] }));
  return { photoKey: key, photoUrl: null };
}

export async function photoUrlFor(key) {
  return key ? `/api/photos/${encodeURIComponent(key)}` : null;
}

export async function readPhoto(key) {
  if (!BUCKET || !/^[\w.-]+$/.test(key)) return null;
  const { mod, c } = await client();
  try {
    const r = await c.send(new mod.GetObjectCommand({ Bucket: BUCKET, Key: `photos/${key}` }));
    const buf = Buffer.from(await r.Body.transformToByteArray());
    return { contentType: r.ContentType || 'image/jpeg', base64: buf.toString('base64') };
  } catch {
    return null;
  }
}
