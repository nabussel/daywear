import test from "node:test";
import assert from "node:assert/strict";
import { check, outfits, ideas } from "../src/engine.js";
import { defaults, types, group } from "../src/catalog.js";
import { validate } from "../src/db.js";
let serial = 0;
function item(type, color = "Black") {
  return {
    type,
    color,
    name: color + " " + type,
    id: String(serial++),
    ...defaults(type),
  };
}
const tee = item("T-shirt", "White"),
  sweater = item("Sweater"),
  jeans = item("Jeans"),
  shorts = item("Shorts"),
  boots = item("Rain boots"),
  sandals = item("Sandals"),
  coat = item("Winter coat");
const all = [tee, sweater, jeans, shorts, boots, sandals, coat];
const hot = { high: 90, low: 72, rain: 0 },
  cold = { high: 32, low: 21, rain: 0 },
  wet = { high: 68, low: 54, rain: 80 };
test("incomplete closets never invent items", () => {
  for (const a of [[], [tee], [tee, jeans]]) assert.deepEqual(outfits(a), []);
});
test("one possible look is shown once", () =>
  assert.equal(outfits([tee, jeans, boots]).length, 1));
test("one-piece garments can replace separates", () =>
  assert.equal(outfits([item("Dress"), boots]).length, 1));
test("three distinct looks with stable daily order", () => {
  const a = outfits(all, null, null, "Monday");
  assert.deepEqual(a, outfits(all, null, null, "Monday"));
  assert.equal(new Set(a.map((r) => r.pieces.map((x) => x.id).join())).size, 3);
  for (const r of a) assert.ok(r.pieces.every((i) => all.includes(i)));
});
test("warm layers and coverage in the cold", () => {
  for (const x of [coat, sweater, jeans])
    assert.ok(outfits(all, cold)[0].pieces.includes(x));
});
test("light pieces in heat", () => {
  for (const x of [tee, shorts, sandals])
    assert.ok(outfits(all, hot)[0].pieces.includes(x));
});
test("rain prioritizes waterproof footwear and jacket", () => {
  const jacket = item("Rain jacket");
  const results = outfits([...all, jacket], wet);
  assert.ok(results[0].pieces.includes(boots));
  for (const r of results) {
    assert.ok(!(r.pieces.includes(boots) && r.pieces.includes(shorts)));
    assert.ok(r.pieces.includes(jacket));
  }
});
test("all categories work as anchors", () => {
  for (const type of types) {
    const pin = item(type);
    const result = outfits(all, cold, pin);
    assert.ok(result.length, type);
    for (const { pieces } of result) {
      assert.ok(pieces.includes(pin));
      assert.equal(
        pieces.filter((x) => group(x.type) === group(type)).length,
        1,
      );
    }
  }
});
test("duplicate warns, new versatile option gets context, sparse evidence stays uncertain", () => {
  assert.equal(check(all, item("Jeans")).verdict, "Skip");
  assert.equal(check(all, item("Hoodie", "Blue")).verdict, "Consider buying");
  assert.equal(check([], item("Boots")).verdict, "Unsure");
});
test("ideas fill gaps and each claim has a corresponding look", () => {
  const options = ideas([tee, jeans]);
  assert.ok(options.length);
  for (const { x, looks } of options) {
    assert.equal(group(x.type), "Shoes");
    assert.ok(looks.every((l) => l.pieces.includes(x)));
  }
});
test("100 pieces generate three valid looks", () => {
  const items = Array.from({ length: 100 }, (_, i) =>
    item(types[i % types.length]),
  );
  assert.equal(outfits(items).length, 3);
});
test("invalid backup rejected before import", async () => {
  for (const data of [
    null,
    { version: 1, items: [] },
    { version: 1, items: [{}] },
  ])
    await assert.rejects(validate(data));
});

test("weather explanations describe only layers in the outfit", () => {
  const list = outfits(all, { low: 66, high: 72, rain: 0 });
  for (const r of list) {
    assert.ok(!r.pieces.includes(coat));
    assert.doesNotMatch(r.reason, /layer/i);
  }
});

test("quick picks exclude boots with athletic bottoms", () => {
  const sweats = item("Sweatpants"),
    brownBoots = item("Boots", "Brown"),
    sneakers = item("Sneakers");
  for (const look of outfits([tee, sweats, brownBoots, sneakers]))
    assert.ok(!look.pieces.includes(brownBoots));
  assert.deepEqual(outfits([tee, sweats, brownBoots]), []);
});
