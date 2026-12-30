import { money, el, api } from "./common.js";

const $ = (id) => document.getElementById(id);
let products = [];
let category = "All";
let options = [];
let courier = "";
let quoteNumber = 0;
let basket = [];
try { basket = JSON.parse(localStorage.getItem("basket")) || []; } catch {}

const post = (body) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const LABELS = { soldout: "Sold out", unavailable: "Unavailable" };

function card(p) {
  const size = p.sizes.length ? el("select", {}, ...p.sizes.map((s) => el("option", { value: s }, s))) : null;
  if (size) size.setAttribute("aria-label", "Size");
  const buy = p.status === "available";
  return el("article", { className: "card" },
    p.image ? el("img", { src: "/api/image/" + p.image, alt: p.name, loading: "lazy" }) : el("div", { className: "noimg" }),
    buy ? null : el("span", { className: "tag" }, LABELS[p.status]),
    el("h3", {}, p.name),
    el("p", {}, p.description),
    el("div", {}, p.wasPence ? el("s", {}, money(p.wasPence)) : null, el("strong", {}, money(p.pence))),
    buy ? size : null,
    el("button", { disabled: !buy, onclick: () => add(p.id, size ? size.value : "") }, buy ? "Add to basket" : LABELS[p.status]));
}

function drawProducts() {
  const cats = ["All", ...new Set(products.map((p) => p.category))];
  $("chips").replaceChildren(...cats.map((c) =>
    el("button", { className: c === category ? "on" : "light", onclick: () => { category = c; drawProducts(); } }, c)));
  const shown = products.filter((p) => category === "All" || p.category === category);
  $("grid").replaceChildren(...(shown.length ? shown.map(card) : [el("p", {}, "New stock coming soon.")]));
  const best = products.filter((p) => p.featured);
  $("featured").hidden = !best.length;
  $("featured-grid").replaceChildren(...best.map(card));
}

function add(id, size) {
  const line = basket.find((l) => l.id === id && l.size === size);
  if (line) line.qty = Math.min(10, line.qty + 1);
  else basket.push({ id, size, qty: 1 });
  changed();
}

async function changed() {
  basket = basket.filter((l) => l.qty > 0 && products.some((p) => p.id === l.id && p.status === "available"));
  try { localStorage.setItem("basket", JSON.stringify(basket)); } catch {}
  $("count").textContent = basket.reduce((n, l) => n + l.qty, 0);
  $("lines").replaceChildren(...(basket.length ? basket.map((l) => {
    const p = products.find((x) => x.id === l.id);
    const step = (n) => () => { l.qty = Math.min(10, l.qty + n); changed(); };
    return el("div", { className: "row" },
      el("span", {}, p.name + (l.size ? ` (${l.size})` : "")),
      el("span", {},
        el("button", { className: "light", onclick: step(-1), ariaLabel: "One fewer" }, "−"), ` ${l.qty} `,
        el("button", { className: "light", onclick: step(1), ariaLabel: "One more" }, "+"),
        ` ${money(p.pence * l.qty)}`));
  }) : [el("p", {}, "Your basket is empty.")]));

  const mine = ++quoteNumber;
  options = [];
  $("error").textContent = "";
  drawDelivery();
  if (!basket.length) return;
  try {
    const out = await api("quote", post({ basket }));
    if (mine !== quoteNumber) return;
    options = out.options;
  } catch (err) {
    if (mine === quoteNumber) $("error").textContent = err.message;
  }
  drawDelivery();
}

function drawDelivery() {
  if (!options.some((o) => o.name === courier)) courier = options[0]?.name ?? "";
  const pick = el("select", { onchange: (e) => { courier = e.target.value; drawDelivery(); } },
    ...options.map((o) => el("option", { value: o.name }, `${o.name}: ${money(o.pence)}`)));
  pick.value = courier;
  $("delivery").replaceChildren(...(options.length ? [el("label", {}, "Delivery (UK only) ", pick)] : []));
  const goods = basket.reduce((sum, l) => sum + (products.find((p) => p.id === l.id)?.pence ?? 0) * l.qty, 0);
  const chosen = options.find((o) => o.name === courier);
  $("total").textContent = chosen ? `Total with delivery: ${money(goods + chosen.pence)}` : "";
  $("pay").disabled = !chosen;
}

$("pay").onclick = async () => {
  $("pay").disabled = true;
  try {
    location.href = (await api("checkout", post({ basket, courier }))).url;
  } catch (err) {
    $("error").textContent = err.message;
    $("error").scrollIntoView();
    $("pay").disabled = false;
  }
};

try {
  const shop = await api("shop");
  products = shop.products;
  $("banner").textContent = shop.settings.banner;
  drawProducts();
  changed();
} catch (err) {
  $("error").textContent = err.message;
}
