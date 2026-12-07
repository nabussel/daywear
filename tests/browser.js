import { chromium, webkit } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { types } from "../src/catalog.js";
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const url = server.resolvedUrls.local[0];
async function run(engine) {
  const browser = await engine.launch(
    engine === chromium
      ? { channel: process.env.CHROME_CHANNEL || "chrome" }
      : {},
  );
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 240));
  });
  const click = (selector) => page.locator(selector).first().click();
  const act = (name) => click('[data-act="' + name + '"]');
  const tab = (name) => click('nav [data-page="' + name + '"]');
  const wait = (text) =>
    page.getByText(text, { exact: false }).first().waitFor();
  const snap = async (name) => {
    if (process.env.SHOTS)
      await page.screenshot({
        path: process.env.SHOTS + "/" + engine.name() + name + ".png",
      });
  };
  const upload = async () => {
    await page
      .locator("#editor input[type=file]")
      .last()
      .setInputFiles("tests/shirt.jpg");
    await page.locator("#editor img").waitFor();
  };
  const save = () => click("#editor .wide");
  try {
    await page.goto(url);
    await wait("Start your closet");
    await act("add");
    await upload();
    await page
      .locator("#status")
      .filter({ hasText: /Suggested|unavailable/ })
      .waitFor({ timeout: 60000 });
    console.log(engine.name(), await page.locator("#status").textContent());
    assert.equal(await page.inputValue("[name=type]"), "T-shirt");
    assert.equal(await page.inputValue("[name=color]"), "White");
    const alternative = page.locator(".alternatives button").first();
    const tag = await alternative.textContent();
    await alternative.click();
    assert.equal(await page.inputValue("[name=type]"), tag);
    await page.selectOption("[name=type]", "T-shirt");
    await save();
    await wait("Saved to closet");
    await page.reload();
    await wait("White t-shirt");
    await tab("Closet");
    await click(".card");
    await act("edit");
    await page.fill("[name=name]", "Favorite tee");
    await save();
    await wait("Favorite tee");
    await act("settings");
    const download = page.waitForEvent("download");
    await act("export");
    const backup = JSON.parse(
      await fs.readFile(await (await download).path(), "utf8"),
    );
    assert.equal(backup.items.length, 1);
    await act("close");
    await click(".card");
    await act("delete");
    await act("confirm");
    await wait("Start your closet");
    await act("settings");
    const restore = (data) =>
      page.setInputFiles("#restore", {
        name: "test.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(data)),
      });
    await restore(backup);
    await click("#restoreStatus button");
    await wait("Favorite tee");
    await act("settings");
    await restore({ version: 1, items: [...backup.items, {}] });
    await wait("Invalid backup");
    await act("close");
    await wait("Favorite tee");
    await act("settings");
    const records = Array.from({ length: 99 }, (_, i) => ({
      ...backup.items[0],
      type: types[i % types.length],
      id: String(i).padStart(36, "0"),
      name: "Test " + i,
    }));
    await restore({ version: 1, items: records });
    await click("#restoreStatus button");
    await wait("100 items");
    assert.equal(await page.locator(".card").count(), 100);
    await tab("Today");
    await page.locator("article").first().waitFor();
    assert.equal(await page.locator("article").count(), 3);
    await snap("today");
    await click(".tile");
    await act("style");
    await page.locator("dialog article").first().waitFor();
    await act("close");
    await tab("Shop Check");
    await act("scan");
    await upload();
    await wait("Suggested white");
    await save();
    await wait("Skip");
    await snap("check");
    await act("discard");
    await tab("Ideas");
    await click("[data-idea]");
    await wait("Search online");
    await act("close");
    await tab("Today");
    await page.route("https://geocoding-api.open-meteo.com/**", (r) =>
      r.fulfill({
        json: {
          results: [
            { name: "Test City", country: "US", latitude: 40, longitude: -86 },
          ],
        },
      }),
    );
    await page.route("https://api.open-meteo.com/**", (r) =>
      r.fulfill({
        json: {
          daily: {
            temperature_2m_max: [58],
            temperature_2m_min: [40],
            precipitation_probability_max: [90],
          },
        },
      }),
    );
    await act("city");
    await page.fill("[name=query]", "Test");
    await click("#location button");
    await click("#results button");
    await wait("90% rain");
    await page.route("https://api.open-meteo.com/**", (r) =>
      r.fulfill({ status: 503 }),
    );
    await page.reload();
    await wait("Weather unavailable");
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 820 });
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "overflow at " + width,
      );
    }
    await snap("wide");
    assert.deepEqual(errors, []);
    console.log(engine.name(), "passed");
  } catch (e) {
    await snap("failure");
    console.log((await page.locator("body").innerText()).slice(-550));
    throw e;
  } finally {
    await browser.close();
  }
}
try {
  for (const engine of [chromium, webkit]) await run(engine);
} finally {
  server.httpServer.close();
}
