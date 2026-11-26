// Saves the CarNext OLX shop's current cars to data/olx-snapshot.json.
// The website always shows live OLX data; this file is only a fallback so a build
// (Vercel or VPS) still succeeds if OLX is slow or rate-limits us at that moment.
//   node scripts/update-olx-snapshot.mjs
import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const API = "https://api.olx.ba"
const SHOP = process.env.OLX_SHOP_USERNAME || "CarNextSarajevo"
const CARS_CATEGORY_ID = 18
const OUT = fileURLToPath(new URL("../data/olx-snapshot.json", import.meta.url))

async function olx(path, attempt = 0) {
  const res = await fetch(`${API}${path}`, {
    headers: { Accept: "application/json", "User-Agent": "CarNext website (carnextsarajevo.com)" },
  })
  if ((res.status === 429 || res.status >= 500) && attempt < 3) {
    const wait = Number(res.headers.get("retry-after")) * 1000 || 2000 * 2 ** attempt
    await new Promise((r) => setTimeout(r, Math.min(wait, 65_000)))
    return olx(path, attempt + 1)
  }
  if (!res.ok) throw new Error(`OLX ${path} → ${res.status}`)
  return res.json()
}

const first = await olx(`/users/${SHOP}/listings?page=1`)
const pages = [first]
for (let p = 2; p <= first.meta.last_page; p++) pages.push(await olx(`/users/${SHOP}/listings?page=${p}`))

const items = pages
  .flatMap((p) => p.data)
  .filter((l) => l.category_id === CARS_CATEGORY_ID && l.status === "active" && l.visible && l.available)

const listings = []
for (const item of items) {
  const d = await olx(`/listings/${item.id}`)
  listings.push({
    id: d.id,
    // From the list (same as the live site uses): title, price, discount, renewal date
    title: item.title,
    price: item.price,
    has_discount: item.has_discount,
    date: item.date,
    status: d.status,
    visible: d.visible,
    available: d.available,
    category_id: d.category_id,
    images: d.images ?? [],
    attributes: (d.attributes ?? []).map(({ attr_code, name, type, value, group_name }) => ({ attr_code, name, type, value, group_name })),
    brand: d.brand ? { name: d.brand.name } : null,
    model: d.model ? { name: d.model.name } : null,
    created_at: d.created_at,
    additional: { created_at: d.additional?.created_at },
  })
}

const snapshot = { shop: SHOP, fetchedAt: new Date().toISOString(), count: listings.length, listings }
writeFileSync(OUT, JSON.stringify(snapshot, null, 1) + "\n")
console.log(`Saved ${listings.length} cars from OLX shop ${SHOP} to data/olx-snapshot.json`)
