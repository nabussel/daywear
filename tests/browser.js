import { chromium, webkit } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { types } from "../src/catalog.js";
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const url = server.resolvedUrls.local[0];
async function run(engine) {
  const browser = await engine.launch(
    engine === chromium && process.env.CHROME_CHANNEL
      ? { channel: process.env.CHROME_CHANNEL }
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
    const requests = [];
    await page.route("**/stylist/ask", async (route) => {
      const body = route.request().postDataJSON();
      requests.push(body);
      const indices = body.anchor ?? 0;
      const duplicate = body.occasion === "Test saved outfit duplicate";
      await route.fulfill({
        json: {
          model: "Test model",
          answer: "Test answer",
          savedChoices: body.mode === "weather" ? Object.fromEntries(
            ["favorite", "later"].map((kind) => {
              const index = body.reusable.findIndex((look) => look[kind]);
              return [kind, index < 0 ? null : { index, reason: "Chosen for today by the stylist." }];
            }),
          ) : undefined,
          candidateDetails: body.task === "shop" ? { type: "T-shirt", color: "White" } : undefined,
          looks: body.task === "shop" ? [{
            title: "Outfit with photographed piece",
            indices: [-1, 0, 5],
            reason: "An outfit made from the photographed item and closet pieces.",
          }] : duplicate ? [{
            title: "Retitled duplicate",
            indices: [...body.excludedCombinations[0]].reverse(),
            reason: "Same clothes in a different order.",
          }] : (body.requestedCount === 1 ? [1] : [1, 2, 3]).map((i) => ({
            title: "Look " + i,
            indices: [indices, i + 5 + requests.length * 3],
            reason: "Open jacket over a tee.",
          })),
          products:
            body.task === "ideas"
              ? [
                  {
                    name: body.replacement
                      ? "Alternate white sneaker"
                      : "Exact white sneaker model",
                    type: "Sneakers",
                    color: "White",
                    url: body.replacement
                      ? "https://example.com/alternative"
                      : "https://example.com/product",
                    reason: "Three combinations",
                    looks: [1, 2, 3].map((i) => ({
                      title: "Purchase look " + i,
                      indices: [0, i + 5],
                      reason: "Clean sneakers with these pieces.",
                    })),
                  },
                ]
              : [],
          similar: body.task === "shop" ? [0, 1, 2] : [],
          sources: [],
        },
      });
    });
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
    await tab("Closet");
    await wait("White t-shirt");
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
    await tab("Closet");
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
    assert.equal(requests.length, 0);
    assert.equal(await page.locator("article").count(), 0);
    assert.equal(await page.locator(".daily-reuse").count(), 0);
    assert.ok(await page.locator("#online").isChecked());
    await click("#compose button");
    await page.locator("article").first().waitFor();
    assert.equal(requests[0].search, true);
    await page.getByRole("button", { name: "Refresh outfit ideas" }).waitFor();
    assert.equal(await page.locator("article").count(), 3);
    await snap("today");
    await click(".heart");
    await page.locator("[data-later]").nth(1).click();
    await page.fill("#question", "Make look 2 warmer");
    await page.locator("#online").uncheck();
    await click("#compose button");
    await page.locator(".daily-fresh article").first().waitFor();
    await page.waitForFunction(
      () => JSON.parse(localStorage.getItem("dailyHistory")).length === 6,
    );
    assert.equal(requests[1].history.length, 1);
    assert.equal(requests[1].search, false);
    assert.ok(requests[1].excludedCombinations.length >= 3);
    assert.equal(requests[1].favorites.length, 1);
    assert.ok(!requests[1].photo);
    await click(".tile");
    await act("style");
    await page.locator("dialog article").first().waitFor();
    await act("close");
    await click(".tile");
    await act("anchor");
    await click("#compose button");
    await page.locator(".daily-fresh article").first().waitFor();
    assert.equal(requests.at(-1).anchor, 0);
    await click("[data-dislike-look]");
    await page.fill("#outfit-feedback textarea", "Too many bulky layers");
    await click("#outfit-feedback button");
    await wait("Dislike saved");
    await tab("Shop Check");
    const beforePhoto = requests.length;
    await act("scan");
    await page.setInputFiles("#shop-photo", "tests/shirt.jpg");
    await page.getByRole("img", { name: "Photographed garment" }).waitFor();
    assert.equal(requests.length, beforePhoto);
    assert.equal(await page.locator("#editor").count(), 0);
    assert.equal(await page.getByText("Unsure", { exact: true }).count(), 0);
    await act("keep");
    await page.locator("#editor [name=type]").waitFor();
    await act("close");
    await snap("check");
    await page.getByRole("button", { name: "Check similar pieces and outfit ideas" }).click();
    await page.getByRole("heading", { name: "Outfit with photographed piece" }).waitFor();
    assert.equal(requests.length, beforePhoto + 1);
    assert.equal(await page.locator("main .grid .card").count(), 3);
    assert.equal(await page.locator("main article").count(), 1);
    assert.match(requests.at(-1).photo, /^data:image\/jpeg/);
    assert.equal(requests.at(-1).forecast, null);
    assert.equal(requests.at(-1).candidate, undefined);
    assert.equal(requests.at(-1).history.length, 0);
    assert.equal(requests.at(-1).outfitDislikes, undefined);
    assert.equal(await page.locator("[data-later]").count(), 0);
    await page.getByRole("button", { name: "Check another" }).click();
    await page.setInputFiles("#shop-photo", "tests/shirt.jpg");
    await page.locator("dialog").waitFor({ state: "hidden" });
    await page.getByRole("img", { name: "Photographed garment" }).waitFor();
    assert.equal(await page.locator("#shop-results").count(), 0);
    assert.equal(requests.length, beforePhoto + 1);
    await act("discard");
    assert.equal(await page.getByRole("img", { name: "Photographed garment" }).count(), 0);
    await tab("Ideas");
    await click("#compose button");
    await wait("Test answer");
    assert.equal(requests.at(-1).task, "ideas");
    assert.equal(requests.at(-1).outfitDislikes, undefined);
    assert.equal(await page.locator(".product article").count(), 3);
    assert.equal(await page.locator(".product .suggested").count(), 3);
    assert.equal(await page.locator(".product .heart").count(), 0);
    assert.equal(await page.locator(".product article [data-dislike-look]").count(), 0);
    assert.equal(await page.locator(".product [data-like]").count(), 1);
    assert.equal(await page.locator(".product [data-skip]").count(), 1);
    assert.equal(
      await page.locator(".product h2 a").getAttribute("href"),
      "https://example.com/product",
    );
    await snap("shopping");
    await click("[data-like]");
    await wait("Added to your shopping cart");
    await act("shopping-cart");
    assert.equal(
      await page
        .getByRole("link", { name: "Exact white sneaker model" })
        .last()
        .getAttribute("href"),
      "https://example.com/product",
    );
    await page.getByRole("button", { name: "Remove from cart" }).click();
    await page.getByText("Like a product to keep its retailer link here.").waitFor();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("shownProducts")).length), 1);
    await act("close");
    await click("[data-like]");
    await click("[data-skip]");
    await page.fill("#feedback-note", "Keep white, find a narrower toe.");
    await click("#product-feedback button");
    await wait("Alternate white sneaker");
    const replacement = requests.at(-1);
    assert.equal(replacement.department, "Shoes");
    assert.equal(replacement.replacement, true);
    assert.equal(
      replacement.shoppingFeedback[0].note,
      "Keep white, find a narrower toe.",
    );
    assert.equal(
      replacement.previouslyShown[0].url,
      "https://example.com/product",
    );
    assert.equal(
      await page
        .locator('.product h2 a[href="https://example.com/product"]')
        .count(),
      0,
    );
    await page.reload();
    await tab("Ideas");
    await wait("Alternate white sneaker");
    const beforeDecline = requests.length;
    await click("[data-skip]");
    await page.fill("#feedback-note", "The soles are too tall.");
    await click('#product-feedback button[value="keep"]');
    assert.equal(requests.length, beforeDecline);
    assert.equal(await page.getByRole("button", { name: "Likes and skips" }).count(), 0);
    assert.equal(await page.locator(".product").count(), 0);
    assert.equal(await page.getByText("Suggestion skipped.", { exact: true }).count(), 0);
    assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem("shoppingFeedback")).some(
      (row) => row.vote === "skip" && row.url === "https://example.com/product" && row.note === "Keep white, find a narrower toe.",
    )));
    await act("shopping-cart");
    await page.getByText("Like a product to keep its retailer link here.").waitFor();
    await act("close");
    await act("search-closet");
    await page.fill("#closet-query", "Favorite tee");
    assert.equal(await page.locator(".picker-item").count(), 1);
    await act("close");
    await click('[data-department="Pants"]');
    assert.equal(await page.locator(".product").count(), 0);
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
            precipitation_probability_max: [10],
          },
        },
      }),
    );
    await act("city");
    await page.fill("[name=query]", "Test");
    await click("#location button");
    await click("#results button");
    await wait("10% rain");
    await page.evaluate(
      ({ top, jeans, chinos, coat }) => {
        const favorite = [top, jeans, coat].sort();
        const later = [top, chinos].sort();
        localStorage.setItem(
          "savedLooks",
          JSON.stringify([
            {
              id: "favorite",
              key: favorite.join(","),
              ids: favorite,
              title: "Weather favorite",
              reason: "A familiar look.",
              favorite: true,
            },
            {
              id: "later",
              key: later.join(","),
              ids: later,
              title: "Weather later",
              reason: "A saved alternative.",
              later: true,
              favorite: false,
            },
          ]),
        );
        const dislikes = JSON.parse(localStorage.getItem("outfitDislikes"));
        dislikes.push({ key: favorite.join(","), title: "Weather favorite", note: "A note on this saved look", pieces: [] });
        localStorage.setItem("outfitDislikes", JSON.stringify(dislikes));
      },
      {
        top: backup.items[0].id,
        jeans: records.find((x) => x.type === "Jeans").id,
        chinos: records.find((x) => x.type === "Chinos").id,
        coat: records.find((x) => x.type === "Winter coat").id,
      },
    );
    await page.reload();
    await wait("10% rain");
    await act("pick-anchor");
    await page.fill("#closet-query", "Favorite tee");
    await click(".picker-item");
    await page.fill("#question", "Wear this to class");
    await click("#compose button");
    await page.waitForFunction(
      () => JSON.parse(localStorage.getItem("dailyHistory")).length === 12,
    );
    assert.equal(requests.at(-1).forecast.rain, 10);
    assert.equal(requests.at(-1).reusable.length, 2);
    const disliked = requests.at(-1).outfitDislikes[0];
    assert.equal(disliked.note, "Too many bulky layers");
    assert.equal(disliked.pieces.length, 2);
    for (const piece of disliked.pieces) {
      assert.equal(piece.type, requests.at(-1).closet[piece.index].type);
      assert.ok(piece.name && piece.color && piece.weight && piece.details);
    }
    await page.locator(".daily-reuse article").filter({ hasText: "Weather favorite" }).getByRole("button", { name: "Undo dislike" }).click();
    assert.equal(await page.getByText("Chosen for today by the stylist.", { exact: true }).count(), 2);
    assert.equal(await page.locator(".daily-reuse article").count(), 2);
    await page.locator(".daily-reuse article").filter({ hasText: "Weather favorite" }).getByRole("button", {
      name: records.find((x) => x.type === "Winter coat").name,
      exact: true,
    }).waitFor();
    const favoriteBottoms = records.find((x) => x.type === "Jeans");
    await tab("Closet");
    await page.locator(".grid .card").getByText(favoriteBottoms.name, { exact: true }).click();
    await act("delete");
    await act("confirm");
    await wait("Item deleted from closet");
    await tab("Today");
    await page.getByText("These outfits need closet pieces", { exact: false }).waitFor();
    await act("settings");
    await restore({ version: 1, items: [favoriteBottoms] });
    await page.getByRole("button", { name: "Confirm import" }).click();
    await page.locator(".daily-reuse").getByRole("heading", { name: "Weather favorite" }).waitFor();
    assert.equal(await page.locator(".daily-reuse [data-later]").count(), 0);
    assert.equal(await page.locator(".daily-fresh [data-later]").count(), 3);
    assert.equal(await page.locator("main article").count(), 5);
    assert.ok(
      requests
        .at(-1)
        .excludedCombinations.filter((combination) =>
          combination.includes(requests.at(-1).anchor),
        ).length >= 2,
    );
    assert.equal(requests.at(-1).mode, "weather");
    await tab("Outfits");
    await click('[data-mode="occasion"]');
    assert.equal(await page.locator(".anchor").count(), 0);
    await act("pick-anchor");
    await page.fill("#closet-query", "Test 4");
    await click(".picker-item");
    await page.fill("#question", "Indoor wedding");
    await click("#compose button");
    await wait("Test answer");
    assert.equal(requests.at(-1).forecast, null);
    assert.equal(requests.at(-1).mode, "occasion");
    assert.equal(requests.at(-1).search, true);
    assert.equal(requests.at(-1).outfitDislikes, undefined);
    assert.equal(await page.locator("[data-later]").count(), 0);
    assert.notEqual(requests.at(-1).anchor, requests.at(-2).anchor);
    await click('[data-mode="created"]');
    await act("create-look");
    await page.fill("#closet-query", "Favorite tee");
    await click(".picker-item");
    await page.fill("#closet-query", "Test 4");
    await click(".picker-item");
    await page.fill('#save-outfit input[name="title"]', "Custom campus look");
    await page.fill('#save-outfit input[name="reason"]', "Sleeves rolled.");
    await click("#save-outfit button");
    await page.getByRole("heading", { name: "Custom campus look" }).waitFor();
    await click(".library [data-preview]");
    let imageRequests = 0;
    await page.route("**/stylist/image-generate", async (route) => {
      imageRequests++;
      const image = await fs.readFile("tests/shirt.jpg", "base64");
      await route.fulfill({
        json: { image: "data:image/jpeg;base64," + image },
      });
    });
    assert.equal(imageRequests, 0);
    await click("#gemini-generate");
    await page.locator(".library .outfit-preview").waitFor();
    assert.equal(imageRequests, 1);
    await click(".library [data-preview]");
    const downloaded = page.waitForEvent("download");
    await click("#reference-sheet");
    const reference = await downloaded;
    assert.equal(reference.suggestedFilename(), "daywear-outfit-reference.jpg");
    await page.setInputFiles("#preview-upload", "tests/shirt.jpg");
    await page.locator(".library .outfit-preview").waitFor();
    await act("settings");
    const outfitDownload = page.waitForEvent("download");
    await act("export");
    const archivePath = await (await outfitDownload).path();
    const archive = JSON.parse(await fs.readFile(archivePath, "utf8"));
    const campusExport = archive.outfits.find((look) => look.title === "Custom campus look");
    assert.ok(campusExport.created);
    assert.ok(archive.previews.some((preview) => preview.id === campusExport.key));
    assert.ok(archive.outfits.some((look) => look.title === "Weather favorite" && look.favorite));
    assert.ok(archive.outfits.some((look) => look.title === "Weather later" && look.later));
    await act("close");

    const secondDevice = await browser.newPage({ viewport: { width: 390, height: 844 } });
    try {
      await secondDevice.goto(url);
      await secondDevice.getByText("Start your closet", { exact: true }).waitFor();
      await secondDevice.getByRole("button", { name: "Settings" }).click();
      await secondDevice.getByRole("button", { name: "ChatGPT settings" }).waitFor();
      const importFile = (data) => secondDevice.locator("#restore").setInputFiles({
        name: "daywear-test.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(data)),
      });
      await importFile({ ...archive, previews: [{ ...archive.previews[0], photo: "not a photo" }] });
      await secondDevice.getByText("Invalid backup. Your closet is unchanged.").waitFor();
      assert.equal(await secondDevice.locator("#restoreStatus button").count(), 0);
      await importFile(archive);
      await secondDevice.getByRole("button", { name: "Confirm import" }).click();
      await secondDevice.getByText("Backup imported", { exact: true }).waitFor();
      await secondDevice.getByRole("button", { name: "Closet", exact: true }).click();
      assert.equal(await secondDevice.locator(".grid .card").count(), archive.items.length);
      await secondDevice.getByRole("button", { name: "Outfits", exact: true }).click();
      const restoredCampus = secondDevice.locator(".library article").filter({ hasText: "Custom campus look" });
      await restoredCampus.locator(".outfit-preview").waitFor();
      await secondDevice.locator('[data-mode="favorites"]').click();
      await secondDevice.getByRole("heading", { name: "Weather favorite", exact: true }).waitFor();
      await secondDevice.locator('[data-mode="later"]').click();
      await secondDevice.getByRole("heading", { name: "Weather later", exact: true }).waitFor();
    } finally {
      await secondDevice.close();
    }
    await tab("Today");

    await page.route("https://api.open-meteo.com/**", (r) =>
      r.fulfill({ status: 503 }),
    );
    await page.reload();
    await wait("Weather unavailable");
    await tab("Outfits");
    await click('[data-mode="created"]');
    assert.equal(await page.locator(".library article").count(), 3);
    for (const name of ["Weather favorite", "Weather later"]) {
      await page.locator(".library").getByRole("heading", { name, exact: true }).waitFor();
    }
    assert.equal(requests.length, 8);
    await page.getByRole("heading", { name: "Custom campus look" }).waitFor();
    await page.locator(".library .outfit-preview").waitFor();
    await click("[data-edit-look]");
    await page.fill('#save-outfit input[name="title"]', "Campus outfit edited");
    await page.fill("#closet-query", "Test 10");
    await click(".picker-item");
    await click("#save-outfit button");
    await page.getByRole("heading", { name: "Campus outfit edited" }).waitFor();
    const editedCampus = page.locator(".library article").filter({ hasText: "Campus outfit edited" });
    await editedCampus.getByRole("button", { name: "Test 10", exact: true }).click();
    assert.equal(await page.locator('dialog [data-act="delete"]').count(), 0);
    await page.getByRole("button", { name: "Remove from outfit" }).click();
    assert.equal(await page.locator("#look-count").textContent(), "2 selected");
    await click("#save-outfit button");
    assert.equal(await editedCampus.locator(".tile").count(), 2);
    await tab("Closet");
    await page.getByRole("button", { name: /^Test 10 / }).waitFor();
    await tab("Outfits");
    await click('[data-mode="created"]');
    await editedCampus.locator('[data-dislike-look]').click();
    await page.fill('#outfit-feedback textarea', "Too casual for this outfit");
    await click('#outfit-feedback button');
    await page.getByRole("button", { name: "Undo dislike" }).click();
    await editedCampus.getByRole("button", { name: "Dislike", exact: true }).waitFor();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("outfitDislikes")).length), 1);
    await snap("library");
    await click('[data-mode="favorites"]');
    assert.ok((await page.locator(".library article").count()) >= 1);
    const weatherFavorite = page.locator(".library article").filter({ hasText: "Weather favorite" });
    const coatName = records.find((x) => x.type === "Winter coat").name;
    await weatherFavorite.getByRole("button", { name: coatName, exact: true }).click();
    await page.getByRole("button", { name: "Remove from outfit" }).click();
    await click("#save-outfit button");
    assert.equal(await weatherFavorite.locator(".tile").count(), 2);
    assert.equal(await weatherFavorite.getByRole("button", { name: coatName, exact: true }).count(), 0);
    await weatherFavorite.locator('[data-save][aria-pressed="true"]').waitFor();
    await tab("Closet");
    await page.locator(".grid .card").filter({ hasText: coatName + "White · Winter coat" }).waitFor();
    await tab("Outfits");
    await click('[data-mode="later"]');
    assert.equal(await page.locator(".library article").count(), 1);
    assert.equal(await page.locator("[data-later]").count(), 0);
    await act("outfit-dislikes");
    await wait("Too many bulky layers");
    await page.getByRole("button", { name: "Undo dislike" }).click();
    await wait("Dislike an outfit to tell the stylist what to avoid.");
    await act("close");
    const history = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("dailyHistory")),
    );
    assert.ok(history.length >= 6);
    await page.clock.setFixedTime(new Date(Date.now() + 86400000));
    await tab("Today");
    assert.equal(await page.locator(".daily-fresh").count(), 0);
    await click("#compose button");
    await page.locator(".daily-fresh article").first().waitFor();
    assert.ok(requests.at(-1).excludedCombinations.length >= history.length);
    assert.deepEqual(requests.at(-1).outfitDislikes, []);
    assert.equal(requests.length, 9);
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
    await tab("Outfits");
    await click('[data-mode="occasion"]');
    await page.fill("#question", "Test saved outfit duplicate");
    await click("#compose button");
    await wait("This response repeated an outfit. Ask for another idea.");
    assert.equal(requests.at(-1).excludedCombinations.length, 3);
    assert.equal(await page.getByRole("heading", { name: "Retitled duplicate" }).count(), 0);
    await click('[data-mode="created"]');
    const campus = page.locator(".library article").filter({ hasText: "Campus outfit edited" });
    const initialCampus = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("savedLooks")).find((look) => look.title === "Campus outfit edited"),
    );
    await campus.locator("[data-save]").click();
    await click('[data-mode="later"]');
    const forLater = page.locator(".library article").filter({ hasText: "Weather later" });
    const favoriteLater = forLater.locator("[data-save]");
    await favoriteLater.click();
    const savedBeforeDelete = await page.evaluate(() => localStorage.getItem("savedLooks"));
    assert.deepEqual(JSON.parse(savedBeforeDelete).find((look) => look.key === initialCampus.key), { ...initialCampus, favorite: true });
    await tab("Closet");
    await page.locator(".grid .card").filter({ hasText: "Favorite tee" }).click();
    await act("delete");
    await act("close");
    assert.equal(await page.locator(".grid .card").count(), 100);
    await page.locator(".grid .card").filter({ hasText: "Favorite tee" }).click();
    await act("delete");
    await act("confirm");
    await wait("Item deleted from closet");
    assert.equal(await page.locator(".grid .card").count(), 99);
    assert.equal(await page.evaluate(() => localStorage.getItem("savedLooks")), savedBeforeDelete);
    await tab("Outfits");
    await click('[data-mode="later"]');
    await forLater.getByText("1 piece is missing from the closet.", { exact: false }).waitFor();
    await favoriteLater.click();
    assert.equal(await favoriteLater.getAttribute("aria-pressed", { timeout: 3000 }), "false");
    await favoriteLater.click();
    assert.equal(await favoriteLater.getAttribute("aria-pressed"), "true");
    assert.equal(await page.evaluate(() => localStorage.getItem("savedLooks")), savedBeforeDelete);
    await click('[data-mode="created"]');
    await campus.getByText("1 piece is missing from the closet.", { exact: false }).waitFor();
    assert.equal(await campus.locator("[data-preview]").count(), 0);
    await campus.getByRole("button", { name: "Edit outfit" }).click();
    await click("#save-outfit button");
    assert.equal(await campus.locator(".tile").count(), 1);
    await campus.getByRole("button", { name: "Remove from Created outfits" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove from Created outfits" }).click();
    assert.equal(await campus.count(), 1);
    assert.equal(await campus.locator("[data-remove-look]").count(), 0);
    await click('[data-mode="favorites"]');
    assert.equal(await campus.locator(".tile").count(), 1);
    await campus.locator('[data-save][aria-pressed="true"]').waitFor();
    const campusFavorite = campus.locator("[data-save]");
    await campusFavorite.click();
    assert.equal(await campusFavorite.getAttribute("aria-pressed"), "false");
    await campusFavorite.click();
    assert.equal(await campusFavorite.getAttribute("aria-pressed"), "true");
    await campusFavorite.click();
    await click('[data-mode="later"]');
    await click('[data-mode="favorites"]');
    assert.equal(await campus.count(), 0);
    await favoriteLater.click();
    assert.equal(await favoriteLater.getAttribute("aria-pressed"), "false");
    await tab("Closet");
    await tab("Outfits");
    assert.equal(await forLater.count(), 0);
    await click('[data-mode="later"]');
    assert.equal(await favoriteLater.getAttribute("aria-pressed"), "false");
    await tab("Shop Check");
    await act("scan");
    await page.setInputFiles("#shop-photo", "tests/shirt.jpg");
    await page.getByRole("img", { name: "Photographed garment" }).waitFor();
    await act("keep");
    await page.selectOption("#editor [name=type]", "T-shirt");
    await page.selectOption("#editor [name=color]", "White");
    await page.fill("#editor [name=name]", "Added from Shop Check");
    await save();
    await page.locator(".grid .card").getByText("Added from Shop Check", { exact: true }).waitFor();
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
