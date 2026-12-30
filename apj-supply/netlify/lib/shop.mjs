// Shop rules: prices, delivery and checking what the owner types in.
// All money is in pence so there are no rounding mistakes.

export const DEFAULT_SETTINGS = {
  banner: "Free to browse. UK delivery only.",
  email: "",
  business: "",
  address: "",
  packagingGrams: 100,
  // Online prices looked up 30 Dec 2026. Check them and edit in the admin page.
  couriers: [
    { name: "Royal Mail Tracked 48", enabled: true, bands: [
      { maxGrams: 2000, pence: 375 }, { maxGrams: 10000, pence: 755 }, { maxGrams: 20000, pence: 1225 } ] },
    { name: "Evri Standard (drop-off)", enabled: true, bands: [
      { maxGrams: 1000, pence: 329 }, { maxGrams: 2000, pence: 479 }, { maxGrams: 5000, pence: 659 },
      { maxGrams: 10000, pence: 668 }, { maxGrams: 15000, pence: 1028 } ] },
    // Relay only covers some postcodes, so it starts switched off.
    { name: "Relay", enabled: false, bands: [{ maxGrams: 2000, pence: 299 }] },
  ],
};

const text = (v, max) => String(v ?? "").trim().slice(0, max);
const whole = (v) => (Number.isInteger(v) && v >= 0 ? v : null);

export function cleanProduct(input) {
  const name = text(input.name, 80);
  const pence = whole(input.pence);
  const grams = whole(input.grams);
  if (!name) throw new Error("Give the item a name.");
  if (pence === null || pence < 30) throw new Error("Price must be at least £0.30.");
  if (!grams) throw new Error("Enter the weight in grams.");
  const status = ["available", "soldout", "unavailable"].includes(input.status) ? input.status : "available";
  const wasPence = whole(input.wasPence);
  return {
    name, pence, grams, status,
    wasPence: wasPence && wasPence > pence ? wasPence : null,
    category: text(input.category, 30) || "Clothing",
    description: text(input.description, 600),
    sizes: (Array.isArray(input.sizes) ? input.sizes : []).map((s) => text(s, 12)).filter(Boolean).slice(0, 20),
    featured: Boolean(input.featured),
  };
}

export function cleanSettings(input) {
  const couriers = (Array.isArray(input.couriers) ? input.couriers : []).slice(0, 8).map((c) => ({
    name: text(c.name, 50),
    enabled: Boolean(c.enabled),
    bands: (Array.isArray(c.bands) ? c.bands : [])
      .filter((b) => whole(b.maxGrams) && whole(b.pence) !== null)
      .map((b) => ({ maxGrams: b.maxGrams, pence: b.pence }))
      .sort((a, b) => a.maxGrams - b.maxGrams),
  })).filter((c) => c.name && c.bands.length);
  return {
    banner: text(input.banner, 160),
    email: text(input.email, 100),
    business: text(input.business, 100),
    address: text(input.address, 200),
    packagingGrams: whole(input.packagingGrams) ?? 100,
    couriers,
  };
}

// Turns the customer's basket into priced lines, using only our saved prices.
export function priceBasket(basket, products) {
  if (!Array.isArray(basket) || !basket.length) throw new Error("Your basket is empty.");
  if (basket.length > 20) throw new Error("Too many different items in one order.");
  return basket.map(({ id, size, qty }) => {
    const p = products.find((x) => x.id === id);
    if (!p) throw new Error("An item in your basket no longer exists.");
    if (p.status !== "available") throw new Error(`${p.name} is not available right now.`);
    if (p.sizes.length && !p.sizes.includes(size)) throw new Error(`Pick a size for ${p.name} again.`);
    if (!Number.isInteger(qty) || qty < 1 || qty > 10) throw new Error("Quantity must be 1 to 10.");
    return { name: p.name, size: p.sizes.length ? size : "", qty, pence: p.pence, grams: p.grams };
  });
}

// Each courier that can carry this weight, cheapest first.
export function deliveryOptions(lines, settings) {
  const grams = lines.reduce((sum, l) => sum + l.grams * l.qty, settings.packagingGrams);
  return settings.couriers
    .filter((c) => c.enabled)
    .flatMap((c) => {
      const band = c.bands.find((b) => grams <= b.maxGrams);
      return band ? [{ name: c.name, pence: band.pence }] : [];
    })
    .sort((a, b) => a.pence - b.pence);
}

export function checkoutParams(lines, delivery, origin) {
  const p = new URLSearchParams({
    mode: "payment",
    success_url: `${origin}/thanks.html`,
    cancel_url: `${origin}/#basket`,
    "shipping_address_collection[allowed_countries][0]": "GB",
    "phone_number_collection[enabled]": "true",
    allow_promotion_codes: "true",
    "shipping_options[0][shipping_rate_data][type]": "fixed_amount",
    "shipping_options[0][shipping_rate_data][display_name]": delivery.name,
    "shipping_options[0][shipping_rate_data][fixed_amount][amount]": String(delivery.pence),
    "shipping_options[0][shipping_rate_data][fixed_amount][currency]": "gbp",
    "metadata[courier]": delivery.name,
  });
  lines.forEach((l, i) => {
    const label = l.size ? `${l.name} (${l.size})` : l.name;
    p.set(`line_items[${i}][quantity]`, String(l.qty));
    p.set(`line_items[${i}][price_data][currency]`, "gbp");
    p.set(`line_items[${i}][price_data][unit_amount]`, String(l.pence));
    p.set(`line_items[${i}][price_data][product_data][name]`, label);
    p.set(`metadata[item${i + 1}]`, `${l.qty} x ${label}`);
  });
  return p;
}
