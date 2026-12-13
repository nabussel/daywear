import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, describe, test } from "node:test";
import { chromium, webkit } from "playwright";
import { preview } from "vite";
import { defaults } from "../src/catalog.js";

export const shirt = await readFile(new URL("shirt.jpg", import.meta.url));
const garmentPhoto = "data:image/jpeg;base64," + shirt.toString("base64");
export const fixtures = [
  "T-shirt",
  "Sweater",
  "Jeans",
  "Sneakers",
  "Light jacket",
].map((type, index) => ({
  id: (index + 1).toString(16).padStart(36, "0"),
  type,
  name: "Fixture " + type,
  color: "White",
  notes: "Synthetic wardrobe fixture",
  created: index,
  photo: garmentPhoto,
  ...defaults(type),
}));
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
export const url = server.resolvedUrls.local[0];
after(
  () =>
    new Promise((resolve, reject) => {
      server.httpServer.close((error) => (error ? reject(error) : resolve()));
    }),
);

export const tab = (page, name) =>
  page.locator("nav").getByRole("button", { name, exact: true }).click();
export const action = (page, label) =>
  page.getByRole("button", { name: label, exact: true });
export const text = (page, value) => page.getByText(value, { exact: true });
export const card = (page, item) =>
  page.locator(".grid .card").filter({ hasText: item.name });
export const upload = (page, selector, name, mimeType, buffer) =>
  page.locator(selector).setInputFiles({ name, mimeType, buffer });

export async function importFixture(page, items = fixtures) {
  await page.goto(url);
  await action(page, "Settings").click();
  await upload(
    page,
    "#restore",
    "wardrobe.json",
    "application/json",
    Buffer.from(JSON.stringify({ version: 1, items })),
  );
  await action(page, "Confirm import").click();
  await text(page, "Backup imported").waitFor();
}

export function runBrowserChecks(register) {
  for (const engine of [chromium, webkit]) {
    describe(engine.name(), () => {
      let browser;
      before(async () => {
        browser = await engine.launch(
          engine === chromium && process.env.CHROME_CHANNEL
            ? { channel: process.env.CHROME_CHANNEL }
            : {},
        );
      });
      after(() => browser?.close());

      function smoke(name, scenario) {
        test(name, { timeout: 20000 }, async () => {
          const context = await browser.newContext({
            viewport: { width: 320, height: 740 },
            hasTouch: true,
          });
          const page = await context.newPage();
          const errors = [];
          page.on("pageerror", (error) => errors.push(error.message));
          await context.route("**/stylist/**", (route) => route.abort());
          try {
            await scenario(page, context);
            assert.deepEqual(errors, []);
          } finally {
            await context.close();
          }
        });
      }

      register(smoke);
    });
  }
}
