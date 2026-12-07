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
import { outfits, ideas, check } from "./engine.js";
import { photo, transact, validate } from "./db.js";
const icons = {
  Shirt,
  Plus,
  Settings2,
  Sun,
  ShoppingBag,
  ScanLine,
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
const icon = (name) => '<i data-lucide="' + name + '"></i>';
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
  const body = img + "<span>" + esc(x.name) + "</span>";
  return items.some((i) => i.id === x.id)
    ? '<button class="tile" data-item="' + x.id + '">' + body + "</button>"
    : '<div class="tile suggested">' + body + "</div>";
}
function looks(list) {
  return (
    '<div class="looks">' +
    list
      .map(
        (r, i) =>
          "<article><h3>Look " +
          (i + 1) +
          '</h3><div class="pieces">' +
          r.pieces.map(tile).join("") +
          "</div><p>" +
          esc(r.reason) +
          "</p></article>",
      )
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
        : "") +
    "</div>";
  if (page === "Today") {
    html += missing().length ? start() : looks(outfits(items, weather));
    html +=
      '<div class="row sub"><h2>In your closet</h2><button data-page="Closet">View all ' +
      icon("chevron-right") +
      "</button></div>";
    html += items.length
      ? grid(items.slice(0, 5))
      : '<div class="categories">' +
        Object.keys(groups)
          .map(
            (g) =>
              '<button data-group="' +
              g +
              '">' +
              g +
              icon("plus") +
              "</button>",
          )
          .join("") +
        "</div>";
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
        "<h2>Worth bringing home?</h2><p>Photograph the piece you’re considering. Compare it with similar items and see how you’d wear it.</p>" +
        btn("scan", "Check an item", "camera") +
        "</section>";
  }
  if (page === "Ideas") {
    const picks = ideas(items);
    html += picks.length
      ? '<p>Pieces to pair with what you own. Tap a suggestion to see possible outfits.</p><div class="ideas">' +
        picks
          .map(
            ({ x, looks }, i) =>
              '<button data-idea="' +
              i +
              '"><span class="swatch" style="background:' +
              x.color +
              '"></span><div><h3>' +
              x.name +
              "</h3><small>" +
              looks.length +
              " outfit" +
              (looks.length === 1 ? "" : "s") +
              " to try</small></div>" +
              icon("chevron-right") +
              "</button>",
          )
          .join("") +
        "</div>"
      : '<section class="panel"><h2>More pieces, more possibilities</h2><p>Add a few different items so we can find combinations with a new piece.</p>' +
        btn("add", "Add item", "plus") +
        "</section>";
  }
  main.innerHTML = html;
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
function report() {
  const r = check(items, candidate);
  return (
    '<div class="report"><img src="' +
    candidate.photo +
    '" alt=""><div><small>' +
    esc(candidate.name) +
    "</small><h2>" +
    r.verdict +
    "</h2><p>" +
    esc(r.reason) +
    '</p><div class="actions">' +
    btn("keep", "Add to closet", "plus") +
    btn("scan", "Check another", "camera", "soft") +
    btn("discard", "Discard", "", "soft") +
    "</div></div></div><h2>Similar items</h2>" +
    (r.similar.length
      ? grid(r.similar.slice(0, 5))
      : "<p>No matches in this category by type or color.</p>") +
    (r.looks.length ? "<h2>Ways to wear it</h2>" + looks(r.looks) : "")
  );
}
function detail(x) {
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
      btn("style", "Style this", "sparkles") +
      btn("edit", "Edit", "", "soft") +
      btn("delete", "Delete", "trash-2", "soft") +
      "</div>",
  );
  modal.dataset.id = x.id;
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
let draft;
function editor(kind, x = null, g = null) {
  draft = x
    ? { ...x }
    : {
        id: uid(),
        photo: "",
        type: g ? groups[g][0] : "",
        color: "",
        notes: "",
      };
  show(
    kind === "scan" ? "Check an item" : x ? "Edit item" : "Add item",
    '<form id="editor"><img class="preview" ' +
      (x ? 'src="' + x.photo + '"' : "hidden") +
      ' alt="Selected garment"><div class="actions"><label class="soft">' +
      icon("camera") +
      'Camera<input hidden type="file" accept="image/*" capture="environment"></label><label class="soft">' +
      icon("image-plus") +
      'Photo library<input hidden type="file" accept="image/*"></label></div><p id="status" aria-live="polite">Use one clearly visible piece. Auto-tagging runs here and downloads about 100 MB on first use.</p><div class="fields"><label>Type<select required name="type"><option value="">Choose type</option>' +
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
      '"></label><button class="primary wide">' +
      (kind === "scan" ? "Compare with closet" : "Save item") +
      "</button></form>",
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
    if (kind === "scan") {
      candidate = record;
      navigate("Shop Check");
    } else await save(record);
  };
}
async function refresh() {
  items = (await transact((s) => s.getAll())).sort(
    (a, b) => b.created - a.created,
  );
  render();
}
async function save(x) {
  try {
    await transact((s) => s.put({ ...x, created: x.created || Date.now() }));
    if (x === candidate) {
      candidate = null;
      page = "Closet";
      filter = "All";
    }
    close();
    filter = "All";
    await refresh();
    flash("Saved to closet");
  } catch {
    if (modal.open)
      $("#status").textContent = "Could not save. Check storage space.";
    else flash("Could not save. Check storage space.");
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
    "<h3>Daily weather</h3>" +
      btn("city", esc(city?.name || "Set your city"), "map-pin", "soft") +
      "<h3>Closet backup</h3><p>Your " +
      items.length +
      ' items live in this browser. Export a copy to keep photos and details when you change phones.</p><div class="actions">' +
      btn("export", "Export closet", "download", "soft") +
      '<label class="soft">' +
      icon("upload") +
      'Import closet<input type="file" hidden id="restore" accept=".json,application/json"></label></div><p id="restoreStatus" role="status"></p><small>Photo tagging uses CLIP on this device. Weather and city search by <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>.</small>',
  );
  $("#restore").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const status = $("#restoreStatus");
    status.textContent = "Checking backup…";
    try {
      const records = await validate(JSON.parse(await file.text()));
      if (!status.isConnected) return;
      status.textContent =
        "Import " +
        records.length +
        " items? Matching IDs will be updated. Other items stay in your closet.";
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
          close();
          filter = "All";
          await refresh();
          flash("Backup imported");
        } catch {
          status.textContent = "Import failed. Check storage space.";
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
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify({ version: 1, items })], {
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
  if (d.page) return navigate(d.page);
  if (d.filter) {
    filter = d.filter;
    render();
    return;
  }
  if (d.group) return editor("add", null, d.group);
  if (d.item) return detail(items.find((x) => x.id === d.item));
  if (d.idea) {
    const { x, looks: list } = ideas(items)[Number(d.idea)];
    show(
      x.name,
      '<a class="primary" target="_blank" rel="noopener" href="https://www.google.com/search?tbm=shop&q=' +
        encodeURIComponent(x.name) +
        '">Search online ' +
        icon("arrow-up-right") +
        "</a>" +
        looks(list),
    );
    return;
  }
  const x = items.find((i) => i.id === modal.dataset.id);
  switch (d.act) {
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
      editor("scan");
      break;
    case "keep":
      await save(candidate);
      break;
    case "discard":
      candidate = null;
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
    case "delete":
      show(
        "Delete this item?",
        "<p>" +
          esc(x.name) +
          " will be removed from your closet.</p>" +
          btn("confirm", "Delete item", "trash-2"),
      );
      break;
    case "confirm":
      try {
        await transact((s) => s.delete(x.id));
        close();
        await refresh();
        flash("Item deleted");
      } catch {
        flash("Could not delete item.");
      }
  }
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    refresh();
    if (city && Date.now() - lastWeather > 1800000) forecast();
  }
});
refresh()
  .then(forecast)
  .catch(() => {
    main.textContent =
      "Closet storage is unavailable. Allow site data and reload.";
  });
