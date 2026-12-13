import "@fontsource-variable/dm-sans";
import "@fontsource-variable/bricolage-grotesque";
import "./style.css";
import {
  createIcons,
  Shirt,
  Plus,
  Settings2,
  Sun,
  ShoppingBag,
  ScanLine,
  Search,
  Layers,
  MapPin,
  X,
  Camera,
  ImagePlus,
  CloudRain,
  ChevronRight,
  Sparkles,
  ArrowUpRight,
  Download,
  Upload,
  Trash2,
  CloudSun,
} from "lucide";
import { groups, group, colors, defaults } from "./catalog.js";
import { outfits } from "./engine.js";
import { combination, reusableFromCloset } from "./rotation.js";
import { previewPrompt, referenceSheet } from "./reference.js";
import { departments, sameProduct } from "./shopping.js";
import { photo, transact, validate, validateOutfitBackup } from "./db.js";
const icons = {
  Shirt,
  Plus,
  Settings2,
  Sun,
  ShoppingBag,
  ScanLine,
  Search,
  Layers,
  MapPin,
  X,
  Camera,
  ImagePlus,
  CloudRain,
  ChevronRight,
  Sparkles,
  ArrowUpRight,
  Download,
  Upload,
  Trash2,
  CloudSun,
};
const $ = (s) => document.querySelector(s);
const main = $("main"),
  modal = $("dialog");
const icon = (name) => '<i aria-hidden="true" data-lucide="' + name + '"></i>';
const esc = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const draw = () => createIcons({ icons });
const tabs = {
  Today: "sun",
  Closet: "layers",
  Outfits: "shirt",
  "Shop Check": "scan-line",
  Ideas: "shopping-bag",
};
let items = [],
  page = "Today",
  filter = "All",
  weather = null,
  city = JSON.parse(localStorage.getItem("city") || "null");
let candidate,
  worker,
  token = 0,
  timer,
  weatherRequest = 0;
const uid = () =>
  [...crypto.getRandomValues(new Uint8Array(18))]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
function flash(text) {
  $("#notice").textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => ($("#notice").textContent = ""), 4200);
}
function show(title, html) {
  token++;
  modal.setAttribute("aria-label", title);
  modal.innerHTML =
    '<div class="row"><h2>' +
    esc(title) +
    '</h2><button class="icon" aria-label="Close" data-act="close">' +
    icon("x") +
    "</button></div>" +
    html;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  draw();
}

function filePicker(id, label, symbol, attributes) {
  return '<button type="button" class="soft" data-file="' + id + '">' +
    (symbol ? icon(symbol) : "") + label + '</button><input hidden type="file" id="' +
    id + '" ' + attributes + '>';
}
modal.addEventListener("cancel", () => token++);
function close() {
  token++;
  modal.close();
}
function btn(act, text, symbol, cls = "primary") {
  return (
    '<button class="' +
    cls +
    '" data-act="' +
    act +
    '">' +
    (symbol ? icon(symbol) : "") +
    text +
    "</button>"
  );
}
function navigate(name) {
  page = name;
  filter = "All";
  close();
  render();
  window.scrollTo(0, 0);
}
function tile(x) {
  const img = x.photo
    ? '<img src="' + x.photo + '" alt="">'
    : icon("shopping-bag");
  const body =
    img +
    "<span>" +
    esc(x.name) +
    "</span>" +
    (x.id?.startsWith("purchase:") ? "<small>Proposed purchase</small>" : "");
  return items.some((i) => i.id === x.id)
    ? '<button class="tile" data-item="' + x.id + '">' + body + "</button>"
    : '<div class="tile suggested">' + body + "</div>";
}
const chats = new Map();
let saved = JSON.parse(localStorage.getItem("savedLooks") || "[]").map((l) => ({
  ...l,
  created: l.created ?? false,
  favorite: l.favorite ?? !l.created,
  later: l.later ?? false,
}));
let dailyHistory = JSON.parse(localStorage.getItem("dailyHistory") || "[]");
const dailyThreads = JSON.parse(localStorage.getItem("dailyThreads") || "{}");
function dayKey() {
  return new Date().toLocaleDateString("en-CA");
}
function persistDaily() {
  localStorage.setItem("dailyHistory", JSON.stringify(dailyHistory));
  localStorage.setItem("dailyThreads", JSON.stringify(dailyThreads));
}

const outfitModes = {
  occasion: "Create with AI",
  created: "Created outfits",
  later: "For later",
  favorites: "Favorited",
};
let outfitMode = "created";
const unfavoritedInView = new Set();
let outfitDislikes = JSON.parse(localStorage.getItem("outfitDislikes") || "[]");
const anchors = { weather: null, occasion: null };
let department = departments[0];
const shoppingThreads = JSON.parse(
  localStorage.getItem("shoppingThreads") || "{}",
);
let shoppingFeedback = JSON.parse(
  localStorage.getItem("shoppingFeedback") || "[]",
);
let shownProducts = JSON.parse(localStorage.getItem("shownProducts") || "[]");

function saveLooks() {
  localStorage.setItem("savedLooks", JSON.stringify(saved));
}

function isSavedOutfit(look) {
  return look.created || look.favorite || look.later;
}

function lookKey(pieces) {
  return pieces
    .map((x) => x.id)
    .sort()
    .join(",");
}

function outfitKey(look) {
  return look.key || lookKey(look.pieces);
}

function closetPicker(title, choose, selected = new Set(), footer = "") {
  show(
    title,
    '<label for="closet-query">Search your closet</label><input id="closet-query" type="search" placeholder="Name, color or type"><div id="picker-results" class="picker-results"></div>' +
      footer,
  );
  const query = $("#closet-query");
  const results = $("#picker-results");
  function update() {
    const terms = query.value.trim().toLowerCase().split(/\s+/);
    const matched = items.filter((x) => {
      const text = [x.name, x.type, x.color, group(x.type), x.notes]
        .join(" ")
        .toLowerCase();
      return terms.every((term) => text.includes(term));
    });
    results.innerHTML =
      matched
        .map(
          (x) =>
            '<button type="button" class="picker-item" value="' +
            esc(x.id) +
            '" aria-pressed="' +
            selected.has(x.id) +
            '"><img src="' +
            x.photo +
            '" alt=""><span><strong>' +
            esc(x.name) +
            "</strong><small>" +
            esc(x.color) +
            " · " +
            esc(x.type) +
            "</small></span></button>",
        )
        .join("") || "<p>No matching clothes.</p>";
  }
  query.oninput = update;
  results.onclick = (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    choose(items.find((x) => x.id === button.value));
    if (results.isConnected) {
      button.setAttribute("aria-pressed", String(selected.has(button.value)));
      updateDraftCount();
    }
  };
  update();
  query.focus();
}

