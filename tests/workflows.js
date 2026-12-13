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

const lookup = Object.fromEntries(fixtures.map((item) => [item.type, item]));
const closeDialog = (page) => action(page, "Close").click();
const chooseMode = (page, mode) =>
  page.locator('[data-mode="' + mode + '"]').click();
const pick = (page, type) =>
  page.locator('.picker-item[value="' + lookup[type].id + '"]').click();
const selectDepartments = (page, name) =>
  page.locator('[data-department="' + name + '"]').click();
const emptyResult = {
  answer: "",
  looks: [],
  products: [],
  sources: [],
  similar: [],
};
const forecastData = {
  daily: {
    temperature_2m_min: [31],
    temperature_2m_max: [49],
    precipitation_probability_max: [24],
  },
};
const schoolCity = { name: "Test Campus", latitude: 40, longitude: -86 };

async function enterPhoto(page, filename = "shirt.jpg", buffer = shirt) {
  await tab(page, "Shop Check");
  await action(page, "Check an item").click();
  await upload(page, "#shop-photo", filename, "image/jpeg", buffer);
}

async function backupDialog(page, archive) {
  await action(page, "Settings").click();
  await upload(
    page,
    "#restore",
    "wardrobe.json",
    "application/json",
    Buffer.from(JSON.stringify(archive)),
  );
  await action(page, "Confirm import").waitFor();
}

function savedLook(title, types, flags = { created: true }) {
  const ids = types.map((type) => lookup[type].id);
  return {
    title,
    key: [...ids].sort().join(","),
    ids,
    reason: "Fixture styling notes",
    created: false,
    favorite: false,
    later: false,
    ...flags,
  };
}

async function restoreLooks(page, outfits, items = fixtures) {
  await page.goto(url);
  await backupDialog(page, { version: 1, items, outfits });
  await action(page, "Confirm import").click();
  await text(page, "Backup imported").waitFor();
}

function idea(name, url, closet) {
  const indices = ["T-shirt", "Jeans", "Sneakers"].map((type) =>
    closet.findIndex((item) => item.type === type),
  );
  return {
    name,
    url,
    type: "Light jacket",
    color: "Black",
    reason: "A useful extra layer.",
    looks: [
      { title: name + " outfit", indices, reason: "Wear the jacket open." },
    ],
  };
}

