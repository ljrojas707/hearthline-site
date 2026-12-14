# Hearthline storefront

The Hearthline website: a static site plus two small Vercel Functions that talk to the Fourthwall Storefront API.
Fourthwall makes, sells and ships the products; this site is the shop front. Customers browse and fill their bag here, and checkout opens on Fourthwall's hosted checkout.

## Files
- `index.html`: the whole site (home, a tab per volume, stories, sets)
- `store.js`: loads products from Fourthwall, fills in the set boxes with the real mockups and prices, runs the bag and checkout
- `api/fw.js`: proxy to `storefront-api.fourthwall.com` that adds your storefront token on the server
- `api/config.js`: tells the page your checkout domain and currency
- `art/`, `assets/`: set prints and logo files

## Deploy on Vercel
1. On vercel.com, choose **Add New → Project** and import `ljrojas707/hearthline-site`. Framework preset: **Other**. No build command is needed.
2. Add these environment variables:
   - `FW_STOREFRONT_TOKEN`: from Fourthwall **Settings → For developers → Storefront API** (starts with `ptkn_`)
   - `FW_CHECKOUT_DOMAIN`: your Fourthwall shop address, without `https://`, for example `hearthline-shop.fourthwall.com` (or your custom checkout domain)
   - `FW_CURRENCY` (optional, default `USD`)
   - `FW_COLLECTION` (optional, default `all`)
3. Deploy. Add your own domain under the project's **Domains** settings.

## How products are placed
`store.js` matches each Fourthwall product to its set and piece by name. A product appears in a set's box when its name contains the set name (Snáth, Dúchas, Solas, Bottega, Radici, Luce, Sashiko, Irori, Aizome, Maiandros/ΜΑΙΑΝΔΡΟΣ, Kentima/ΚΕΝΤΗΜΑ, Elia/ΕΛΙΑ, Luadh, Teallach, Fir-Chlis; accents are optional) and a garment word (hoodie; shirt or tee; pants or joggers).
Any product that doesn't match is listed in the browser console. To place it by hand, add its slug to `PIN` in `store.js`, for example `'snath-heavy-hoodie': 'vol-001/set-1/hoodie'`.