let draftLook;
function updateDraftCount() {
  if ($("#look-count"))
    $("#look-count").textContent = draftLook.ids.size + " selected";
}
function editLook(existing, { remove, copy = false } = {}) {
  const previousKey = copy ? undefined : existing?.key;
  const minimumPieces = existing ? 1 : 2;
  draftLook = {
    ids: new Set(
      existing?.ids.filter(
        (id) => id !== remove && items.some((x) => x.id === id),
      ),
    ),
    title: existing?.title ?? "",
    reason: existing?.reason ?? "",
  };
  closetPicker(
    copy ? "Edit a copy of this outfit" : existing ? "Edit outfit" : "Create outfit",
    (x) => {
      if (draftLook.ids.has(x.id)) draftLook.ids.delete(x.id);
      else draftLook.ids.add(x.id);
    },
    draftLook.ids,
    '<form id="save-outfit"><label>Outfit name<input name="title" required maxlength="80" value="' +
      esc(draftLook.title) +
      '"></label><label>Styling notes <span class="muted">(optional)</span><input name="reason" maxlength="300" value="' +
      esc(draftLook.reason) +
      '"></label><div class="actions"><button>Save outfit</button><small id="look-count"></small></div><div id="look-error" role="status"></div></form>',
  );
  updateDraftCount();
  $("#save-outfit").onsubmit = (e) => {
    e.preventDefault();
    const title = e.currentTarget.elements.title.value.trim();
    if (!title || draftLook.ids.size < minimumPieces) {
      $("#look-error").textContent =
        existing
          ? "Name your outfit and keep at least one piece."
          : "Name your outfit and pick at least two pieces.";
      return;
    }
    const ids = [...draftLook.ids],
      key = ids.slice().sort().join(",");
    const previous = saved.find((l) => l.key === previousKey);
    const matching = saved.find((l) => l.key === key);
    saved = [
      {
        ...previous,
        key,
        ids,
        title,
        created: !previous || !!previous.created || !!matching?.created,
        favorite: !!(previous?.favorite || matching?.favorite),
        later: !!(previous?.later || matching?.later),
        reason: e.currentTarget.elements.reason.value.trim(),
      },
      ...saved.filter((l) => l.key !== key && l.key !== previousKey),
    ];
    if (unfavoritedInView.delete(previousKey) && !saved[0].favorite) {
      unfavoritedInView.add(key);
    }
    saveLooks();
    if (!previous || page !== "Outfits") {
      outfitMode = saved[0].created
        ? "created"
        : saved[0].favorite
          ? "favorites"
          : "later";
    }
    navigate("Outfits");
    flash("Outfit saved");
  };
}
function library() {
  const owned = saved
    .filter((l) =>
      outfitMode === "created"
        ? isSavedOutfit(l)
        : outfitMode === "later"
          ? l.later
        : l.favorite || unfavoritedInView.has(l.key),
    );
  return (
    '<section class="library"><div class="actions">' +
    btn("create-look", "Create outfit", "plus") +
    btn("outfit-dislikes", "Outfit dislikes", "", "soft") +
    "</div>" +
    (owned.length
      ? looks(owned.map((l) => ({ ...resolveLook(l), editable: true })))
      : "<p>Pick pieces from your closet or tap Favorite on a suggested look.</p>") +
    "</section>"
  );
}
function stylingMode() {
  return page === "Today" ? "weather" : "occasion";
}
function setAnchor(x, mode = stylingMode()) {
  anchors[mode] = x;
  if (mode === "occasion") outfitMode = "occasion";
  navigate(mode === "weather" ? "Today" : "Outfits");
  $("#question")?.focus();
}
function chooseAnchor() {
  const mode = stylingMode();
  closetPicker("Build around a piece", (x) => setAnchor(x, mode));
}
function outfitTabs() {
  return (
    '<div class="filters outfit-tabs" aria-label="Outfit views">' +
    Object.entries(outfitModes)
      .map(
        ([key, label]) =>
          '<button data-mode="' +
          key +
          '" aria-pressed="' +
          (outfitMode === key) +
          '" class="' +
          (outfitMode === key ? "active" : "") +
          '">' +
          label +
          "</button>",
      )
      .join("") +
    "</div>"
  );
}
function shoppingTabs() {
  return (
    '<div class="filters" aria-label="Shopping categories">' +
    departments
      .map(
        (name) =>
          '<button data-department="' +
          name +
          '" aria-pressed="' +
          (department === name) +
          '" class="' +
          (department === name ? "active" : "") +
          '">' +
          name +
          "</button>",
      )
      .join("") +
    "</div>"
  );
}
function saveShoppingState() {
  localStorage.setItem("shoppingThreads", JSON.stringify(shoppingThreads));
  localStorage.setItem("shoppingFeedback", JSON.stringify(shoppingFeedback));
  localStorage.setItem("shownProducts", JSON.stringify(shownProducts));
}
function rateProduct(product, vote) {
  const old = shoppingFeedback.find((x) => sameProduct(x, product));
  if (vote === "like") {
    if (old?.vote === "like") {
      unlikeProduct(old.url);
      return;
    }
    shoppingFeedback = [
      {
        url: product.url,
        name: product.name,
        type: product.type,
        department,
        vote,
        note: old?.vote === vote ? old.note : "",
      },
      ...shoppingFeedback.filter((x) => !sameProduct(x, product)),
    ];
    saveShoppingState();
    render();
    flash("Added to your shopping cart");
    return;
  }
  show(
    "Dislike this item",
    "<p>" +
      esc(product.name) +
      '</p><form id="product-feedback"><label for="feedback-note">What would you change? <span class="muted">(optional)</span></label><input id="feedback-note" maxlength="300" placeholder="Keep the white color, try a slimmer shape"><p>Would you like another suggestion?</p><div class="actions"><button class="primary" value="replace">Yes, find another</button><button class="soft" value="keep">No, just save feedback</button></div></form>',
  );
  $("#product-feedback").onsubmit = (e) => {
    e.preventDefault();
    const note = $("#feedback-note").value.trim();
    shoppingFeedback = [
      {
        url: product.url,
        name: product.name,
        type: product.type,
        department,
        vote,
        note,
      },
      ...shoppingFeedback.filter((x) => !sameProduct(x, product)),
    ];
    saveShoppingState();
    close();
    if (e.submitter?.value !== "replace") {
      render();
      flash("Product skipped");
      return;
    }
    const t = thread();
    if (t.busy) return;
    t.replacement = true;
    t.draft =
      "Find a different " +
      department.toLowerCase() +
      " option. Replace " +
      product.name +
      "." +
      (note ? " My preference: " + note : "");
    render();
    $("#compose")?.requestSubmit();
  };
}
function unlikeProduct(url) {
  shoppingFeedback = shoppingFeedback.filter((x) => x.url !== url || x.vote !== "like");
  saveShoppingState();
  render();
  flash("Removed from your shopping cart");
}
function shoppingCart() {
  const liked = shoppingFeedback.filter((x) => x.vote === "like");
  show(
    "Shopping cart",
    liked.length
      ? liked
          .map(
            (x) =>
              '<div class="feedback-row"><a target="_blank" rel="noopener noreferrer" href="' +
              esc(x.url) +
              '">' +
              esc(x.name) +
              "</a><p>" +
              esc(x.department) +
              '</p><button class="soft" data-unlike="' +
              esc(x.url) +
              '">Remove from cart</button></div>',
          )
          .join("")
      : "<p>Like a product to keep its retailer link here.</p>",
  );
}

function currentTask() {
  return page === "Ideas" ? "ideas" : page === "Shop Check" ? "shop" : "today";
}
function thread() {
  const task = currentTask(),
    mode = stylingMode();
  const key =
    task === "ideas"
      ? "ideas:" + department
      : task === "shop"
        ? "shop:" + candidate?.id
        : mode +
          ":" +
          (mode === "weather" ? dayKey() + ":" : "") +
          (anchors[mode]?.id || "");
  if (!chats.has(key))
    chats.set(key, {
      turns:
        task === "ideas"
          ? (shoppingThreads[department] ?? [])
          : task === "today" && mode === "weather"
            ? (dailyThreads[dayKey() + ":" + (anchors.weather?.id || "")] ?? [])
            : [],
      draft: "",
      error: "",
      busy: false,
      search: task === "today",
    });
  return chats.get(key);
}
function resolveLook(l) {
  const pieces = l.ids
    .map((id) => items.find((i) => i.id === id) ||
      (candidate?.id === id ? { ...candidate, name: "Photographed item" } : null))
    .filter(Boolean);
  return {
    ...l,
    missingPieces: l.ids.length - pieces.length,
    pieces: l.purchase ? [...pieces, l.purchase] : pieces,
  };
}
function lookActions(look, context) {
  if (context === "product" || context === "shop") return "";
  const key = outfitKey(look);
  const owned = look.pieces.every((x) => items.some((i) => i.id === x.id));
  const record = saved.find((l) => l.key === key);
  const savedInCollection =
    record?.created || record?.later || record?.favorite || unfavoritedInView.has(key);
  const canSaveNew = owned && !look.missingPieces;
  const disliked = outfitDislikes.some((l) => l.key === key);
  let controls = "";
  if (canSaveNew || savedInCollection) {
    controls +=
      '<button class="heart" aria-pressed="' +
      !!record?.favorite +
      '" data-save="' +
      esc(key) +
      '">' +
      (record?.favorite ? "♥ Favorited" : "♡ Favorite") +
      "</button>";
    if (context === "daily" && canSaveNew) {
      controls +=
        '<button class="soft" aria-pressed="' +
        !!record?.later +
        '" data-later="' +
        esc(key) +
        '">' +
        (record?.later ? "For later ✓" : "Keep for later") +
        "</button>";
    }
    if (context === "create" && canSaveNew && !record?.created) {
      controls +=
        '<button class="soft" data-create-from="' +
        esc(key) +
        '">Create outfit</button>';
    }
  }
  return (
    '<div class="actions look-actions">' +
    controls +
    (disliked
      ? '<button class="soft" data-clear-dislike="' + esc(key) + '">Undo dislike</button>'
      : "") +
    '<button class="soft" data-dislike-look="' +
    esc(key) +
    '">' +
    (disliked ? "Edit dislike note" : "Dislike") +
    "</button></div>"
  );
}
function dislikeOutfit(key) {
  const look = previewLooks.get(key);
  if (!look) return;
  const existing = outfitDislikes.find((x) => x.key === key);
  show(
    "Dislike outfit",
    "<p>" +
      esc(look.title || "This outfit") +
      '</p><p>Your note guides the three new outfits on Today.</p><form id="outfit-feedback"><label>What didn’t work?<textarea name="note" rows="3" maxlength="300" placeholder="The jacket looked too dressy with these pants" required>' +
      esc(existing?.note) +
      '</textarea></label><button class="primary">Save dislike</button></form>',
  );
  $("#outfit-feedback").onsubmit = (e) => {
    e.preventDefault();
    const note = e.currentTarget.elements.note.value.trim();
    if (!note) return;
    outfitDislikes = [
      {
        key,
        title: look.title,
        note,
        pieces: look.pieces.map((piece) => ({ id: piece.id, ...tags(piece) })),
      },
      ...outfitDislikes.filter((x) => x.key !== key),
    ];
    localStorage.setItem("outfitDislikes", JSON.stringify(outfitDislikes));
    close();
    render();
    flash("Dislike saved");
  };
}
function dislikeList() {
  show(
    "Outfit dislikes",
    outfitDislikes.length
      ? outfitDislikes
          .map(
            (x) =>
              '<div class="feedback-row"><strong>' +
              esc(x.title || x.pieces.map((p) => p.name).join(", ")) +
              "</strong><p>" +
              esc(x.note) +
              '</p><button class="soft" data-clear-dislike="' +
              esc(x.key) +
              '">Undo dislike</button></div>',
          )
          .join("")
      : "<p>Dislike an outfit to tell the stylist what to avoid.</p>",
  );
}

