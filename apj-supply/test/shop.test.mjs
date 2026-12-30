import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, cleanProduct, priceBasket, deliveryOptions, checkoutParams } from "../netlify/lib/shop.mjs";

const coat = { id: "a", ...cleanProduct({ name: "Coat", pence: 2500, grams: 900, sizes: ["M"] }) };

test("delivery price follows parcel weight", () => {
  const price = (qty) => deliveryOptions(priceBasket([{ id: "a", size: "M", qty }], [coat]), DEFAULT_SETTINGS);
  assert.deepEqual(price(1)[0], { name: "Evri Standard (drop-off)", pence: 329 }); // 1000g
  assert.deepEqual(price(2)[0], { name: "Royal Mail Tracked 48", pence: 375 });    // 1900g
  assert.equal(price(3)[0].pence, 659);                                            // 2800g
});

test("sold out and made-up items are refused", () => {
  assert.throws(() => priceBasket([{ id: "a", size: "M", qty: 1 }], [{ ...coat, status: "soldout" }]));
  assert.throws(() => priceBasket([{ id: "zz", qty: 1 }], [coat]));
  assert.throws(() => priceBasket([{ id: "a", size: "M", qty: -1 }], [coat]));
});

test("checkout charges our price plus delivery, UK only", () => {
  const lines = priceBasket([{ id: "a", size: "M", qty: 1, pence: 1 }], [coat]);
  const p = checkoutParams(lines, { name: "X", pence: 375 }, "https://example.test");
  assert.equal(p.get("line_items[0][price_data][unit_amount]"), "2500");
  assert.equal(p.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]"), "375");
  assert.equal(p.get("shipping_address_collection[allowed_countries][0]"), "GB");
});
