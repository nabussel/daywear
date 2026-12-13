import { styleIssue, completeLook } from "./compatibility.js";
import { group } from "./catalog.js";
export function combination(ids) {
  return [...ids].sort().join(",");
}
export function reusableFromCloset(look, items) {
  const pieces = look.ids.map((id) => items.find((x) => x.id === id)).filter(Boolean);
  const missingPieces = pieces.length < look.ids.length;
  return !styleIssue(pieces) && completeLook(pieces, missingPieces && items.some((x) => group(x.type) === "Shoes"));
}