function mountDaily() {
  const t = thread();
  const turn = t.turns.at(-1);
  if (!turn && !t.requestedDaily) return chatPanel();
  const result = turn?.result ?? {
    looks: [],
    answer: t.error
      ? "The fresh suggestions are unavailable."
      : "Finding fresh suggestions…",
  };
  return (
    chatPanel() +
    dailyResults(result, dailyReuse(weather, anchors.weather?.id, turn?.savedChoices, t.busy))
  );
}
function dailyResults(reply, savedChoices) {
  let result = '<section class="daily-reuse">';
  for (const [kind, title] of [
    ["favorite", "From Favorited"],
    ["later", "From For later"],
  ]) {
    const look = savedChoices[kind];
    result +=
      '<section class="reusable"><h2>' +
      title +
      "</h2>" +
      (look
        ? looks([resolveLook(look)], "reused")
        : "<p>" + esc(savedChoices.messages[kind]) + "</p>") +
      "</section>";
  }
  const fresh = reply.looks
    .map(resolveLook)
    .filter((l) => l.pieces.length === l.ids.length);
  return (
    result +
    '</section><section class="daily-fresh"><h2>Fresh suggestions</h2>' +
    (fresh.length < 3 ? "<p>" + esc(reply.answer) + "</p>" : "") +
    looks(fresh, "daily") +
    "</section>"
  );
}
function dailyReuse(forecast, anchor, selected, busy) {
  function selection(kind) {
    const choice = selected?.[kind];
    const look = choice && saved.find((row) => row[kind] && row.key === choice.key);
    if (look && (!anchor || look.ids.includes(anchor)) && reusableFromCloset(look, items)) {
      return { ...look, reason: choice.reason || look.reason };
    }
  }
  const favorite = selection("favorite");
  const later = selection("later");
  function emptyReason(kind) {
    const collection = saved.filter((look) => look[kind]);
    if (!collection.length) return "There are no outfits in this collection yet.";
    if (!forecast) {
      return city
        ? loading ? "Checking the forecast…" : "The forecast is unavailable."
        : "Set your city to match this collection to the forecast.";
    }
    const anchored = collection.filter((look) => !anchor || look.ids.includes(anchor));
    if (!anchored.length) return "None of these outfits includes the piece you selected.";
    const complete = anchored.filter((look) => reusableFromCloset(look, items));
    if (!complete.length) return "These outfits need closet pieces to make a complete, compatible look. Open Outfits to update them.";
    if (kind === "later" && complete.every((look) => look.key === favorite?.key)) {
      return "The matching outfit is already shown under From Favorited.";
    }
    if (busy) return "ChatGPT is checking this collection…";
    if (!selected || selected[kind]) return "Refresh outfit ideas to check this collection with ChatGPT.";
    return selected.declines?.[kind] || "ChatGPT left this slot empty without a reason. Refresh to try again.";
  }
  return {
    favorite,
    later,
    messages: {
      favorite: favorite ? "" : emptyReason("favorite"),
      later: later ? "" : emptyReason("later"),
    },
  };
}

