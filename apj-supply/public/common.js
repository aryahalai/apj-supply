export const money = (pence) => "£" + (pence / 100).toFixed(2);

// Builds page elements safely: text is never treated as HTML.
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== false && c !== undefined));
  return node;
}

export async function api(path, options = {}) {
  const res = await fetch("/api/" + path, options);
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || "Something went wrong. Please try again.");
  return out;
}
