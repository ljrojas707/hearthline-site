// Public settings the page needs: where checkout lives and which currency to use.
module.exports = function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=300');
  res.json({
    checkout: (process.env.FW_CHECKOUT_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/+$/, ''),
    currency: process.env.FW_CURRENCY || 'USD',
    collection: process.env.FW_COLLECTION || 'all'
  });
};