function transcript(t) {
  return t.turns
    .map((turn) => {
      const result = turn.result;
      const current = result.looks
        .map(resolveLook)
        .filter((l) => l.pieces.length === l.ids.length + (l.purchase ? 1 : 0));
      const similar = result.similar
        .map((id) => items.find((x) => x.id === id))
        .filter(Boolean);
      const visibleProducts = result.products.filter(
        (product) =>
          !shoppingFeedback.some(
            (x) => x.vote === "skip" && sameProduct(x, product),
          ),
      );
      const productsChanged = visibleProducts.length !== result.products.length;
      if (productsChanged && !visibleProducts.length) return "";
      return (
        '<div class="exchange"><div class="question">' +
        esc(turn.question) +
        "</div>" +
        (productsChanged ? "" : "<p>" + esc(result.answer) + "</p>") +
        (similar.length ? "<h3>Similar pieces</h3>" + grid(similar) : "") +
        (current.length
          ? looks(current, page === "Outfits" ? "create" : "")
          : "") +
        visibleProducts
          .map((product) => {
            const liked = shoppingFeedback.some(
              (x) => x.vote === "like" && sameProduct(x, product),
            );
            const combos = product.looks
              .map(resolveLook)
              .filter((l) => l.pieces.length === l.ids.length + 1);
            return (
              '<section class="product"><h2><a target="_blank" rel="noopener noreferrer" href="' +
              esc(product.url) +
              '">' +
              esc(product.name) +
              "</a></h2><p>" +
              esc(product.reason) +
              '</p><div class="actions product-actions"><button class="soft" data-like="' +
              esc(product.url) +
              '" aria-pressed="' +
              liked +
              '">' + (liked ? "Unlike product" : "Like product") +
              '</button><button class="soft" data-skip="' +
              esc(product.url) +
              '">Dislike</button></div><small>Three ways to wear it</small>' +
              looks(combos, "product") +
              "</section>"
            );
          })
          .join("") +
        (productsChanged ? [] : result.sources)
          .map(
            ([url, label]) =>
              '<a class="source" target="_blank" rel="noopener noreferrer" href="' +
              esc(url) +
              '">' +
              esc(label) +
              "</a>",
          )
          .join("") +
        "<small>" +
        esc(result.model) +
        "</small></div>"
      );
    })
    .join("");
}
function chatPanel() {
  const task = currentTask(),
    t = thread();
  const mode = stylingMode(),
    daily = task === "today" && mode === "weather";
  const follow = !daily && t.turns.length > 0;
  const pin = anchors[mode];
  const label = follow
    ? "Send"
    : {
        today:
          mode === "occasion"
            ? "Suggest one outfit"
            : t.turns.length
              ? "Refresh outfit ideas"
              : "Get today’s outfits",
        ideas: "Find " + department.toLowerCase(),
      }[task];
  const placeholder = {
    today: "Class this morning, dinner later…",
    ideas: "White sneakers under $100…",
  }[task];
  return (
    '<section class="conversation"><div class="chatbar">' +
    btn("stylist", "ChatGPT settings", "settings-2", "soft") +
    (task === "today"
      ? btn("pick-anchor", "Build around a piece", "layers", "soft")
      : "") +
    (follow ? btn("resetChat", "New chat", "", "soft") : "") +
    "</div>" +
    (task === "today" && pin
      ? '<div class="anchor">' +
        tile(pin) +
        btn("unpin", "Remove anchor", "x", "soft") +
        "</div>"
      : "") +
    (daily ? "" : transcript(t)) +
    (task === "today" && follow
      ? btn(
          "another-one",
          mode === "occasion" ? "Try another idea" : "Show 3 more new looks",
          "",
          "soft",
        )
      : "") +
    '<form id="compose"><label for="question">' +
    (follow
      ? "Follow up"
      : task === "today"
        ? mode === "weather"
          ? "What’s on today?"
          : "What are you dressing for?"
        : "Find " + department.toLowerCase() + " for your closet") +
    "</label>" +
    '<input id="question" maxlength="650" ' +
    (follow ? "required" : "") +
    ' value="' +
    esc(t.draft) +
    '" placeholder="' +
    (follow ? "Make look 2 more casual…" : placeholder) +
    '">' +
    '<div class="chatbar"><button class="primary" ' +
    (t.busy ? "disabled" : "") +
    ">" +
    icon("sparkles") +
    (t.busy ? "Working…" : label) +
    "</button>" +
    (task !== "ideas"
      ? '<label><input type="checkbox" id="online" ' +
        (t.search ? "checked" : "") +
        "> Search online</label>"
      : "") +
    "</div>" +
    "<small>Uses ChatGPT when sent." +
    (task === "today" && mode === "weather"
      ? " Uses your local forecast."
      : task === "today"
        ? " Styles for your occasion."
        : "") +
    (task === "ideas" ? " Searches the web." : "") +
    "</small>" +
    '<div role="status">' +
    esc(t.error) +
    "</div></form></section>"
  );
}
function tags({ name, type, color, weight, rain, notes }) {
  return {
    name,
    type,
    color,
    weight,
    rain,
    details: notes?.includes("Review the garment details")
      ? undefined
      : notes?.slice(0, 180),
  };
}
function freshOutfitFeedback(closet) {
  const indexById = new Map(closet.map((item, index) => [item.id, index]));
  const excludedDislikes = [];
  const feedback = outfitDislikes.map(({ key, title, note, pieces }) => {
    const indices = key.split(",").map((id) => indexById.get(id));
    if (indices.every(Number.isInteger)) excludedDislikes.push(indices);
    const included = new Set();
    const contextualPieces = pieces.map(({ id, ...metadata }) => {
      // Older notes had piece descriptions without IDs. Match against the original outfit only.
      const index = id
        ? indexById.get(id)
        : indices.find((i) => {
          const item = closet[i];
          return item && item.name === metadata.name && item.type === metadata.type && item.color === metadata.color;
        });
      if (index === undefined) return metadata;
      included.add(index);
      return { ...tags(closet[index]), index };
    });
    for (const index of indices) {
      if (index !== undefined && !included.has(index)) {
        contextualPieces.push({ ...tags(closet[index]), index });
      }
    }
    return { title, note, pieces: contextualPieces };
  });
  return { outfitDislikes: feedback, excludedDislikes };
}
function wireChat() {
  const form = $("#compose");
  if (!form) return;
  const t = thread();
  const input = $("#question");
  if (input) input.oninput = (e) => (t.draft = e.target.value);
  if ($("#online"))
    $("#online").onchange = (e) => (t.search = e.target.checked);
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (t.busy) return;
    const task = currentTask(),
      snapshot = items.slice();
    const requestMode = stylingMode(),
      requestDay = dayKey();
    const pin = anchors[requestMode],
      category = department;
    const anchor =
      task === "today" && pin
        ? snapshot.findIndex((x) => x.id === pin.id)
        : null;
    if (anchor === -1) {
      anchors[requestMode] = null;
      render();
      return;
    }
    const review = task === "shop" ? candidate : null;
    const daily = task === "today" && requestMode === "weather";
    const forecast = task === "shop" || (task === "today" && requestMode === "occasion") ? null : weather;
    const previousChoices = t.turns.at(-1)?.savedChoices;
    const question =
      t.draft.trim() ||
      {
        today:
          requestMode === "weather"
            ? (t.turns.at(-1)?.question || "Choose saved outfits and three new outfit ideas for today.")
            : "Give me one new outfit idea to consider.",
        ideas:
          "Find " +
          category.toLowerCase() +
          " online that would complete outfits from my closet.",
        shop: "Show similar closet pieces and outfits I could make with this photographed item.",
      }[task];
    const previous = t.turns.slice(-8).map((turn) => ({
      question: turn.question,
      answer: turn.result.answer,
      looks: turn.result.looks.map((l) => ({
        title: l.title,
        pieces: l.names,
        reason: l.reason,
      })),
      products: turn.result.products.map((p) => p.name),
    }));
    const favorites = saved
      .filter((l) => l.favorite)
      .map((l) => l.ids.map((id) => snapshot.findIndex((x) => x.id === id)))
      .filter((ids) => !ids.includes(-1))
      .slice(0, 20);
    if (daily) {
      dailyHistory = JSON.parse(localStorage.getItem("dailyHistory") || "[]");
      t.requestedDaily = true;
    }
    const retained = saved.filter(isSavedOutfit);
    const reusable = daily && forecast
      ? retained.filter((look) =>
          (look.favorite || look.later) &&
          (!pin || look.ids.includes(pin.id)) &&
          reusableFromCloset(look, snapshot),
        )
      : [];
    const reusableOptions = reusable.map((look) => {
      const indices = look.ids.map((id) => snapshot.findIndex((item) => item.id === id)).filter((index) => index >= 0);
      return { title: look.title, indices, missingPieces: look.ids.length - indices.length, favorite: !!look.favorite, later: !!look.later };
    });
    const shown = daily ? dailyHistory : t.turns.flatMap((turn) => turn.result.looks);
    const exclusions = task === "today"
      ? [...retained, ...shown]
          .map((l) => l.ids.map((id) => snapshot.findIndex((x) => x.id === id)))
          .filter((ids) => ids.every((i) => i >= 0))
          .concat(reusableOptions.filter((look) => look.missingPieces).map((look) => look.indices))
      : [];
    const payload = {
      task,
      ...(daily ? freshOutfitFeedback(snapshot) : {}),
      recentDaily: daily
        ? dailyHistory.slice(-15).map(({ names }) => names)
        : [],
      requestedCount: task === "today" && requestMode === "occasion" ? 1 : 3,
      excludedCombinations: exclusions,
      closet: snapshot.map(tags),
      mode: task === "today" ? requestMode : undefined,
      forecast,
      date:
        task === "shop" || (task === "today" && requestMode === "occasion")
          ? undefined
          : new Date().toDateString(),
      department: task === "ideas" ? category : undefined,
      previouslyShown: task === "ideas" ? shownProducts : undefined,
      shoppingFeedback: task === "ideas" ? shoppingFeedback : undefined,
      replacement: task === "ideas" && t.replacement,
      occasion: question,
      anchor,
      history: task === "shop" ? [] : previous,
      favorites,
      reusable: daily ? reusableOptions : undefined,
      previousSavedChoices: daily ? Object.fromEntries(
        ["favorite", "later"].map((kind) => {
          const index = reusable.findIndex((look) => look.key === previousChoices?.[kind]?.key);
          return [kind, index < 0 ? null : index];
        }),
      ) : undefined,
      search: t.search,
      photo: review?.photo,
    };
    t.busy = true;
    t.error = "";
    render();
    try {
      const data = await requestStylist("ask", payload);
      if (data.error) {
        t.error = data.error;
        return;
      }
      if (!data.looks) {
        t.error =
          "Connect your ChatGPT plan in ChatGPT settings, then send again.";
        if (thread() === t) await stylist();
        return;
      }
      const mapped = data.looks.map((l) => {
        const pieces = l.indices.map((i) => (i === -1 ? review : snapshot[i]));
        return {
          ids: pieces.map((x) => x.id),
          names: pieces.map((x) => x.name || "Photographed item"),
          title: l.title,
          reason: l.reason,
        };
      });
      if (daily)
        dailyHistory = JSON.parse(localStorage.getItem("dailyHistory") || "[]");
      if (task === "today") {
        const usedCombinations = new Set(exclusions.map((indices) =>
          combination(indices.map((index) => snapshot[index].id)),
        ));
        for (const look of saved.filter(isSavedOutfit)) usedCombinations.add(combination(look.ids));
        if (daily) for (const look of dailyHistory) usedCombinations.add(combination(look.ids));
        if (mapped.some((look) => usedCombinations.has(combination(look.ids)))) {
          t.error = "This response repeated an outfit. Ask for another idea.";
          return;
        }
      }
      if (task === "shop") {
        if (candidate === review && data.candidateDetails) Object.assign(candidate, data.candidateDetails);
        t.turns = [];
      }
      t.turns.push({
        question,
        savedChoices: daily && forecast ? {
          ...Object.fromEntries(["favorite", "later"].map((kind) => {
            const choice = data.savedChoices?.[kind];
            const look = reusable[choice?.index];
            return [kind, look?.[kind] ? { key: look.key, reason: choice.reason } : null];
          })),
          declines: data.savedDeclines,
        } : undefined,
        result: {
          ...data,
          products: data.products.map((product) => {
            const purchase = {
              id: "purchase:" + product.url,
              name: product.name,
              type: product.type,
              color: product.color,
              url: product.url,
            };
            return {
              ...product,
              looks: product.looks.map((l) => ({
                ids: l.indices.map((i) => snapshot[i].id),
                title: l.title,
                reason: l.reason,
                purchase,
              })),
            };
          }),
          looks: mapped,
          similar: data.similar.map((i) => snapshot[i].id),
        },
      });
      t.draft = "";
      t.replacement = false;
      if (task === "today" && requestMode === "weather") {
        for (const look of mapped)
          dailyHistory.push({
            ...look,
            day: requestDay,
            key: combination(look.ids),
          });
        dailyThreads[requestDay + ":" + (pin?.id || "")] = t.turns.slice(-8);
        persistDaily();
      }
      if (task === "ideas") {
        shoppingThreads[category] = t.turns.slice(-10);
        for (const { name, url } of data.products)
          if (!shownProducts.some((x) => sameProduct(x, { name, url })))
            shownProducts.unshift({ name, url });
        saveShoppingState();
      }
    } catch {
      t.error = "Cannot reach the stylist. Check your Mac connection.";
    } finally {
      t.busy = false;
      if (
        thread() === t &&
        ((daily && page === "Today") || (!daily && page !== "Today"))
      ) {
        render();
        if (daily) {
          (t.error ? $("#compose") : $(".daily-reuse"))?.scrollIntoView({
            block: "start",
          });
          return;
        }
        const replies = main.querySelectorAll(".exchange");
        const latest = task === "shop" ? $("#shop-results") : replies[replies.length - 1];
        (t.error ? $("#compose") : latest)?.scrollIntoView(
          { block: "start" },
        );
      }
    }
  };
}
async function requestStylist(action, body) {
  const response = await fetch("/stylist/" + action, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Daywear": sessionStorage.getItem("daywear-device") || "",
    },
    body: JSON.stringify(body),
  });
  return response.json();
}

