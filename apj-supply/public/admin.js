import { money, el, api } from "./common.js";

const $ = (id) => document.getElementById(id);
let password = "";
let editing = null;
let products = [];
try { password = sessionStorage.getItem("pw") || ""; } catch {}

const call = (path, method = "GET", body, type = "application/json") =>
  api(path, {
    method,
    headers: { "x-admin-password": password, "content-type": type },
    body: body && type === "application/json" ? JSON.stringify(body) : body,
  });

// Runs an action and shows any problem at the top of the page.
const safely = (fn) => async (event) => {
  event?.preventDefault();
  $("error").textContent = "";
  try { await fn(); } catch (err) { $("error").textContent = err.message; scrollTo(0, 0); }
};

// Makes phone photos small before uploading.
async function shrink(file) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
  const canvas = el("canvas", { width: Math.round(img.width * scale), height: Math.round(img.height * scale) });
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.82));
}

const pence = (v) => (v === "" ? null : Math.round(Number(v) * 100));

function drawItems() {
  $("items").replaceChildren(...products.map((p) => {
    const status = el("select", {},
      el("option", { value: "available" }, "Available"),
      el("option", { value: "soldout" }, "Sold out"),
      el("option", { value: "unavailable" }, "Unavailable"));
    status.value = p.status;
    status.onchange = safely(async () => { await call("product", "POST", { ...p, status: status.value }); await refresh(); });
    return el("div", { className: "row" },
      el("span", {}, `${p.name} · ${money(p.pence)}`),
      el("span", {}, status, " ",
        el("button", { className: "light", onclick: () => edit(p) }, "Edit"), " ",
        el("button", { className: "light", onclick: safely(async () => {
          if (!confirm(`Delete ${p.name} for good?`)) return;
          await call("product/" + p.id, "DELETE");
          await refresh();
        }) }, "Delete")));
  }));
}

function edit(p) {
  $("item").reset();
  editing = p;
  $("form-title").textContent = "Edit " + p.name;
  for (const k of ["name", "grams", "category", "description", "status"]) $(k).value = p[k];
  $("price").value = (p.pence / 100).toFixed(2);
  $("was").value = p.wasPence ? (p.wasPence / 100).toFixed(2) : "";
  $("sizes").value = p.sizes.join(", ");
  $("featured").checked = p.featured;
  $("item").scrollIntoView();
}

$("item").onreset = () => { editing = null; $("form-title").textContent = "Add an item"; };

$("item").onsubmit = safely(async () => {
  $("save").disabled = true;
  try {
    let image = editing?.image ?? null;
    const file = $("photo").files[0];
    if (file) image = (await call("image", "POST", await shrink(file), "image/jpeg")).image;
    await call("product", "POST", {
      id: editing?.id, image,
      name: $("name").value,
      pence: pence($("price").value),
      wasPence: pence($("was").value),
      grams: Number($("grams").value),
      sizes: $("sizes").value.split(","),
      category: $("category").value,
      description: $("description").value,
      status: $("status").value,
      featured: $("featured").checked,
    });
    $("item").reset();
    await refresh();
  } finally {
    $("save").disabled = false;
  }
});

function drawSettings(s) {
  for (const k of ["banner", "business", "address", "email"]) $(k).value = s[k];
  $("packaging").value = s.packagingGrams;
  const blank = { name: "", enabled: false, bands: [] };
  $("couriers").replaceChildren(...[...s.couriers, blank].map((c) =>
    el("fieldset", {},
      el("label", {}, "Courier name", el("input", { value: c.name, className: "c-name", placeholder: "Add another courier" })),
      el("label", {}, el("input", { type: "checkbox", checked: c.enabled, className: "c-on" }), " Offer this to customers"),
      el("label", {}, "Weight limits and prices",
        el("textarea", { rows: 4, className: "c-bands", value: c.bands.map((b) => `${b.maxGrams} = ${(b.pence / 100).toFixed(2)}`).join("\n") })))));
}

$("settings").onsubmit = safely(async () => {
  const couriers = [...$("couriers").children].map((box) => ({
    name: box.querySelector(".c-name").value,
    enabled: box.querySelector(".c-on").checked,
    bands: box.querySelector(".c-bands").value.split("\n").filter((l) => l.trim()).map((line) => {
      const m = line.match(/^\s*(\d+)\s*=\s*£?(\d+(\.\d{1,2})?)\s*$/);
      if (!m) throw new Error(`This delivery line isn't right: "${line}"`);
      return { maxGrams: Number(m[1]), pence: pence(m[2]) };
    }),
  }));
  const out = await call("settings", "POST", {
    banner: $("banner").value, business: $("business").value, address: $("address").value,
    email: $("email").value, packagingGrams: Number($("packaging").value), couriers,
  });
  drawSettings(out.settings);
  $("saved").textContent = "Saved";
});

$("load-orders").onclick = safely(async () => {
  const { orders } = await call("orders");
  $("orders").replaceChildren(...(orders.length ? orders.map((o) =>
    el("div", { className: "row" },
      el("div", {},
        el("strong", {}, `${new Date(o.date).toLocaleDateString("en-GB")} · ${money(o.total)} · ${o.courier}`),
        ...o.items.map((i) => el("div", {}, i)),
        el("div", {}, [o.name, ...o.address].join(", ")),
        el("div", {}, [o.email, o.phone].filter(Boolean).join(" · "))))) : [el("p", {}, "No paid orders yet.")]));
});

async function refresh() {
  const shop = await api("shop");
  products = shop.products;
  drawItems();
  return shop;
}

async function open() {
  await call("login", "POST");
  try { sessionStorage.setItem("pw", password); } catch {}
  $("login").hidden = true;
  $("admin").hidden = false;
  drawSettings((await refresh()).settings);
}

$("login").onsubmit = safely(async () => { password = $("password").value; await open(); });
if (password) safely(open)();
