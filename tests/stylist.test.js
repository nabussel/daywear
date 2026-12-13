import { test } from "node:test";
import assert from "node:assert/strict";
import { suggest } from "../recommend.mjs";
const closet = ["T-shirt", "Jeans", "Chinos", "Shorts", "Light jacket"].map(
  (type) => ({ type }),
);
const looks = [1, 2, 3].map((i) => ({
  indices: [0, i, 4],
  reason: "Wear the jacket open.",
}));
function fixture(reply, slugs = ["gpt-6.2-astra", "gpt-6.1-sol"]) {
  return {
    listModels: async () => slugs.map((slug) => ({ slug, displayName: slug })),
    async streamResponse(options) {
      this.request = options;
      return {
        text: JSON.stringify({ answer: "Three options", looks, ...reply }),
        sources: [{ url: "https://shop.example/coat", title: "Coat" }],
      };
    },
  };
}
test("prefers Sol and keeps the selected piece, favorites and forecast", async () => {
  const client = fixture();
  const result = await suggest(client, {
    closet,
    anchor: 0,
    forecast: { high: 48 },
    favorites: [[0, 2]],
  });
  assert.equal(client.request.model, "gpt-6.1-sol");
  assert.equal(result.looks.length, 3);
  assert.deepEqual(JSON.parse(client.request.input).favorites, [[0, 2]]);
  assert.equal(JSON.parse(client.request.input).forecast.high, 48);
  assert.equal(client.request.search, false);
});
test("rejects duplicate looks, invalid indices and dropped anchors", async () => {
  for (const invalid of [
    [looks[0], looks[0], looks[1]],
    [...looks.slice(0, 2), { indices: [0, 99], reason: "bad" }],
    looks.slice(0, 2),
  ]) {
    await assert.rejects(suggest(fixture({ looks: invalid }), { closet }));
  }
  await assert.rejects(suggest(fixture(), { closet, anchor: 2 }));
});
test("never switches to an expensive model", async () => {
  const client = fixture({}, ["gpt-6.2-astra"]);
  assert.ok((await suggest(client, { closet })).error);
  assert.equal(client.request, undefined);
});
test("shopping keeps exact sourced products with three compatible looks", async () => {
  const product = {
    name: "Example white sneakers",
    type: "Sneakers",
    color: "White",
    reason: "Works across three bottoms",
    url: "https://shop.example/coat",
    looks,
  };
  const c = fixture({
    looks: [],
    products: [product, { ...product, url: "https://invented.example" }],
  });
  const result = await suggest(c, { task: "ideas", closet });
  assert.equal(c.request.search, true);
  assert.deepEqual(result.products, [product]);
  const invalid = fixture({
    looks: [],
    products: [{ ...product, looks: [looks[0], looks[0], looks[1]] }],
  });
  assert.deepEqual(
    (await suggest(invalid, { task: "ideas", closet })).products,
    [],
  );
});
test("AI blocks boots with sweats across daily and product looks", async () => {
  const athletic = [
    { type: "Sweatshirt" },
    { type: "Sweatpants" },
    { type: "Boots", color: "Brown" },
  ];
  const c = fixture({ looks: [{ indices: [0, 1, 2], reason: "bad" }] });
  await assert.rejects(suggest(c, { closet: athletic, history: [{}] }));
  const p = {
    name: "Brown boots",
    url: "https://shop.example/coat",
    type: "Boots",
    color: "Brown",
    reason: "bad",
    looks: [
      { indices: [0, 1], reason: "bad" },
      { indices: [0, 2], reason: "bad" },
      { indices: [0, 3], reason: "bad" },
    ],
  };
  const result = await suggest(fixture({ looks: [], products: [p] }), {
    task: "ideas",
    closet: [
      { type: "Sweatshirt" },
      ...Array.from({ length: 3 }, () => ({ type: "Sweatpants" })),
    ],
  });
  assert.deepEqual(result.products, []);
});
test("Shop Check uses only the photo and closet, with at most three matches and outfits", async () => {
  const c = fixture({
    candidateType: "Sweater", candidateColor: "Black",
    looks: [[-1, 1, 4], [-1, 2], [-1, 3], [-1, 1], [0, 1], [-1, 99]].map((indices) => ({
      title: "Outfit idea", indices, reason: "Use the sweater with these pieces.",
    })),
    similar: [0, 99, 1, 0, 2, 3],
  }, ["gpt-6.1-terra"]);
  const photo = "data:image/jpeg;base64,YQ==";
  const history = [{ question: "What about the jacket?" }];
  const result = await suggest(c, {
    closet,
    task: "shop",
    photo,
    history,
    forecast: { high: 100 },
    search: true,
  });
  assert.deepEqual(result.similar, [0, 1, 2]);
  assert.equal(result.looks.length, 3);
  assert.ok(result.looks.every((look) => look.indices.includes(-1)));
  assert.deepEqual(result.candidateDetails, { type: "Sweater", color: "Black" });
  assert.equal(result.answer, "");
  assert.equal(c.request.photo, photo);
  assert.equal(c.request.search, false);
  assert.equal(JSON.parse(c.request.input).forecast, null);
  assert.equal(c.request.model, "gpt-6.1-terra");
  const other = fixture();
  await suggest(other, { closet, photo, history });
  assert.deepEqual(JSON.parse(other.request.input).history, history);
  assert.equal(other.request.photo, undefined);
  const empty = await suggest(fixture({ similar: [], looks: [] }), { task: "shop", closet, photo });
  assert.deepEqual(empty.looks, []);
  assert.deepEqual(empty.similar, []);
});

test("shopping rejects previously seen products and applies category and feedback", async () => {
  const product = {
    name: "Court Low White",
    type: "Sneakers",
    color: "White",
    reason: "Works across three bottoms",
    url: "https://shop.example/coat",
    looks,
  };
  const rejected = {
    name: "Court Low",
    url: "https://www.shop.example/coat?variant=1",
    vote: "skip",
    note: "Find a slimmer white shoe",
  };
  const client = fixture({ looks: [], products: [product] });
  const result = await suggest(client, {
    task: "ideas",
    closet,
    department: "Shoes",
    replacement: true,
    shoppingFeedback: [rejected],
  });
  assert.deepEqual(result.products, []);
  assert.equal(
    JSON.parse(client.request.input).shoppingFeedback[0].note,
    rejected.note,
  );
  assert.deepEqual(
    (await suggest(client, { task: "ideas", closet, department: "Pants" }))
      .products,
    [],
  );
  assert.deepEqual(
    (
      await suggest(client, {
        task: "ideas",
        closet,
        department: "Shoes",
        previouslyShown: [product],
      })
    ).products,
    [],
  );
});
test("occasion mode keeps the anchor and drops the forecast", async () => {
  const client = fixture();
  await suggest(client, {
    closet,
    anchor: 0,
    mode: "occasion",
    forecast: { rain: 90 },
  });
  const context = JSON.parse(client.request.input);
  assert.equal(context.forecast, null);
  assert.equal(context.anchor, 0);
});
