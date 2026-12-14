// Proxy to the Fourthwall Storefront API.
// Keeps the storefront token in a Vercel environment variable and avoids browser CORS issues.
// Usage from the page: /api/fw?p=/v1/collections/all/products?size=50
const BASE = 'https://storefront-api.fourthwall.com';
const ALLOWED = /^\/v1\/(shop|collections(\/[^?]*)?|products\/[^?]+|carts(\/[^?]+)?)(\?.*)?$/;

module.exports = async function handler(req, res) {
  const token = process.env.FW_STOREFRONT_TOKEN;
  if (!token) return res.status(500).json({ error: 'FW_STOREFRONT_TOKEN is not set in Vercel' });

  const p = String(req.query.p || '');
  if (!ALLOWED.test(p)) return res.status(400).json({ error: 'path not allowed' });
  if (!['GET', 'POST'].includes(req.method)) return res.status(405).json({ error: 'method not allowed' });

  const url = BASE + p + (p.includes('?') ? '&' : '?') + 'storefront_token=' + encodeURIComponent(token);
  const init = { method: req.method, headers: { Accept: 'application/json' } };
  if (req.method === 'POST') {
    init.headers['Content-Type'] = 'application/json';
    init.body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
  }

  try {
    const r = await fetch(url, init);
    const text = await r.text();
    // Product lists can be cached briefly at the edge; carts never.
    res.setHeader('Cache-Control', req.method === 'GET' && !p.startsWith('/v1/carts') ? 's-maxage=60, stale-while-revalidate=600' : 'no-store');
    res.setHeader('Content-Type', 'application/json');
    return res.status(r.status).send(text);
  } catch (e) {
    return res.status(502).json({ error: 'Fourthwall did not respond' });
  }
};