runBrowserChecks((check) => {
  check(
    "Closet filters show only the selected garment category and recover from an empty filter",
    async (page) => {
      await importFixture(page);
      await tab(page, "Closet");
      await page.locator('[data-filter="Tops"]').click();
      assert.equal(await page.locator(".grid .card").count(), 2);
      assert.equal(await card(page, lookup["Jeans"]).count(), 0);
      await page.locator('[data-filter="Accessories"]').click();
      await page.getByText("No items here yet.", { exact: false }).waitFor();
      await page.locator('[data-filter="All"]').click();
      assert.equal(await page.locator(".grid .card").count(), fixtures.length);
    },
  );

  check(
    "Closet search combines terms, ignores case and opens the matching card from Ideas",
    async (page) => {
      await importFixture(page);
      await tab(page, "Ideas");
      await action(page, "Search closet").click();
      await page.locator("#closet-query").fill("missing jacket");
      await text(page, "No matching clothes.").waitFor();
      await page.locator("#closet-query").fill("  WHITE   lightweight ");
      await text(page, "No matching clothes.").waitFor();
      await page.locator("#closet-query").fill("WHITE   light jacket");
      assert.equal(await page.locator(".picker-item").count(), 1);
      await pick(page, "Light jacket");
      await page
        .getByRole("dialog", { name: lookup["Light jacket"].name })
        .waitFor();
    },
  );

  check(
    "Add item requires a photo before saving and leaves an empty closet unchanged",
    async (page) => {
      await page.goto(url);
      await action(page, "Add item").click();
      await page.locator("[name=type]").selectOption("T-shirt");
      await page.locator("[name=color]").selectOption("White");
      await action(page, "Save item").click();
      await text(page, "Choose a photo first.").waitFor();
      await closeDialog(page);
      await tab(page, "Closet");
      await text(page, "0 items").waitFor();
    },
  );

  check(
    "the garment editor recovers from a corrupt image and saves a valid replacement",
    async (page) => {
      await page.goto(url);
      await action(page, "Add item").click();
      await upload(
        page,
        "#item-photo",
        "broken.jpg",
        "image/jpeg",
        Buffer.from("not a photo"),
      );
      await text(
        page,
        "Could not open that photo. Try a JPEG or PNG.",
      ).waitFor();
      await page.locator("[name=type]").selectOption("T-shirt");
      await page.locator("[name=color]").selectOption("White");
      await upload(page, "#item-photo", "shirt.jpg", "image/jpeg", shirt);
      await text(page, "Photo ready. Review the details.").waitFor();
      await action(page, "Save item").click();
      await text(page, "Saved to closet").waitFor();
      await tab(page, "Closet");
      assert.equal(await page.locator(".grid .card").count(), 1);
    },
  );

  check(
    "closing the item editor leaves the prior name and description intact after reload",
    async (page) => {
      await importFixture(page);
      await tab(page, "Closet");
      await card(page, lookup["Jeans"]).click();
      await action(page, "Edit closet item").click();
      await page.locator("[name=name]").fill("Unsaved edit");
      await page.locator("[name=notes]").fill("Unsaved description");
      await closeDialog(page);
      await page.reload();
      await tab(page, "Closet");
      await card(page, lookup["Jeans"]).click();
      await text(page, lookup["Jeans"].notes).waitFor();
      assert.equal(await text(page, "Unsaved edit").count(), 0);
    },
  );

  check(
    "a backup updates matching item IDs, preserves other items, and does not create duplicates",
    async (page) => {
      await importFixture(page);
      const changed = { ...lookup["Jeans"], name: "Renamed jeans" };
      for (let attempt = 0; attempt < 2; attempt++) {
        await backupDialog(page, { version: 1, items: [changed] });
        await action(page, "Confirm import").click();
        await text(page, "Backup imported").waitFor();
      }
      await tab(page, "Closet");
      assert.equal(await page.locator(".grid .card").count(), fixtures.length);
      await card(page, changed).waitFor();
      await card(page, lookup["Sweater"]).waitFor();
      assert.equal(await card(page, lookup["Jeans"]).count(), 0);
    },
  );

  check(
    "closing backup confirmation leaves the existing wardrobe unchanged",
    async (page) => {
      await importFixture(page);
      await backupDialog(page, {
        version: 1,
        items: [{ ...lookup["Jeans"], name: "Cancelled backup" }],
      });
      await closeDialog(page);
      await tab(page, "Closet");
      await card(page, lookup["Jeans"]).waitFor();
      assert.equal(await text(page, "Cancelled backup").count(), 0);
    },
  );

  check(
    "the manual outfit editor requires two pieces and saves the chosen combination",
    async (page) => {
      await importFixture(page);
      await tab(page, "Outfits");
      await action(page, "Create outfit").click();
      await page.locator('#save-outfit [name="title"]').fill("Library outfit");
      await pick(page, "T-shirt");
      await action(page, "Save outfit").click();
      await text(
        page,
        "Name your outfit and pick at least two pieces.",
      ).waitFor();
      await pick(page, "Jeans");
      await action(page, "Save outfit").click();
      const result = page
        .locator(".library article")
        .filter({ hasText: "Library outfit" });
      await result.waitFor();
      assert.equal(await result.locator(".tile").count(), 2);
      await page.reload();
      await tab(page, "Outfits");
      assert.equal(await result.locator(".tile").count(), 2);
    },
  );

  check(
    "saving outfit feedback and undoing it preserves the outfit's favorite membership",
    async (page) => {
      const look = savedLook("Favorite outfit", ["T-shirt", "Jeans"], {
        favorite: true,
      });
      await restoreLooks(page, [look]);
      await tab(page, "Outfits");
      await chooseMode(page, "favorites");
      await action(page, "Dislike").click();
      await page
        .locator("#outfit-feedback textarea")
        .fill("Too plain together");
      await action(page, "Save dislike").click();
      await action(page, "Undo dislike").click();
      const result = page.locator(".library article");
      assert.equal(
        await result.locator("[data-save]").getAttribute("aria-pressed"),
        "true",
      );
      assert.equal(await result.locator("[data-clear-dislike]").count(), 0);
      assert.deepEqual(
        await page.evaluate(() =>
          JSON.parse(localStorage.getItem("outfitDislikes")),
        ),
        [],
      );
    },
  );

  check(
    "city search saves a forecast location and removing it clears the forecast after reload",
    async (page) => {
      await page.route("https://geocoding-api.open-meteo.com/**", (route) =>
        route.fulfill({ json: { results: [schoolCity] } }),
      );
      await page.route("https://api.open-meteo.com/**", (route) =>
        route.fulfill({ json: forecastData }),
      );
      await importFixture(page);
      await tab(page, "Today");
      await action(page, "Set your city").click();
      await page.locator("#location [name=query]").fill("Test Campus");
      await action(page, "Search").click();
      await action(page, schoolCity.name).click();
      await page.getByText("24% rain", { exact: false }).waitFor();
      await page.reload();
      await page.getByText("24% rain", { exact: false }).waitFor();
      await action(page, schoolCity.name).click();
      await action(page, "Remove saved city").click();
      await page.reload();
      await action(page, "Set your city").waitFor();
      assert.equal(
        await page.getByText("24% rain", { exact: false }).count(),
        0,
      );
    },
  );

  check(
    "an incomplete forecast response shows the weather outage state without breaking Today",
    async (page) => {
      await page.addInitScript(
        (city) => localStorage.setItem("city", JSON.stringify(city)),
        schoolCity,
      );
      await page.route("https://api.open-meteo.com/**", (route) =>
        route.fulfill({ json: { daily: { temperature_2m_min: [31] } } }),
      );
      await importFixture(page);
      await page.getByText("Weather unavailable", { exact: false }).waitFor();
      assert.ok(await action(page, "Get today’s outfits").isEnabled());
    },
  );

  check(
    "Today and occasion keep separate anchors and removing one preserves the other",
    async (page) => {
      await importFixture(page);
      await tab(page, "Today");
      await action(page, "Build around a piece").click();
      await pick(page, "T-shirt");
      await tab(page, "Outfits");
      await chooseMode(page, "occasion");
      await action(page, "Build around a piece").click();
      await pick(page, "Sweater");
      assert.equal(
        await page.locator(".anchor [data-item]").getAttribute("data-item"),
        lookup["Sweater"].id,
      );
      await action(page, "Remove anchor").click();
      assert.equal(await page.locator(".anchor").count(), 0);
      await tab(page, "Today");
      assert.equal(
        await page.locator(".anchor [data-item]").getAttribute("data-item"),
        lookup["T-shirt"].id,
      );
    },
  );

  check(
    "one Today refresh replaces both saved slots and all three fresh looks",
    async (page) => {
      await page.addInitScript(
        (city) => localStorage.setItem("city", JSON.stringify(city)),
        schoolCity,
      );
      await page.route("https://api.open-meteo.com/**", (route) =>
        route.fulfill({ json: forecastData }),
      );
      const outfits = [
        savedLook("Favorite A", ["T-shirt", "Jeans", "Sneakers"], {
          favorite: true,
        }),
        savedLook("Favorite B", ["Sweater", "Jeans", "Sneakers"], {
          favorite: true,
        }),
        savedLook("Later A", ["T-shirt", "Jeans", "Sneakers", "Light jacket"], {
          later: true,
        }),
        savedLook("Later B", ["Sweater", "Jeans", "Sneakers", "Light jacket"], {
          later: true,
        }),
      ];
      const alternate = {
        ...lookup["Jeans"],
        id: "abcdef".padStart(36, "0"),
        type: "Chinos",
        name: "Fixture Chinos",
      };
      await restoreLooks(page, outfits, [...fixtures, alternate]);

      let calls = 0;
      await page.route("**/stylist/ask", async (route) => {
        const { closet, reusable, previousSavedChoices, forecast } = route
          .request()
          .postDataJSON();
        assert.equal(forecast.rain, 24);
        assert.equal(reusable.length, 4);
        const indexOfSaved = (title) =>
          reusable.findIndex((look) => look.title === title);
        const second = calls++ > 0;
        if (second)
          assert.deepEqual(previousSavedChoices, {
            favorite: indexOfSaved("Favorite A"),
            later: indexOfSaved("Later A"),
          });
        const suffix = second ? "B" : "A";
        const combinations = [
          ["T-shirt", "Chinos", "Sneakers"],
          ["Sweater", "Chinos", "Sneakers"],
          ["T-shirt", "Chinos", "Sneakers", "Light jacket"],
          ["Sweater", "Chinos", "Sneakers", "Light jacket"],
          ["T-shirt", "Sweater", "Jeans", "Sneakers"],
          ["T-shirt", "Sweater", "Chinos", "Sneakers"],
        ];
        const looks = combinations
          .slice(second ? 3 : 0, second ? 6 : 3)
          .map((types, index) => ({
            title: "Fresh " + suffix + index,
            indices: types.map((type) =>
              closet.findIndex((piece) => piece.type === type),
            ),
            reason: "Seasonal layers from the wardrobe.",
          }));
        await route.fulfill({
          json: {
            ...emptyResult,
            looks,
            savedChoices: {
              favorite: {
                index: indexOfSaved("Favorite " + suffix),
                reason: "Favorite for today",
              },
              later: {
                index: indexOfSaved("Later " + suffix),
                reason: "For later today",
              },
            },
          },
        });
      });
      await page.getByText("24% rain", { exact: false }).waitFor();
      await action(page, "Get today’s outfits").click();
      await page
        .getByRole("heading", { name: "Favorite A", exact: true })
        .waitFor();
      await page
        .getByRole("heading", { name: "Later A", exact: true })
        .waitFor();
      await action(page, "Refresh outfit ideas").click();
      await page
        .getByRole("heading", { name: "Favorite B", exact: true })
        .waitFor();
      await page
        .getByRole("heading", { name: "Later B", exact: true })
        .waitFor();
      assert.equal(await page.locator(".daily-fresh article").count(), 3);
      assert.deepEqual(
        await page.locator(".daily-fresh h3").allTextContents(),
        ["Fresh B0", "Fresh B1", "Fresh B2"],
      );
      assert.equal(calls, 2);
    },
  );

  check(
    "an occasion follow-up sends its earlier context and New chat resets that context",
    async (page) => {
      await importFixture(page);
      const histories = [];
      await page.route("**/stylist/ask", async (route) => {
        const body = route.request().postDataJSON();
        assert.equal(body.mode, "occasion");
        assert.equal(body.forecast, null);
        histories.push(body.history);
        await route.fulfill({
          json: {
            ...emptyResult,
            answer: "Occasion reply " + histories.length,
          },
        });
      });
      await tab(page, "Outfits");
      await chooseMode(page, "occasion");
      await page.locator("#question").fill("Dinner");
      await action(page, "Suggest one outfit").click();
      await text(page, "Occasion reply 1").waitFor();
      await page.locator("#question").fill("A casual dinner");
      await action(page, "Send").click();
      await text(page, "Occasion reply 2").waitFor();
      assert.equal(histories[1][0].question, "Dinner");
      await action(page, "New chat").click();
      assert.equal(await text(page, "Occasion reply 1").count(), 0);
      await action(page, "Suggest one outfit").click();
      await text(page, "Occasion reply 3").waitFor();
      assert.deepEqual(histories[2], []);
    },
  );

  check(
    "Shop Check rejects a corrupt upload and allows retrying without gathering details",
    async (page) => {
      await importFixture(page);
      await enterPhoto(page, "broken.jpg", Buffer.from("invalid photo"));
      await text(
        page,
        "Couldn’t open that photo. Try a JPEG or PNG.",
      ).waitFor();
      await upload(page, "#shop-photo", "shirt.jpg", "image/jpeg", shirt);
      await page.getByRole("img", { name: "Photographed garment" }).waitFor();
      assert.equal(await page.locator("#editor").count(), 0);
    },
  );

  check(
    "discarding while Shop Check is working ignores the late result",
    async (page) => {
      await importFixture(page);
      let release, finish;
      const gate = new Promise((resolve) => {
        release = resolve;
      });
      const delivered = new Promise((resolve) => {
        finish = resolve;
      });
      await page.route("**/stylist/ask", async (route) => {
        await gate;
        await route.fulfill({ json: { ...emptyResult, similar: [0] } });
        finish();
      });
      await enterPhoto(page);
      await action(page, "Check similar pieces and outfit ideas").click();
      await action(page, "Checking photo…").waitFor();
      await action(page, "Discard").click();
      release();
      await delivered;
      await action(page, "Check an item").waitFor();
      assert.equal(await page.locator("#shop-results").count(), 0);
    },
  );

  check(
    "closing the Shop Check detail form keeps the candidate and never saves it",
    async (page) => {
      await importFixture(page);
      await enterPhoto(page);
      await action(page, "Add to closet").click();
      await page.locator("#editor [name=name]").fill("Cancelled shop item");
      await closeDialog(page);
      await page.getByRole("img", { name: "Photographed garment" }).waitFor();
      await tab(page, "Closet");
      assert.equal(await page.locator(".grid .card").count(), fixtures.length);
      assert.equal(await text(page, "Cancelled shop item").count(), 0);
    },
  );

  check(
    "the Shopping cart keeps the exact retailer link after reload and supports removing it",
    async (page) => {
      const retailer = "https://example.com/products/layer?color=black";
      await importFixture(page);
      await page.route("**/stylist/ask", (route) => {
        const { closet } = route.request().postDataJSON();
        return route.fulfill({
          json: {
            ...emptyResult,
            products: [idea("Black layer", retailer, closet)],
          },
        });
      });
      await tab(page, "Ideas");
      await page.locator("#compose button.primary").click();
      await action(page, "Like product").click();
      await page.reload();
      await tab(page, "Ideas");
      await action(page, "Shopping cart").click();
      const link = page
        .getByRole("dialog")
        .getByRole("link", { name: "Black layer" });
      assert.equal(await link.getAttribute("href"), retailer);
      await action(page, "Remove from cart").click();
      await text(
        page,
        "Like a product to keep its retailer link here.",
      ).waitFor();
    },
  );

  check(
    "Shopping Ideas keeps department conversation histories separate",
    async (page) => {
      await importFixture(page);
      const requests = [];
      await page.route("**/stylist/ask", (route) => {
        const body = route.request().postDataJSON();
        requests.push(body);
        return route.fulfill({
          json: { ...emptyResult, answer: "Results for " + body.department },
        });
      });
      await tab(page, "Ideas");
      for (const name of ["Shoes", "Pants"]) {
        await selectDepartments(page, name);
        await page.locator("#compose button.primary").click();
        await text(page, "Results for " + name).waitFor();
      }
      assert.deepEqual(
        requests.map(({ department, history }) => [department, history.length]),
        [
          ["Shoes", 0],
          ["Pants", 0],
        ],
      );
      await selectDepartments(page, "Shoes");
      await text(page, "Results for Shoes").waitFor();
      assert.equal(await text(page, "Results for Pants").count(), 0);
    },
  );

  check(
    "a reference sheet downloads as an actual JPEG and Gemini errors leave retry available",
    async (page) => {
      const look = savedLook("Outfit for reference", [
        "T-shirt",
        "Jeans",
        "Sneakers",
      ]);
      await restoreLooks(page, [look]);
      await tab(page, "Outfits");
      await action(page, "Create image preview").click();
      const pending = page.waitForEvent("download");
      await action(page, "Download reference sheet").click();
      const download = await pending;
      assert.equal(
        download.suggestedFilename(),
        "daywear-outfit-reference.jpg",
      );
      const image = await readFile(await download.path());
      assert.equal(image.readUInt16BE(0), 0xffd8);
      assert.ok(image.length > 1000);

      let calls = 0;
      await page.route("**/stylist/image-generate", (route) => {
        calls++;
        return route.fulfill({ json: { error: "Image allowance reached." } });
      });
      await action(page, "Generate with Gemini").click();
      await text(page, "Image allowance reached.").waitFor();
      await page.waitForFunction(
        () => !document.querySelector("#gemini-generate").disabled,
      );
      assert.equal(calls, 1);
      assert.equal(await page.locator(".library .outfit-preview").count(), 0);
    },
  );
});