const previewLooks = new Map();
const previewImages = new Map();
function previewControl(look) {
  const key = outfitKey(look);
  const image = previewImages.get(key);
  return (
    (image
      ? '<img class="outfit-preview" loading="lazy" alt="Generated outfit preview" src="' +
        image +
        '">'
      : "") +
    '<button class="soft" data-preview="' +
    esc(key) +
    '">' +
    (image ? "Manage preview" : "Create image preview") +
    "</button>"
  );
}
async function imageSettings() {
  show("Image budget and key", "<p>Checking image settings…</p>");
  try {
    const state = await requestStylist("image-status", {});
    if (state.pair || state.error) {
      show(
        "Image settings",
        "<p>Pair this device or use Daywear on your Mac.</p>",
      );
      return;
    }
    show(
      "Gemini image settings",
      "<p>Model · Gemini Flash Lite Image, 1K. Reserve $0.10 per request, at most 3 per day and $1 total. Actual Google charges may be lower. Cached images cost nothing to reuse.</p><p>" +
        (state.configured ? "Key configured." : "Add your key on the Mac.") +
        " $" +
        Number(state.reserved).toFixed(2) +
        ' reserved so far.</p><form id="gemini-key-form"><label>Gemini API key<input name="key" type="password" autocomplete="off" required></label><button class="primary">Store key in Mac Keychain</button></form><p id="key-state" role="status"></p>',
    );
    $("#gemini-key-form").onsubmit = async (e) => {
      e.preventDefault();
      const input = e.currentTarget.elements.key;
      const response = await requestStylist("image-key", { key: input.value });
      input.value = "";
      $("#key-state").textContent =
        response.error ||
        "Key stored. Close this dialog and choose Generate with Gemini.";
    };
  } catch {
    show("Image settings", "<p>Start the Daywear server on your Mac.</p>");
  }
}
function showPreview(key) {
  const look = previewLooks.get(key);
  if (!look) return;
  const prompt = previewPrompt(look),
    existing = previewImages.get(key);
  const pageScroll = window.scrollY;
  show(
    "Outfit image preview",
    (existing
      ? '<img class="outfit-preview" alt="Generated outfit preview" src="' +
        existing +
        '">'
      : "") +
      '<div class="actions"><button class="primary" id="gemini-generate">Generate with Gemini</button><button class="soft" id="gemini-settings">Image budget and key</button></div><p>Download a reference sheet and copy the prompt. Open ChatGPT Images or Gemini, attach the sheet, and paste the prompt. Add the finished image here.</p>' +
      '<div class="actions"><button class="soft" id="reference-sheet">Download reference sheet</button><button class="soft" id="copy-preview">Copy prompt</button></div>' +
      '<details><summary>View prompt</summary><textarea id="preview-prompt" readonly rows="7">' +
      esc(prompt) +
      "</textarea></details>" +
      '<div class="actions"><a class="soft" href="https://chatgpt.com/images" target="_blank" rel="noopener noreferrer">ChatGPT Images</a><a class="soft" href="https://gemini.google.com/" target="_blank" rel="noopener noreferrer">Gemini</a></div>' +
      filePicker("preview-upload", "Add finished image", "", 'accept="image/*"') + '<p id="preview-status" role="status"></p>',
  );
  $("#gemini-settings").onclick = () => imageSettings();
  $("#gemini-generate").onclick = async (e) => {
    const status = $("#preview-status"),
      button = e.currentTarget;
    button.disabled = true;
    status.textContent = "Generating one image. Allow up to two minutes…";
    try {
      const sheet = await referenceSheet(look.pieces);
      const data = await requestStylist("image-generate", {
        prompt,
        photo: sheet,
      });
      if (data.error) {
        status.textContent = data.error;
        return;
      }
      const image = await photo(await (await fetch(data.image)).blob());
      await transact(
        (store) => store.put({ id: key, photo: image }),
        "previews",
      );
      previewImages.set(key, image);
      if (status.isConnected) {
        close();
        render();
        flash(data.cached ? "Cached preview restored" : "Gemini preview saved");
      }
    } catch {
      if (status.isConnected)
        status.textContent = "Could not finish saving the image.";
    } finally {
      button.disabled = false;
    }
  };
  $("#copy-preview").onclick = async () => {
    const status = $("#preview-status");
    const field = $("#preview-prompt");
    try {
      await navigator.clipboard.writeText(prompt);
      status.textContent = "Prompt copied.";
    } catch {
      if (!status.isConnected) return;
      field.closest("details").open = true;
      field.select();
      status.textContent = "Select and copy the prompt.";
    }
  };
  $("#reference-sheet").onclick = async () => {
    const status = $("#preview-status");
    try {
      const href = await referenceSheet(look.pieces);
      const link = document.createElement("a");
      link.href = href;
      link.download = "daywear-outfit-reference.jpg";
      link.click();
    } catch {
      status.textContent = "Couldn’t prepare the reference sheet. Try again.";
    }
  };
  $("#preview-upload").onchange = async (e) => {
    const file = e.target.files[0],
      status = $("#preview-status");
    if (!file) return;
    try {
      const image = await photo(file);
      await transact(
        (store) => store.put({ id: key, photo: image }),
        "previews",
      );
      previewImages.set(key, image);
      if (status.isConnected) {
        close();
        render();
        window.scrollTo(0, pageScroll);
        flash("Outfit preview saved");
      }
    } catch {
      status.textContent = "Couldn’t save this image. Try a JPEG or PNG.";
    }
  };
}

function looks(list, context = "") {
  return (
    '<div class="looks">' +
    list
      .map((r, i) => {
        const key = outfitKey(r);
        if (context !== "shop") previewLooks.set(key, r);
        const collection = outfitModes[outfitMode];
        return '<article data-look-key="' + esc(key) + '"><div class="lookhead"><h3>' +
          esc(r.title || "Look " + (i + 1)) +
          "</h3>" +
          '</div><div class="pieces">' +
          r.pieces.map(tile).join("") +
          "</div>" +
          (r.missingPieces
            ? '<p role="status">' + (context === "reused"
              ? "Showing the pieces still in your closet."
              : r.missingPieces + (r.missingPieces === 1 ? " piece is" : " pieces are") + " missing from the closet. Edit this outfit to update it.") + "</p>"
            : "") +
          '<p class="look-notes">' +
          esc(r.reason) +
          "</p>" +
          lookActions(r, context) +
          (r.missingPieces || context === "shop" ? "" : previewControl(r)) +
          (r.editable
            ? '<div class="actions"><button class="soft" data-edit-look="' +
              esc(r.key) +
              '">Edit outfit</button>' +
              (outfitMode !== "created" || r.created
                ? '<button class="soft" data-remove-look="' + esc(r.key) + '">Remove from ' + esc(collection) + '</button>'
                : "") + "</div>"
            : "") +
          "</article>";
      })
      .join("") +
    "</div>"
  );
}
function missing() {
  const groupsOwned = items.map((x) => group(x.type));
  const needed = groupsOwned.includes("One-piece") ? [] : ["Tops", "Bottoms"];
  needed.push("Shoes");
  return needed.filter((g) => !groupsOwned.includes(g));
}
function start() {
  const needs = missing();
  return (
    '<section class="hero"><div><h2>' +
    (items.length ? "Finish your first look" : "Start your closet") +
    "</h2><p>" +
    (items.length
      ? "Add " + needs.join(" and ").toLowerCase() + " to unlock daily outfits."
      : "Take a photo or choose one from your library. Add a top, bottoms and shoes to get your first outfit.") +
    "</p>" +
    btn(
      "add",
      items.length ? "Add another item" : "Add your first item",
      "plus",
    ) +
    '</div><img src="./rail.jpg" alt="A rail of light shirts and jackets"></section>'
  );
}
function weatherBar() {
  return (
    '<div class="weather">' +
    btn("city", esc(city?.name || "Set your city"), "map-pin", "soft") +
    (weather
      ? "<span>" +
        icon(weather.rain >= 45 ? "cloud-rain" : "cloud-sun") +
        weather.low +
        "° – " +
        weather.high +
        "°F · " +
        weather.rain +
        '% rain</span><a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>'
      : city
        ? "<small>General picks · " +
          (loading ? "Checking forecast…" : "Weather unavailable") +
          "</small>"
        : "") +
    "</div>"
  );
}
function render() {
  if (page !== "Outfits" || outfitMode !== "favorites") unfavoritedInView.clear();
  $("nav").innerHTML = Object.entries(tabs)
    .map(
      ([n, i]) =>
        '<button data-page="' +
        n +
        '" ' +
        (page === n ? 'aria-current="page"' : "") +
        ">" +
        icon(i) +
        n +
        "</button>",
    )
    .join("");
  const titles = {
    Today: "Today’s outfits",
    Outfits:
      outfitMode === "occasion"
        ? "Create an outfit with AI"
        : outfitModes[outfitMode],
    Closet: "My closet",
    "Shop Check": "Shop Check",
    Ideas: "Shopping ideas",
  };
  const date = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  let html =
    '<div class="heading"><div>' +
    (page === "Today" ? '<div class="date">' + date + "</div>" : "") +
    "<h1>" +
    titles[page] +
    "</h1></div>" +
    (page === "Today"
      ? weatherBar()
      : page === "Closet"
        ? "<span>" +
          items.length +
          " item" +
          (items.length === 1 ? "" : "s") +
          "</span>"
        : page === "Ideas"
          ? btn("shopping-cart", "Shopping cart", "shopping-bag", "soft")
          : "") +
    "</div>";
  if (page === "Today") html += items.length ? mountDaily() : start();
  if (page === "Outfits") {
    html += outfitTabs();
    html +=
      outfitMode === "occasion"
        ? items.length
          ? chatPanel()
          : start()
        : library();
  }
  if (page === "Closet") {
    html +=
      '<div class="filters">' +
      ["All", ...Object.keys(groups)]
        .map(
          (g) =>
            '<button class="' +
            (g === filter ? "active" : "") +
            '" data-filter="' +
            g +
            '">' +
            g +
            "</button>",
        )
        .join("") +
      "</div>";
    const shown = items.filter(
      (x) => filter === "All" || group(x.type) === filter,
    );
    html += shown.length
      ? grid(shown)
      : filter === "All"
        ? start()
        : '<div class="empty">No items here yet. ' +
          btn("add", "Add item", "plus") +
          "</div>";
  }
  if (page === "Shop Check") {
    html += candidate
      ? report()
      : '<section class="panel">' +
        icon("scan-line") +
        "<h2>Check a piece</h2><p>Take a photo to add a piece to your closet or see how it could work with what you own.</p>" +
        btn("scan", "Check an item", "camera") +
        "</section>";
  }
  if (page === "Ideas") {
    if (items.length) html += shoppingTabs() + chatPanel();
    if (!items.length)
      html +=
        '<section class="panel"><h2>Start with your closet</h2><p>Add clothes to find purchases that work with what you own.</p>' +
        btn("add", "Add item", "plus") +
        "</section>";
  }
  main.innerHTML = html;
  wireChat();
  draw();
}
function grid(list) {
  return (
    '<div class="grid">' +
    list
      .map(
        (x) =>
          '<button class="card" data-item="' +
          x.id +
          '"><img loading="lazy" src="' +
          x.photo +
          '" alt=""><strong>' +
          esc(x.name) +
          "</strong><small>" +
          esc(x.color) +
          " · " +
          x.type +
          "</small></button>",
      )
      .join("") +
    "</div>"
  );
}
function clearShopPhoto() {
  if (candidate) chats.delete("shop:" + candidate.id);
  candidate = null;
}

