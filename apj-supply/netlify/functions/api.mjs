import { getStore } from "@netlify/blobs";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { DEFAULT_SETTINGS, cleanProduct, cleanSettings, priceBasket, deliveryOptions, checkoutParams } from "../lib/shop.mjs";

export const config = { path: "/api/*" };

const json = (data, status = 200) => Response.json(data, { status, headers: { "cache-control": "no-store" } });
const data = () => getStore({ name: "shop", consistency: "strong" });
const images = () => getStore({ name: "images", consistency: "strong" });

// One saved entry per item, so two people adding items at once don't overwrite each other.
async function allProducts(store) {
  const { blobs } = await store.list({ prefix: "product/" });
  const list = await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })));
  return list.filter(Boolean).sort((a, b) => b.created - a.created);
}
const getSettings = async (store) => (await store.get("settings", { type: "json" })) ?? DEFAULT_SETTINGS;

function isOwner(req) {
  const real = process.env.ADMIN_PASSWORD ?? "";
  if (real.length < 10) return false;
  const hash = (s) => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(req.headers.get("x-admin-password") ?? ""), hash(real));
}

async function stripe(path, body) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Payments are not set up yet.");
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${key}` },
    body,
  });
  const out = await res.json();
  if (!res.ok) {
    console.error(out.error);
    throw new Error("The payment service refused the request. Please try again.");
  }
  return out;
}

export default async function handler(req) {
  const url = new URL(req.url);
  const [route, id] = url.pathname.replace(/^\/api\//, "").split("/");
  const method = req.method;
  try {
    const store = data();

    if (route === "shop" && method === "GET") {
      return json({ products: await allProducts(store), settings: await getSettings(store) });
    }

    if (route === "image" && method === "GET") {
      const img = await images().get(id, { type: "arrayBuffer" });
      if (!img) return new Response("Not found", { status: 404 });
      return new Response(img, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, immutable" } });
    }

    if ((route === "quote" || route === "checkout") && method === "POST") {
      const body = await req.json();
      const lines = priceBasket(body.basket, await allProducts(store));
      const options = deliveryOptions(lines, await getSettings(store));
      if (!options.length) throw new Error("This order is too heavy to send as one parcel. Please split it.");
      if (route === "quote") return json({ options });
      const delivery = options.find((o) => o.name === body.courier);
      if (!delivery) throw new Error("Please choose a delivery option again.");
      const session = await stripe("checkout/sessions", checkoutParams(lines, delivery, url.origin));
      return json({ url: session.url });
    }

    // Everything below is for the owner only.
    if (!isOwner(req)) return json({ error: "Wrong password." }, 401);

    if (route === "login") return json({ ok: true });

    if (route === "image" && method === "POST") {
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.length > 2_000_000) throw new Error("That photo could not be used.");
      const key = randomUUID();
      await images().set(key, bytes.buffer);
      return json({ image: key });
    }

    if (route === "product" && method === "POST") {
      const input = await req.json();
      const old = input.id ? await store.get(`product/${input.id}`, { type: "json" }) : null;
      if (input.id && !old) throw new Error("That item no longer exists.");
      const product = {
        ...cleanProduct(input),
        id: old?.id ?? randomUUID(),
        created: old?.created ?? Date.now(),
        image: /^[0-9a-f-]{36}$/.test(input.image ?? "") ? input.image : old?.image ?? null,
      };
      await store.setJSON(`product/${product.id}`, product);
      if (old?.image && old.image !== product.image) await images().delete(old.image);
      return json({ product });
    }

    if (route === "product" && method === "DELETE") {
      const old = await store.get(`product/${id}`, { type: "json" });
      if (old?.image) await images().delete(old.image);
      await store.delete(`product/${id}`);
      return json({ ok: true });
    }

    if (route === "settings" && method === "POST") {
      const settings = cleanSettings(await req.json());
      await store.setJSON("settings", settings);
      return json({ settings });
    }

    if (route === "orders" && method === "GET") {
      const list = await stripe("checkout/sessions?limit=100&status=complete");
      const orders = list.data.filter((s) => s.payment_status === "paid").map((s) => {
        const ship = s.collected_information?.shipping_details ?? s.shipping_details ?? {};
        return {
          date: s.created * 1000,
          total: s.amount_total,
          courier: s.metadata?.courier ?? "",
          items: Object.entries(s.metadata ?? {}).filter(([k]) => k.startsWith("item")).map(([, v]) => v),
          name: ship.name ?? s.customer_details?.name ?? "",
          address: Object.values({ ...ship.address, country: null, state: null }).filter(Boolean),
          email: s.customer_details?.email ?? "",
          phone: s.customer_details?.phone ?? "",
        };
      });
      return json({ orders });
    }

    return json({ error: "Not found" }, 404);
  } catch (err) {
    console.error(err);
    return json({ error: err.message }, 400);
  }
}
