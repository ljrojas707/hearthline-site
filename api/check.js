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
      if (d && Array.isArray(d.results) && req.query.detail) {
        // One product of each garment type, with its description and variant details
        const seen = new Set();
        out.details = d.results.filter(p => {
          const k = p.name.replace(/^.*?(box hoodie|premium tee|box tee|hoodie|tee|pants).*$/i, '$1').toLowerCase();
          if (seen.has(k)) return false; seen.add(k); return true;
        }).map(p => ({
          name: p.name,
          description: String(p.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1500),
          other_fields: Object.keys(p),
          additionalInformation: p.additionalInformation,
          sizeGuide: p.sizeGuide,
          variants: (p.variants || []).map(v => ({ name: v.name, attributes: v.attributes, weight: v.weight, dimensions: v.dimensions }))
        }));
        res.setHeader('Cache-Control', 'no-store');
        return res.json(out.details);
      }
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