function captureShopPhoto() {
  show(
    "Check an item",
    '<div class="actions">' +
    filePicker("shop-camera", "Camera", "camera", 'accept="image/*" capture="environment"') +
    filePicker("shop-photo", "Photo library", "image-plus", 'accept="image/*"') +
    '</div><p role="status" id="shop-photo-status"></p>',
  );
  for (const input of modal.querySelectorAll('input[type="file"]')) {
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      const request = ++token;
      const status = $("#shop-photo-status");
      status.textContent = "Preparing photo…";
      try {
        const picture = await photo(file);
        if (request !== token) return;
        clearShopPhoto();
        candidate = { id: uid(), photo: picture };
        navigate("Shop Check");
      } catch {
        if (request === token) status.textContent = "Couldn’t open that photo. Try a JPEG or PNG.";
      } finally {
        input.value = "";
      }
    };
  }
}

function report() {
  const t = thread();
  const result = t.turns.at(-1)?.result;
  const similar = result?.similar.map((id) => items.find((item) => item.id === id)).filter(Boolean);
  const combinations = result?.looks.map(resolveLook).filter((look) => !look.missingPieces);
  return (
    '<div class="report"><img src="' +
    candidate.photo +
    '" alt="Photographed garment"><div><div class="actions">' +
    btn("keep", "Add to closet", "plus") +
    btn("scan", "Check another", "camera", "soft") +
    btn("discard", "Discard", "", "soft") +
    "</div></div></div>" +
    (items.length
      ? '<section class="conversation"><form id="compose"><div class="chatbar"><button class="primary" ' +
        (t.busy ? "disabled" : "") + ">" + icon("sparkles") +
        (t.busy ? "Checking photo…" : "Check similar pieces and outfit ideas") +
        "</button>" + btn("stylist", "ChatGPT settings", "settings-2", "soft") +
        '</div><div role="status">' + esc(t.error) + "</div></form></section>"
      : "<p>Add clothes to your closet to check for similar pieces or outfit ideas.</p>") +
    (result
      ? '<section id="shop-results"><h2>Similar pieces</h2>' + (similar.length ? grid(similar) : "<p>No similar pieces found.</p>") +
        "<h2>Ways to wear it</h2>" + (combinations.length ? looks(combinations, "shop") : "<p>No outfit ideas found.</p>") + "</section>"
      : "")
  );
}
function detail(x, { look, fromCloset = false } = {}) {
  if (!x) return;
  const canRemovePiece = look && look.pieces.every((piece) =>
    items.some((item) => item.id === piece.id),
  );
  show(
    x.name,
    '<img class="preview" src="' +
      x.photo +
      '" alt=""><p>' +
      x.color +
      " · " +
      x.type +
      " · " +
      x.weight +
      (x.rain ? " · Rain-ready" : "") +
      "</p><p>" +
      esc(x.notes) +
      '</p><div class="actions">' +
      (canRemovePiece
        ? '<button type="button" class="primary" id="remove-outfit-piece">Remove from outfit</button>'
        : "") +
      btn("anchor", "Style for today", "sparkles") +
      btn("anchor-occasion", "Style for an occasion", "layers", "soft") +
      btn("style", "Quick picks", "", "soft") +
      btn("edit", "Edit closet item", "", "soft") +
      (fromCloset ? btn("delete", "Delete from closet", "trash-2", "soft") : "") +
      "</div>",
  );
  modal.dataset.id = x.id;
  if (canRemovePiece) {
    $("#remove-outfit-piece").onclick = () => {
      const key = outfitKey(look);
      const record = saved.find(
        (l) => l.key === key && (l.created || l.favorite || l.later || unfavoritedInView.has(key)),
      );
      const draft = { ...look, ...record, ids: look.pieces.map((piece) => piece.id) };
      editLook(draft, { remove: x.id, copy: !record });
    };
  }
}
function options(list, value) {
  return list
    .map(
      (t) =>
        "<option " +
        (t === value ? "selected" : "") +
        ">" +
        esc(t) +
        "</option>",
    )
    .join("");
}
function editor(kind, x = null, g = null) {
  const draft = x
    ? { ...x }
    : {
        id: uid(),
        photo: "",
        type: g ? groups[g][0] : "",
        color: "",
        notes: "",
      };
  show(
    kind === "edit" ? "Edit item" : "Add item",
    '<form id="editor"><img class="preview" ' +
      (x ? 'src="' + x.photo + '"' : "hidden") +
      ' alt="Selected garment"><div class="actions">' +
      filePicker("item-camera", "Camera", "camera", 'accept="image/*" capture="environment"') +
      filePicker("item-photo", "Photo library", "image-plus", 'accept="image/*"') +
      '</div><p id="status" aria-live="polite">' + (kind === "keep"
        ? "Fill in the details to save this photo to your closet."
        : "Use one clearly visible piece. Auto-tagging runs here and downloads about 100 MB on first use.") +
      '</p><div class="fields"><label>Type<select required name="type"><option value="">Choose type</option>' +
      Object.entries(groups)
        .map(
          ([k, v]) =>
            '<optgroup label="' +
            k +
            '">' +
            options(v, draft.type) +
            "</optgroup>",
        )
        .join("") +
      '</select></label><label>Color<select required name="color"><option value="">Choose color</option>' +
      options(colors, draft.color) +
      '</select></label></div><label>Name<input maxlength="80" name="name" placeholder="Based on color and type" value="' +
      esc(draft.name) +
      '"></label><div class="fields"><label>Warmth<select name="weight">' +
      options(
        ["Light", "Medium", "Warm"],
        draft.weight || defaults(draft.type).weight,
      ) +
      '</select></label><label class="rain"><input type="checkbox" name="rain" ' +
      ((draft.rain ?? defaults(draft.type).rain) ? "checked" : "") +
      '>Rain-ready</label></div><label>Description<input name="notes" maxlength="250" placeholder="Fit, fabric or details" value="' +
      esc(draft.notes) +
      '"></label><button class="primary wide">Save item</button></form>',
  );
  const form = $("#editor"),
    f = form.elements;
  const apply = () => {
    const d = defaults(f.type.value);
    f.weight.value = d.weight;
    f.rain.checked = d.rain;
  };
  f.type.onchange = apply;
  let changed = false;
  form.oninput = (e) => {
    if (e.target.type !== "file") changed = true;
  };
  for (const input of form.querySelectorAll("[type=file]"))
    input.onchange = async () => {
      if (!input.files.length) return;
      const id = ++token;
      const status = $("#status");
      status.textContent = "Preparing photo…";
      const submit = form.querySelector(".wide");
      submit.disabled = true;
      try {
        const data = await photo(input.files[0]);
        if (id !== token) return;
        draft.photo = data;
        const img = form.querySelector("img");
        img.src = data;
        img.hidden = false;
        await img.decode();
        if (id !== token) return;
        submit.disabled = false;
        if (x || changed) {
          status.textContent = "Photo ready. Review the details.";
          return;
        }
        status.textContent =
          "Suggesting tags on this device… You can also fill them in now.";
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 224;
        const ctx = canvas.getContext("2d"),
          size = Math.min(img.naturalWidth, img.naturalHeight);
        ctx.drawImage(
          img,
          (img.naturalWidth - size) / 2,
          (img.naturalHeight - size) / 2,
          size,
          size,
          0,
          0,
          224,
          224,
        );
        worker ??= new Worker(new URL("./vision.js", import.meta.url), {
          type: "module",
        });
        worker.onmessage = ({ data: r }) => {
          if (r.id !== token || r.id !== id) return;
          if (r.error) {
            status.textContent =
              "Auto-tags unavailable. Choose the details below.";
            return;
          }
          if (!changed) {
            if (!g || group(r.type) === g) f.type.value = r.type;
            f.color.value = r.color;
            apply();
          }
          status.textContent =
            "Suggested " +
            r.color.toLowerCase() +
            " " +
            r.type.toLowerCase() +
            ". Review the tags before saving.";
          const other = document.createElement("span");
          other.className = "alternatives";
          other.append("Also possible");
          for (const type of r.alternatives) {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = type;
            button.onclick = () => {
              changed = true;
              f.type.value = type;
              apply();
              status.textContent =
                "Selected " +
                type.toLowerCase() +
                ". Review the color and warmth.";
            };
            other.append(button);
          }
          status.append(other);
        };
        worker.onerror = () => {
          status.textContent =
            "Auto-tags unavailable. Choose the details below.";
          worker = null;
        };
        worker.postMessage({
          id,
          pixels: ctx.getImageData(0, 0, 224, 224).data,
        });
      } catch {
        status.textContent = draft.photo
          ? "Review your photo and tags."
          : "Could not open that photo. Try a JPEG or PNG.";
      } finally {
        if (token === id) submit.disabled = false;
        input.value = "";
      }
    };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const submit = form.querySelector(".wide");
    if (submit.disabled) return;
    if (!draft.photo) {
      $("#status").textContent = "Choose a photo first.";
      return;
    }
    const values = Object.fromEntries(new FormData(form));
    const name =
      values.name.trim() || values.color + " " + values.type.toLowerCase();
    const record = {
      ...draft,
      ...values,
      name,
      rain: f.rain.checked,
      notes:
        values.notes.trim() ||
        values.weight +
          " " +
          values.color.toLowerCase() +
          " " +
          values.type.toLowerCase(),
    };
    submit.disabled = true;
    try {
      await save(record, kind === "edit");
    } finally {
      submit.disabled = false;
    }
  };
}
async function refresh() {
  items = (await transact((s) => s.getAll())).sort(
    (a, b) => b.created - a.created,
  );
  render();
}
async function save(x, editing = false) {
  if (!x) return;
  const request = token;
  const originalPage = page;
  const status = $("#status");
  const report = (message) => {
    if (status?.isConnected && request === token) status.textContent = message;
    else flash(message);
  };
  try {
    let removed = false;
    await transact((s) => {
      const record = { ...x, created: x.created || Date.now() };
      if (!editing) {
        s.put(record);
        return;
      }
      const existing = s.getKey(x.id);
      existing.onsuccess = () => {
        if (existing.result === undefined) removed = true;
        else s.put(record);
      };
    });
    if (removed) {
      report("This item was deleted while you were editing it.");
      return;
    }
    if (x.id === candidate?.id) {
      clearShopPhoto();
      if (page === originalPage) page = "Closet";
    }
    if (request === token) {
      close();
      filter = "All";
    }
    await refresh();
    flash("Saved to closet");
  } catch {
    report("Could not save. Check storage space.");
  }
}
let loading = false,
  lastWeather = 0;
