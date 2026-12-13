import { group } from "./catalog.js";
export const departments = [
  "Shoes",
  "Shirts",
  "Pants",
  "Sweatshirts",
  "Outerwear",
  "Accessories",
];

export function departmentOf(type) {
  if (["Sweater", "Sweatshirt", "Hoodie"].includes(type)) return "Sweatshirts";
  return (
    { Tops: "Shirts", Bottoms: "Pants", Layers: "Outerwear" }[group(type)] ??
    group(type)
  );
}

export function productIdentity(product) {
  const name = String(product.name ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  let page = "";
  try {
    const url = new URL(product.url);
    page =
      url.hostname.toLowerCase().replace(/^www\./, "") +
      url.pathname.toLowerCase().replace(/\/$/, "");
  } catch {}
  return { name, page };
}

export function sameProduct(a, b) {
  const left = productIdentity(a),
    right = productIdentity(b);
  return Boolean(
    (left.page && left.page === right.page) ||
    (left.name && left.name === right.name),
  );
}
