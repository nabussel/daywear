import { test } from "node:test";
import assert from "node:assert/strict";
import { combination, reusableFromCloset } from "../src/rotation.js";
import { suggest } from "../recommend.mjs";
const items = [
  { id: "a", type: "Sweater", weight: "Warm" },
  { id: "b", type: "Jeans", weight: "Medium" },
  { id: "c", type: "Rain jacket", rain: true },
];
const favorite = { key: "a,b,c", ids: ["a", "b", "c"], favorite: true };
test("saved options can only use complete, compatible combinations of owned pieces", () => {
  assert.equal(reusableFromCloset(favorite, items), true);
  assert.equal(reusableFromCloset(favorite, items.slice(0, 2)), true);
  assert.equal(reusableFromCloset(favorite, [items[0], items[2]]), false);
  assert.equal(reusableFromCloset({ ids: ["a", "c"] }, items), false);
});
test("one model call chooses both saved slots and fresh outfits", async () => {
  const closet = [...items, { id: "d", type: "Chinos" }, { id: "e", type: "Hoodie" }];
  const reusable = [
    { indices: [0, 1], favorite: true, later: false },
    { indices: [0, 3], favorite: true, later: true },
    { indices: [0, 1, 2], favorite: false, later: true },
  ];
  const previousSavedChoices = { favorite: 0, later: null };
  const excludedDislikes = [[0, 3], [0, 1, 2]];
  const outfitDislikes = [{ note: "The sweater and rain jacket look bulky together", pieces: [{ index: 0, ...items[0] }, { index: 1, ...items[1] }, { index: 2, ...items[2] }] }];
  const client = {
    listModels: async () => [{ slug: "gpt-6.1-sol" }],
    streamResponse: async ({ instructions, input }) => {
      const prompt = JSON.parse(input);
      assert.match(instructions, /On refresh, use alternatives/);
      assert.match(instructions, /It never disqualifies a saved choice/);
      assert.match(instructions, /Ignore freshOutfitFeedback entirely when choosing either saved slot/);
      assert.match(instructions, /either piece can still be used with other clothes/);
      assert.deepEqual(prompt.freshOutfitFeedback, { outfits: outfitDislikes, excludedExactOutfits: excludedDislikes });
      assert.deepEqual(prompt.reusable, reusable);
      assert.deepEqual(prompt.previousSavedChoices, previousSavedChoices);
      return { text: JSON.stringify({
        answer: "Today's rotation",
        savedChoices: {
          favorite: { index: 1, reason: "This suits the cooler afternoon." },
          later: { index: 2, reason: "The rain jacket suits the forecast." },
        },
        looks: [{ indices: [0, 1, 4], reason: "A different pairing without the rain jacket" }],
      }) };
    },
  };
  const result = await suggest(client, {
    mode: "weather", closet, forecast: { high: 47, rain: 65 }, reusable, previousSavedChoices,
    excludedCombinations: reusable.map((look) => look.indices),
    excludedDislikes, outfitDislikes,
  });
  assert.equal(result.savedChoices.favorite.index, 1);
  assert.equal(result.savedChoices.later.index, 2);
  assert.deepEqual(result.looks[0].indices, [0, 1, 4]);
});
test("an exact dislike blocks fresh Today looks only", async () => {
  const client = {
    listModels: async () => [{ slug: "gpt-6.1-sol" }],
    streamResponse: async (request) => {
      const input = JSON.parse(request.input);
      assert.equal(!!input.freshOutfitFeedback, input.mode === "weather");
      return { text: JSON.stringify({ answer: "Outfit", looks: [{ indices: [0, 1], reason: "A look" }] }) };
    },
  };
  const request = { closet: items, requestedCount: 1, excludedDislikes: [[1, 0]] };
  await assert.rejects(suggest(client, { ...request, mode: "weather" }), /Previously disliked outfit/);
  assert.equal((await suggest(client, { ...request, mode: "occasion" })).looks.length, 1);
});
test("history excludes exact sets regardless of wearing order", async () => {
  assert.equal(combination(["b", "a"]), combination(["a", "b"]));
  const client = {
    listModels: async () => [{ slug: "gpt-6.1-sol" }],
    streamResponse: async () => ({
      text: JSON.stringify({
        answer: "x",
        looks: [{ indices: [1, 0], reason: "x" }],
      }),
    }),
  };
  await assert.rejects(
    suggest(client, {
      task: "today",
      mode: "occasion",
      requestedCount: 1,
      closet: items,
      excludedCombinations: [[0, 1]],
    }),
    /Repeated prior outfit/,
  );
});
test("AI treats winter coats as a preference and saved outfits stay eligible", async () => {
  const closet = [...items, { id: "d", type: "Winter coat", weight: "Warm" }];
  const coatLook = { ...favorite, key: "a,b,d", ids: ["a", "b", "d"] };
  const mild = { high: 36, low: 21, rain: 0 };
  assert.equal(reusableFromCloset(coatLook, closet), true);
  const client = {
    listModels: async () => [{ slug: "gpt-6.1-sol" }],
    streamResponse: async ({ instructions, input }) => {
      assert.match(instructions, /A winter coat is still fine/);
      assert.match(instructions, /Honor an explicit request/);
      assert.equal(JSON.parse(input).anchor, 3);
      return {
        text: JSON.stringify({
          answer: "Here is a way to wear your coat.",
          looks: [{ indices: [0, 1, 3], reason: "Warm layer" }],
        }),
      };
    },
  };
  const anchored = await suggest(client, { mode: "weather", closet, forecast: mild, anchor: 3 });
  assert.deepEqual(anchored.looks.map((look) => look.indices), [[0, 1, 3]]);
});
