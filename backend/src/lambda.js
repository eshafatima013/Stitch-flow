// AWS Lambda entry point (API Gateway HTTP API, payload v2).
import { handle } from './router.js';

export const handler = async (event) => {
  const method = event.requestContext?.http?.method || event.httpMethod || 'GET';
  const path = event.rawPath || event.path || '/';
  let body = {};
  if (event.body) {
    const raw = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;
    try {
      body = JSON.parse(raw);
    } catch {
      body = {};
    }
  }
  const res = await handle({ method, path, query: event.queryStringParameters || {}, body });
  if (res.raw) {
    return {
      statusCode: 200,
      headers: { 'content-type': res.raw.contentType, 'cache-control': 'public, max-age=86400' },
      body: res.raw.base64,
      isBase64Encoded: true,
    };
  }
  return {
    statusCode: res.status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    body: JSON.stringify(res.body),
  };
};
