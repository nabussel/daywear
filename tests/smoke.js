import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  action,
  card,
  fixtures,
  importFixture,
  runBrowserChecks,
  shirt,
  tab,
  text,
  upload,
  url,
} from "./browser-fixtures.js";

runBrowserChecks((smoke) => {
  smoke(
    "the public sample closet imports and supplies Quick picks without signing in",
    async (page) => {
      const sample = await readFile(
        new URL("../sample-closet.json", import.meta.url),
      );
      const { items } = JSON.parse(sample);
      assert.equal(new Set(items.map((item) => item.photo)).size, 6);
      await page.goto(url);
      await action(page, "Settings").click();
      await upload(
        page,
        "#restore",
        "sample-closet.json",
        "application/json",
        sample,
      );
      await action(page, "Confirm import").click();
      await text(page, "Backup imported").waitFor();
      await tab(page, "Closet");
      assert.equal(await page.locator(".grid .card").count(), 6);
      await card(
        page,
        items.find((item) => item.type === "Jeans"),
      ).click();
      await action(page, "Quick picks").click();
      const looks = page.getByRole("dialog").locator("article");
      await looks.first().waitFor();
      for (const look of await looks.all()) {
        assert.equal(
          await look
            .getByRole("button", { name: "Straight blue jeans", exact: true })
            .count(),
          1,
        );
      }
      await action(page, "Close").click();
      await tab(page, "Outfits");
      await page.locator('[data-mode="favorites"]').click();
      await page
        .getByRole("heading", { name: "Navy knit and denim" })
        .waitFor();
      await page.locator('[data-mode="later"]').click();
      await page
        .getByRole("heading", { name: "Olive layer and charcoal chinos" })
        .waitFor();
    },
  );
  smoke(
    "first launch opens all five views at 320 px and makes no stylist request",
    async (page) => {
      let calls = 0;
      page.on("request", (request) => {
        if (request.url().includes("/stylist/")) calls++;
      });
      await page.goto(url);
      await text(page, "Start your closet").waitFor();
      for (const name of [
        "Closet",
        "Today",
        "Outfits",
        "Shop Check",
        "Ideas",
      ]) {
        await tab(page, name);
        assert.equal(await page.locator("main h1").count(), 1);
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
          name,
        );
      }
      await action(page, "Shopping cart").click();
      await page.getByRole("dialog", { name: "Shopping cart" }).waitFor();
      await text(
        page,
        "Like a product to keep its retailer link here.",
      ).waitFor();
      assert.equal(calls, 0);
    },
  );

  smoke(
    "Today can retry a lost connection and retains a successful batch on reload",
    async (page) => {
      await importFixture(page);
      let calls = 0;
      await page.route("**/stylist/ask", async (route) => {
        if (++calls === 1) return route.abort();
        const { closet } = route.request().postDataJSON();
        const indices = ["T-shirt", "Jeans", "Sneakers"].map((type) =>
          closet.findIndex((piece) => piece.type === type),
        );
        assert.ok(indices.every((index) => index >= 0));
        await route.fulfill({
          json: {
            answer: "One fresh outfit",
            looks: [
              {
                title: "Retry outfit",
                indices,
                reason: "Wear the tee with jeans and sneakers.",
              },
            ],
            products: [],
            similar: [],
            sources: [],
          },
        });
      });
      await tab(page, "Today");
      assert.equal(calls, 0);
      await action(page, "Get today’s outfits").click();
      await text(
        page,
        "Cannot reach the stylist. Check your Mac connection.",
      ).waitFor();
      await action(page, "Get today’s outfits").click();
      await page.getByRole("heading", { name: "Retry outfit" }).waitFor();
      await page.reload();
      await page.getByRole("heading", { name: "Retry outfit" }).waitFor();
      assert.equal(calls, 2);
    },
  );

  smoke(
    "Quick picks can style a closet piece while the stylist is offline",
    async (page) => {
      let calls = 0;
      page.on("request", (request) => {
        if (request.url().includes("/stylist/")) calls++;
      });
      await importFixture(page);
      await tab(page, "Closet");
      const jeans = fixtures.find((item) => item.type === "Jeans");
      await card(page, jeans).click();
      await action(page, "Quick picks").click();
      const looks = page.getByRole("dialog").locator("article");
      await looks.first().waitFor();
      assert.ok((await looks.count()) <= 3);
      for (const look of await looks.all()) {
        assert.equal(
          await look
            .getByRole("button", { name: jeans.name, exact: true })
            .count(),
          1,
        );
      }
      assert.equal(calls, 0);
    },
  );

  smoke(
    "Shop Check explains zero results and discards the photo without saving it",
    async (page) => {
      await importFixture(page);
      let calls = 0;
      await page.route("**/stylist/ask", async (route) => {
        calls++;
        const body = route.request().postDataJSON();
        assert.equal(body.task, "shop");
        assert.equal(body.forecast, null);
        assert.ok(body.photo.startsWith("data:image/jpeg;base64,"));
        await route.fulfill({
          json: {
            answer: "",
            looks: [],
            similar: [],
            products: [],
            sources: [],
          },
        });
      });
      await tab(page, "Shop Check");
      await action(page, "Check an item").click();
      await upload(page, "#shop-photo", "shirt.jpg", "image/jpeg", shirt);
      await page.getByRole("img", { name: "Photographed garment" }).waitFor();
      assert.equal(calls, 0);
      await action(page, "Check similar pieces and outfit ideas").click();
      await text(page, "No similar pieces found.").waitFor();
      await text(page, "No outfit ideas found.").waitFor();
      assert.equal(calls, 1);
      await action(page, "Discard").click();
      await action(page, "Check an item").waitFor();
      await tab(page, "Closet");
      assert.equal(await page.locator(".grid .card").count(), fixtures.length);
    },
  );

  smoke(
    "a stale editor cannot recreate a garment deleted in another tab",
    async (page, context) => {
      const item = fixtures[0];
      await importFixture(page, [item]);
      await tab(page, "Closet");
      await card(page, item).click();
      await action(page, "Edit closet item").click();
      await page.locator("#editor [name=name]").fill("Stale edit");

      const second = await context.newPage();
      await second.goto(url);
      await tab(second, "Closet");
      await card(second, item).click();
      await action(second, "Delete from closet").click();
      await action(second, "Delete from closet").click();
      await text(second, "Item deleted from closet").waitFor();

      await action(page, "Save item").click();
      await text(
        page,
        "This item was deleted while you were editing it.",
      ).waitFor();
      await page.reload();
      await tab(page, "Closet");
      await text(page, "Start your closet").waitFor();
      assert.equal(await page.locator(".grid .card").count(), 0);
    },
  );

  smoke(
    "phone settings can pair an empty closet and keep the connection after reload",
    async (page) => {
      const device = "test-paired-device";
      let pairingRequests = 0;
      await page.route("**/stylist/status", async (route) => {
        const paired = route.request().headers()["x-daywear"] === device;
        await route.fulfill({
          json: paired
            ? { connected: true, sharing: true, local: false }
            : { pair: true },
        });
      });
      await page.route("**/stylist/pair", async (route) => {
        pairingRequests++;
        assert.deepEqual(route.request().postDataJSON(), { code: "123456" });
        await route.fulfill({ json: { device } });
      });
      await page.goto(url);
      const openStylist = async () => {
        await action(page, "Settings").click();
        await action(page, "ChatGPT settings").click();
      };
      await openStylist();
      await page.getByRole("textbox", { name: "Pairing code" }).fill("123456");
      await action(page, "Pair device").click();
      await text(
        page,
        "Use Today, Shop Check or Ideas to start a conversation.",
      ).waitFor();
      await page.reload();
      await openStylist();
      await text(
        page,
        "Use Today, Shop Check or Ideas to start a conversation.",
      ).waitFor();
      assert.equal(pairingRequests, 1);
    },
  );
});
