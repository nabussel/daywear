import { group } from "./catalog.js";
export function styleIssue(pieces) {
  const athletic = pieces.some((x) =>
    ["Sweatpants", "Leggings"].includes(x.type),
  );
  const boots = pieces.some((x) => ["Boots", "Rain boots"].includes(x.type));
  const dressy = pieces.some((x) =>
    ["Blazer", "Dress shoes", "Loafers"].includes(x.type),
  );
  if (athletic && (boots || dressy))
    return "Pair athletic bottoms with sneakers, or switch to jeans or chinos for boots and dress shoes.";
  if (boots && pieces.some((x) => ["Shorts"].includes(x.type)))
    return "Use long pants with boots.";
  if (
    pieces.some((x) => x.type === "Dress pants") &&
    pieces.some((x) => ["Running shoes", "Jersey"].includes(x.type))
  )
    return "Keep tailored pants with understated casual or smart shoes.";
  if (pieces.filter((x) => x.type === "Hoodie").length > 1)
    return "Use one hooded layer.";
  if (pieces.filter((x) => group(x.type) === "Bottoms").length > 1)
    return "Choose one pair of bottoms.";
  return null;
}
export function completeLook(pieces, needsShoes) {
  const groups = pieces.map((x) => group(x.type));
  return (
    (groups.includes("One-piece") ||
      (groups.includes("Tops") && groups.includes("Bottoms"))) &&
    (!needsShoes || groups.includes("Shoes"))
  );
}
