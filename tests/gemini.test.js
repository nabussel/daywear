import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createGemini } from "../gemini.mjs";
test("Gemini requests are explicit, low cost, cached and capped", async () => {
  const dir = await mkdtemp(join(tmpdir(), "daywear-image-"));
  let secret = "",
    calls = 0;
  const api = createGemini({
    dir,
    keyEntry: () => ({
      getPassword: () => secret,
      setPassword: (x) => (secret = x),
    }),
    fetcher: async (_url, options) => {
      calls++;
      const body = JSON.parse(options.body);
      assert.equal(body.generationConfig.candidateCount, 1);
      assert.equal(body.generationConfig.imageConfig.imageSize, "1K");
      assert.equal(body.generationConfig.maxOutputTokens, 2048);
      return Response.json({
        candidates: [
          {
            content: {
              parts: [{ inlineData: { mimeType: "image/jpeg", data: "YQ==" } }],
            },
          },
        ],
      });
    },
  });
  const payload = { prompt: "sample", photo: "data:image/jpeg;base64,YQ==" };
  await api("image-status", {}, true);
  assert.equal(calls, 0);
  assert.ok((await api("image-generate", payload, true)).error);
  assert.ok(
    (await api("image-key", { key: "AIza" + "x".repeat(24) }, false)).error,
  );
  await api("image-key", { key: "AIza" + "x".repeat(24) }, true);
  assert.ok((await api("image-generate", payload, true)).image);
  assert.equal((await api("image-generate", payload, true)).cached, true);
  assert.equal(calls, 1);
  for (const prompt of ["second", "third"])
    await api("image-generate", { ...payload, prompt }, true);
  assert.match(
    (await api("image-generate", { ...payload, prompt: "fourth" }, true)).error,
    /allowance/,
  );
  assert.equal(calls, 3);
  assert.equal((await api("image-status", {}, true)).reserved, 0.3);
  const ledger = JSON.parse(
    await readFile(join(dir, "allowance.json"), "utf8"),
  );
  ledger.reserved = 1;
  ledger.days = {};
  await writeFile(join(dir, "allowance.json"), JSON.stringify(ledger));
  assert.match(
    (await api("image-generate", { ...payload, prompt: "fifth" }, true)).error,
    /allowance/,
  );
  assert.equal(calls, 3);
});
