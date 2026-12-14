// Setup check: open /api/check on the live site to see whether Fourthwall is connected.
// Shows only product names and settings status, never the token itself.
module.exports = async function handler(req, res) {
  const token = process.env.FW_STOREFRONT_TOKEN || '';
  const collection = process.env.FW_COLLECTION || 'all';
  const out = {
    storefront_token_set: !!token,
    storefront_token_looks_right: token.startsWith('ptkn_'),
    checkout_domain: process.env.FW_CHECKOUT_DOMAIN || '(not set)',
    collection
  };
  if (token) {
    try {
      const r = await fetch(`https://storefront-api.fourthwall.com/v1/collections/${encodeURIComponent(collection)}/products?size=50&storefront_token=${encodeURIComponent(token)}`);
      out.fourthwall_status = r.status;
      const text = await r.text();
      let d; try { d = JSON.parse(text); } catch { d = null; }
      if (d && Array.isArray(d.results)) {
        out.product_count = d.results.length;
        out.more_pages = !!(d.paging && d.paging.hasNextPage);
        out.products = d.results.map(p => ({
          name: p.name, slug: p.slug, type: p.type,
          images: (p.images || []).length,
          variants: (p.variants || []).length,
          first_variant_keys: p.variants && p.variants[0] ? Object.keys(p.variants[0]) : []
        }));
      } else {
        out.fourthwall_response = text.slice(0, 500);
      }
      const c = await fetch(`https://storefront-api.fourthwall.com/v1/collections?storefront_token=${encodeURIComponent(token)}`);
      const cj = await c.json().catch(() => null);
      out.collections = cj && cj.results ? cj.results.map(x => x.slug) : `status ${c.status}`;
    } catch (e) {
      out.error = 'Could not reach Fourthwall: ' + e.message;
    }
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json(out);
};