async function getJSON(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw Error();
  return res.json();
}
async function forecast() {
  if (!city) return;
  const key = ++weatherRequest;
  loading = true;
  render();
  try {
    const { daily } = await getJSON(
      "https://api.open-meteo.com/v1/forecast?latitude=" +
        city.latitude +
        "&longitude=" +
        city.longitude +
        "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1&timezone=auto&temperature_unit=fahrenheit",
    );
    if (key !== weatherRequest) return;
    const values = [
      daily.temperature_2m_max[0],
      daily.temperature_2m_min[0],
      daily.precipitation_probability_max[0],
    ];
    if (!values.every(Number.isFinite)) throw Error();
    const [high, low, rain] = values.map(Math.round);
    weather = { high, low, rain };
  } catch {
    if (key === weatherRequest) weather = null;
  } finally {
    if (key === weatherRequest) {
      loading = false;
      lastWeather = Date.now();
      render();
    }
  }
}
function locationPicker() {
  show(
    "Choose a city",
    '<form id="location"><label>City or postal code<input name="query" placeholder="Search for a city" required minlength="2"></label><button class="primary">Search</button></form><div id="results"></div>' +
      (city ? btn("clear", "Remove saved city", "", "soft") : ""),
  );
  $("#location").onsubmit = async (e) => {
    e.preventDefault();
    const result = $("#results");
    result.textContent = "Searching…";
    try {
      const data = await getJSON(
        "https://geocoding-api.open-meteo.com/v1/search?count=6&name=" +
          encodeURIComponent(e.target.elements.query.value.trim()),
      );
      result.replaceChildren();
      if (!data.results?.length)
        result.textContent = "No cities found. Try a nearby city.";
      for (const r of data.results || []) {
        const b = document.createElement("button");
        b.textContent = [r.name, r.admin1, r.country]
          .filter(Boolean)
          .join(", ");
        b.onclick = () => {
          city = { name: r.name, latitude: r.latitude, longitude: r.longitude };
          localStorage.setItem("city", JSON.stringify(city));
          weather = null;
          close();
          forecast();
        };
        result.append(b);
      }
    } catch {
      result.textContent =
        "Search unavailable. Check your connection and retry.";
    }
  };
}
function settings() {
  show(
    "Settings",
    "<h3>Stylist</h3>" +
      btn("stylist", "ChatGPT settings", "settings-2", "soft") +
      "<h3>Daily weather</h3>" +
      btn("city", esc(city?.name || "Set your city"), "map-pin", "soft") +
      "<h3>Closet backup</h3><p>Your " +
      items.length +
      ' items live in this browser. A backup includes closet photos, saved outfits, and previews of those outfits.</p><div class="actions">' +
      btn("export", "Export closet", "download", "soft") +
      filePicker("restore", "Import closet", "upload", 'accept=".json,application/json"') +
      '</div><p id="restoreStatus" role="status"></p><small>Photo tagging uses CLIP on this device. Weather and city search by <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>.</small>',
  );
  $("#restore").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const status = $("#restoreStatus");
    status.textContent = "Checking backup…";
    try {
      const backup = JSON.parse(await file.text());
      const records = await validate(backup);
      const { outfits, previews } = await validateOutfitBackup(backup);
      if (!status.isConnected) return;
      status.textContent =
        "Import " +
        records.length +
        " items" + (outfits.length ? " and " + outfits.length + " saved outfits" : "") +
        "? Matching cards will be updated. Other closet items and saved outfits stay in place.";
      const b = document.createElement("button");
      b.className = "primary";
      b.textContent = "Confirm import";
      status.append(b);
      b.onclick = async () => {
        b.disabled = true;
        try {
          await transact((s) => {
            for (const x of records) s.put(x);
          });
          if (outfits.length) {
            const merged = new Map(saved.map((look) => [look.key, look]));
            for (const look of outfits) {
              const existing = merged.get(look.key);
              merged.set(look.key, {
                ...look,
                created: look.created || !!existing?.created,
                favorite: look.favorite || !!existing?.favorite,
                later: look.later || !!existing?.later,
              });
            }
            localStorage.setItem("savedLooks", JSON.stringify([...merged.values()]));
            saved = [...merged.values()];
          }
          if (previews.length) {
            await transact((store) => {
              for (const preview of previews) store.put(preview);
            }, "previews");
            for (const preview of previews) previewImages.set(preview.id, preview.photo);
          }
          if (status.isConnected) {
            close();
            filter = "All";
          }
          await refresh();
          flash("Backup imported");
        } catch {
          status.textContent = "Couldn’t finish importing. Check storage space and retry.";
        }
      };
    } catch {
      status.textContent = "Invalid backup. Your closet is unchanged.";
    }
    e.target.value = "";
  };
}
function exportCloset() {
  if (!items.length) {
    $("#restoreStatus").textContent = "Add an item before exporting.";
    return;
  }
  const link = document.createElement("a");
  const outfits = saved.filter(isSavedOutfit).map(({ key, ids, title, reason, created, favorite, later }) => ({
    key, ids, title: title || "Saved outfit", reason: reason || "",
    created: !!created, favorite: !!favorite, later: !!later,
  }));
  const previews = outfits.flatMap(({ key }) => previewImages.has(key)
    ? [{ id: key, photo: previewImages.get(key) }]
    : []);
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify({ version: 1, items, outfits, previews })], {
      type: "application/json",
    }),
  );
  link.download = "daywear-" + new Date().toISOString().slice(0, 10) + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.file) {
    document.getElementById(d.file)?.click();
    return;
  }
  if (d.dislikeLook) {
    dislikeOutfit(d.dislikeLook);
    return;
  }
  if (d.clearDislike) {
    outfitDislikes = outfitDislikes.filter((x) => x.key !== d.clearDislike);
    localStorage.setItem("outfitDislikes", JSON.stringify(outfitDislikes));
    render();
    if (b.closest(".feedback-row")) dislikeList();
    else {
      for (const button of modal.querySelectorAll(".look-actions [data-clear-dislike]")) {
        if (button.dataset.clearDislike !== d.clearDislike) continue;
        button.parentElement.querySelector("[data-dislike-look]").textContent =
          "Dislike";
        button.remove();
      }
    }
    flash("Dislike undone");
    return;
  }
  if (d.preview) {
    showPreview(d.preview);
    return;
  }
  if (d.mode) {
    outfitMode = d.mode;
    render();
    return;
  }
  if (d.department) {
    department = d.department;
    render();
    return;
  }
  if (d.editLook) {
    editLook(saved.find((l) => l.key === d.editLook));
    return;
  }
  if (d.removeLook) {
    const flag =
      outfitMode === "created"
        ? "created"
        : outfitMode === "later"
          ? "later"
          : "favorite";
    const collection = outfitModes[outfitMode];
    const look = saved.find((row) => row.key === d.removeLook);
    if (!look || !look[flag]) return;
    show(
      "Remove from " + collection + "?",
      "<p>This clears the outfit’s " + esc(collection) +
      ' status. It stays in the full outfit list while it belongs to any collection.</p><button id="confirm-outfit-removal" class="primary">Remove from ' +
      esc(collection) + "</button>",
    );
    $("#confirm-outfit-removal").onclick = () => {
      saved = saved.map((l) => l.key === d.removeLook ? { ...l, [flag]: false } : l);
      if (flag === "favorite") unfavoritedInView.delete(d.removeLook);
      saveLooks();
      close();
      render();
      flash("Removed from " + collection);
    };
    return;
  }
  if (d.unlike) {
    unlikeProduct(d.unlike);
    shoppingCart();
    return;
  }
  if (d.like || d.skip) {
    const product = thread()
      .turns.flatMap((t) => t.result.products)
      .find((x) => x.url === (d.like || d.skip));
    if (product) rateProduct(product, d.like ? "like" : "skip");
    return;
  }
  if (d.save || d.later || d.createFrom) {
    const key = d.save || d.later || d.createFrom,
      card = b.closest("article");
    const existing = saved.find((l) => l.key === key);
    if (d.later && (page !== "Today" || !card.closest(".daily-fresh"))) return;
    const flag = d.save ? "favorite" : d.later ? "later" : "created";
    const look = existing ?? {
      key,
      ids: [...card.querySelectorAll(".pieces [data-item]")].map((el) => el.dataset.item),
      reason: card.querySelector(".look-notes").textContent,
      title: card.querySelector("h3").textContent,
    };
    const updated = { ...look, [flag]: d.createFrom ? true : !look[flag] };
    if (d.save) {
      if (updated.favorite) unfavoritedInView.delete(key);
      else if (page === "Outfits" && outfitMode === "favorites" && card.closest(".library")) {
        unfavoritedInView.add(key);
      }
    }
    saved = existing ? saved.map((l) => l.key === key ? updated : l) : [updated, ...saved];
    saveLooks();
    render();
    if (modal.open && d.save) {
      b.textContent = updated.favorite ? "♥ Favorited" : "♡ Favorite";
      b.setAttribute("aria-pressed", String(updated.favorite));
    }
    if (d.createFrom) flash("Outfit created");
    return;
  }
  if (d.page) return navigate(d.page);
  if (d.filter) {
    filter = d.filter;
    render();
    return;
  }
  if (d.group) return editor("add", null, d.group);
  if (d.item) {
    const card = b.closest("article");
    const key = card?.dataset.lookKey;
    return detail(items.find((x) => x.id === d.item), {
      look: previewLooks.get(key),
      fromCloset: page === "Closet" && b.classList.contains("card"),
    });
  }
  const x = items.find((i) => i.id === modal.dataset.id);
  switch (d.act) {
    case "stylist":
      return stylist();
    case "connect":
    case "disconnect":
    case "code":
      return stylist(d.act);
    case "pair":
      return stylist("pair", { code: $("#pairing").value.trim() });
    case "outfit-dislikes":
      return dislikeList();
    case "shopping-cart":
      return shoppingCart();
    case "resetChat": {
      const t = thread();
      if (!t.busy) {
        t.turns = [];
        t.draft = "";
        t.error = "";
        if (page === "Ideas") {
          shoppingThreads[department] = [];
          saveShoppingState();
        }
        render();
      }
      return;
    }
    case "anchor":
      return setAnchor(x, "weather");
    case "anchor-occasion":
      return setAnchor(x, "occasion");
    case "pick-anchor":
      return chooseAnchor();
    case "search-closet":
      return closetPicker("Search closet", (item) => detail(item, { fromCloset: page === "Closet" }));
    case "create-look":
      return editLook();
    case "another-one": {
      const t = thread();
      if (t.busy) return;
      t.draft = "Give me one different outfit idea.";
      render();
      $("#compose").requestSubmit();
      return;
    }
    case "unpin":
      anchors[stylingMode()] = null;
      render();
      return;
    case "close":
      close();
      break;
    case "settings":
      settings();
      break;
    case "export":
      exportCloset();
      break;
    case "city":
      locationPicker();
      break;
    case "clear":
      city = null;
      weather = null;
      weatherRequest++;
      localStorage.removeItem("city");
      close();
      render();
      break;
    case "add":
      editor("add", null, filter === "All" ? null : filter);
      break;
    case "edit":
      editor("edit", x);
      break;
    case "scan":
      captureShopPhoto();
      break;
    case "keep":
      if (candidate) editor("keep", candidate);
      break;
    case "discard":
      clearShopPhoto();
      render();
      break;
    case "style": {
      const list = outfits(items, weather, x);
      show(
        "Style " + x.name,
        list.length
          ? looks(list)
          : "<p>Add a top and bottoms or a one-piece, plus shoes, to complete this outfit.</p>" +
              btn("add", "Add item", "plus"),
      );
      break;
    }
    case "delete": {
      if (!x) break;
      show(
        "Delete from closet?",
        "<p>" +
          esc(x.name) +
          " will be removed from your closet. Saved outfits stay in your collections and flag the missing piece until you edit them.</p>" +
          btn("confirm", "Delete from closet", "trash-2"),
      );
      const confirm = modal.querySelector('[data-act="confirm"]');
      confirm.onclick = async () => {
        confirm.disabled = true;
        try {
          await transact((s) => s.delete(x.id));
          if (confirm.isConnected && modal.open) close();
          for (const mode of Object.keys(anchors))
            if (anchors[mode]?.id === x.id) anchors[mode] = null;
          await refresh();
          flash("Item deleted from closet");
        } catch {
          confirm.disabled = false;
          flash("Could not delete item.");
        }
      };
      break;
    }
  }
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    refresh();
    if (city && Date.now() - lastWeather > 1800000) forecast();
  }
});
async function openCloset() {
  for (const record of await transact((store) => store.getAll(), "previews"))
    previewImages.set(record.id, record.photo);
  const batch = location.hash.match(/^#closet=([a-f0-9-]{36})$/)?.[1];
  if (batch) {
    const key = "imported:" + batch;
    page = "Closet";
    try {
      if (!localStorage.getItem(key)) {
        const response = await fetch("./daywear-" + batch + ".json", {
          cache: "no-store",
        });
        const records = await validate(await response.json());
        await transact((store) => {
          for (const record of records) {
            const lookup = store.getKey(record.id);
            lookup.onsuccess = () => {
              if (lookup.result === undefined) store.add(record);
            };
          }
        });
        localStorage.setItem(key, "yes");
      }
      history.replaceState(null, "", location.pathname + location.search);
    } catch {
      flash("Could not load your cards. Reload to retry.");
    }
  }
  await refresh();
  if (new URLSearchParams(location.search).has("stylist")) {
    history.replaceState(null, "", location.pathname);
    await stylist();
  }
}
openCloset()
  .then(forecast)
  .catch(() => {
    main.textContent =
      "Closet storage is unavailable. Allow site data and reload.";
  });

async function stylist(action = "status", body = {}) {
  const usage =
    '<p><a href="https://chatgpt.com/settings/usage" target="_blank" rel="noopener">Manage usage</a></p>';
  const retry = btn("stylist", "Check connection", "", "soft");
  show(
    "Ask ChatGPT",
    '<p role="status">' +
      (action === "connect"
        ? "Complete sign-in in the browser on your Mac."
        : action === "ask"
          ? "Choosing outfits from your closet…"
          : "Checking connection…") +
      "</p>",
  );
  const request = token;
  try {
    const data = await requestStylist(action, body);
    if (token !== request || !modal.open) return;
    if (data.error)
      return show(
        "Ask ChatGPT",
        "<p>" + esc(data.error) + "</p>" + retry + usage,
      );
    if (data.device) {
      sessionStorage.setItem("daywear-device", data.device);
      return stylist();
    }
    if (data.pair)
      return show(
        "Pair this device",
        '<p>On your Mac, open Daywear at localhost:4182 and choose Ask ChatGPT → Pair phone. Enter the code here on trusted Wi-Fi.</p><input id="pairing" inputmode="numeric" maxlength="6" aria-label="Pairing code"><br>' +
          btn("pair", "Pair device"),
      );
    if (data.code)
      return show(
        "Pair phone",
        "<h2>" +
          esc(data.code) +
          "</h2><p>Enter this code within two minutes in Ask ChatGPT on your phone. Pairing lasts for this tab and server session.</p>" +
          retry,
      );
    const controls =
      data.local && data.connected
        ? btn("disconnect", "Disconnect", "", "soft")
        : "";
    if (!data.sharing)
      return show(
        "Ask ChatGPT",
        "<p>" +
          (data.local
            ? "Sign in on this Mac and allow Daywear to use your ChatGPT plan for outfit requests."
            : "Enable ChatGPT plan usage in Daywear on your Mac.") +
          "</p>" +
          (data.local
            ? '<button data-act="connect" style="padding:0"><img width="242" height="45" src="./chatgpt.svg" alt="Sign in with ChatGPT"></button>'
            : retry) +
          usage +
          controls,
      );
    show(
      "Ask ChatGPT",
      "<small>Using your ChatGPT plan " +
        esc(data.account) +
        "</small><p>Use Today, Shop Check or Ideas to start a conversation.</p>" +
        usage +
        (data.local ? btn("code", "Pair phone", "", "soft") + controls : ""),
    );
  } catch {
    if (request === token && modal.open)
      show(
        "Ask ChatGPT",
        "<p>Start the Daywear server on your Mac to connect.</p>" + retry,
      );
  }
}
