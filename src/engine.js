import { styleIssue } from "./compatibility.js";
import { group, defaults } from "./catalog.js";
const neutrals = ["Black", "White", "Cream", "Gray", "Brown", "Navy", "Beige"];
const formal = ["Dress pants", "Blazer", "Dress shoes", "Loafers"];
const sporty = ["Running shoes", "Sweatpants", "Jersey", "Leggings"];
function match(a, b) {
  if (
    (formal.includes(a.type) && sporty.includes(b.type)) ||
    (formal.includes(b.type) && sporty.includes(a.type))
  )
    return -5;
  if (a.color === b.color) return 0;
  return [a, b].some((x) => neutrals.includes(x.color)) ? 1 : -1;
}
function rotation(id, day) {
  let hash = 5381;
  for (const c of day + id)
    hash = (Math.imul(hash, 33) ^ c.charCodeAt(0)) >>> 0;
  return (hash % 997) / 997;
}
export function outfits(
  items,
  weather = null,
  pin = null,
  day = new Date().toDateString(),
) {
  const anchor = group(pin?.type);
  const by = (g) =>
    anchor === g ? [pin] : items.filter((x) => group(x.type) === g);
  const cold = weather && weather.high < 56;
  const hot = weather && weather.high >= 80;
  const wet = weather && weather.rain >= 45;
  function score(x) {
    let n = rotation(x.id, day);
    if (wet && x.rain) n += 6;
    if (wet && x.type === "Sandals") n -= 6;
    if (hot) n += { Warm: -5, Light: 3, Medium: 0 }[x.weight];
    if (cold) n += { Warm: 3, Light: -4, Medium: 0 }[x.weight];
    return n;
  }
  const scores = new Map(
    [...items, ...(pin ? [pin] : [])].map((x) => [x, score(x)]),
  );
  const ranked = (g) => by(g).sort((a, b) => scores.get(b) - scores.get(a));
  const layers = ranked("Layers");
  const shoes = ranked("Shoes");
  const bottoms = by("Bottoms");
  const bases =
    group(pin?.type) === "One-piece"
      ? []
      : by("Tops").flatMap((t) => bottoms.map((b) => [t, b]));
  if (!["Tops", "Bottoms"].includes(group(pin?.type)))
    bases.push(...by("One-piece").map((x) => [x]));
  const results = [];
  for (const base of bases) {
    for (const shoe of shoes) {
      const pieces = [...base, shoe];
      const layer =
        anchor === "Layers" ||
        cold ||
        (wet && layers[0]?.rain) ||
        (weather?.low < 52 && !hot)
          ? layers[0]
          : null;
      if (layer) pieces.push(layer);
      if (anchor === "Accessories") pieces.push(pin);
      if (pin && !pieces.includes(pin)) continue;
      if (styleIssue(pieces)) continue;
      let value = pieces.reduce((s, x) => s + scores.get(x), 0);
      for (let i = 0; i < pieces.length; i++)
        for (let j = 0; j < i; j++) value += match(pieces[i], pieces[j]);
      const reasons = [];
      if (wet)
        reasons.push(
          pieces.some((x) => x.rain)
            ? "Rain-ready pieces for wet weather."
            : "Rain likely. Bring an umbrella.",
        );
      if (cold)
        reasons.push(
          layer
            ? "Layer up for the cold."
            : "Cold outside. Add a warm layer if available.",
        );
      else if (hot)
        reasons.push(
          pieces.some((x) => x.weight === "Light")
            ? "Light pieces for the heat."
            : "A warm day. Check the fabric weight.",
        );
      else if (layer && weather?.low < 52)
        reasons.push("A removable layer for cooler hours.");
      if (!reasons.length)
        reasons.push(
          pieces.some((x) => neutrals.includes(x.color))
            ? "Neutral tones tie the pieces together."
            : "A mix of colors from your closet.",
        );
      results.push({ pieces, value, reason: reasons.join(" ") });
    }
  }
  const chosen = [];
  while (chosen.length < 3 && results.length) {
    let best = -Infinity,
      index = 0;
    results.forEach((r, i) => {
      const overlap = Math.max(
        0,
        ...chosen.map(
          (c) => r.pieces.filter((x) => c.pieces.includes(x)).length,
        ),
      );
      const adjusted = r.value - 2 * overlap;
      if (adjusted > best) {
        index = i;
        best = adjusted;
      }
    });
    chosen.push(results.splice(index, 1)[0]);
  }
  return chosen;
}
export function check(items, x) {
  const similar = items
    .filter(
      (i) =>
        group(i.type) === group(x.type) &&
        (i.type === x.type || i.color === x.color),
    )
    .sort(
      (a, b) =>
        Number(b.type === x.type) * 2 +
        Number(b.color === x.color) -
        Number(a.type === x.type) * 2 -
        Number(a.color === x.color),
    );
  const looks = outfits(items, null, x);
  const duplicate = similar.find(
    (i) =>
      i.type === x.type &&
      i.color === x.color &&
      i.weight === x.weight &&
      i.rain === x.rain,
  );
  const verdict = duplicate
    ? "Skip"
    : looks.length >= 2
      ? "Consider buying"
      : "Unsure";
  const reason = duplicate
    ? "You already own " +
      duplicate.name +
      " with the same type, color, warmth and rain rating."
    : looks.length >= 2
      ? "It works in several outfits, with no close duplicate across all four tags."
      : "There are too few complete combinations to judge versatility.";
  return { similar, looks, verdict, reason };
}
export function ideas(items) {
  const options = [
    ["T-shirt", "White"],
    ["Jeans", "Blue"],
    ["Sneakers", "White"],
    ["Rain jacket", "Black"],
    ["Chinos", "Beige"],
    ["Boots", "Brown"],
    ["Sweater", "Gray"],
    ["Loafers", "Black"],
    ["Button-down shirt", "White"],
    ["Shorts", "Navy"],
    ["Cardigan", "Cream"],
    ["Belt", "Brown"],
  ];
  return options
    .map(([type, color]) => ({
      id: "idea",
      name: color + " " + type.toLowerCase(),
      type,
      color,
      ...defaults(type),
    }))
    .filter((x) => !items.some((y) => y.type === x.type && y.color === x.color))
    .map((x) => ({
      x,
      looks: outfits(items, null, x),
      owned: items.some((y) => y.type === x.type),
    }))
    .filter((i) => i.looks.length)
    .sort(
      (a, b) =>
        Number(a.owned) - Number(b.owned) || b.looks.length - a.looks.length,
    )
    .slice(0, 4);
}
