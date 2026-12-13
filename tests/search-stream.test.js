import { test } from "node:test";
import assert from "node:assert/strict";
import { streamResponse } from "../node_modules/@siwc/local/dist/responses.js";
test("retains search evidence when completion event omits prior items", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      [
        {
          type: "response.output_item.done",
          item: {
            type: "web_search_call",
            action: {
              type: "search",
              sources: [{ url: "https://example.com/product" }],
            },
          },
        },
        { type: "response.output_text.delta", delta: "{}" },
        { type: "response.completed", response: { output: [] } },
      ]
        .map((x) => "data: " + JSON.stringify(x) + "\n\n")
        .join(""),
      { headers: { "Content-Type": "text/event-stream" } },
    );
  try {
    const r = await streamResponse(
      "fixture",
      { model: "gpt-6.1-sol", input: "test", search: true },
      new AbortController().signal,
    );
    assert.equal(r.sources[0].url, "https://example.com/product");
  } finally {
    globalThis.fetch = original;
  }
});
