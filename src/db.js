let database;
function openDatabase() {
  return (database ??= new Promise((resolve, reject) => {
    const open = indexedDB.open("daywear", 1);
    open.onupgradeneeded = () =>
      open.result.createObjectStore("items", { keyPath: "id" });
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  }));
}
export async function transact(operation) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("items", "readwrite");
    tx.onabort = () => reject(tx.error);
    try {
      const result = operation(tx.objectStore("items"));
      tx.oncomplete = () => resolve(result?.result);
    } catch (e) {
      tx.abort();
      reject(e);
    }
  });
}
export async function photo(file) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  try {
    img.src = url;
    await img.decode();
    const c = document.createElement("canvas");
    const scale = Math.min(1, 1100 / Math.max(img.width, img.height));
    c.width = Math.max(1, Math.round(img.width * scale));
    c.height = Math.max(1, Math.round(img.height * scale));
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}
import { types, colors } from "./catalog.js";
export async function validate(data) {
  if (data?.version !== 1 || !Array.isArray(data.items) || !data.items.length)
    throw Error("Empty or incompatible backup.");
  const ids = new Set();
  for (const x of data.items) {
    if (
      !x ||
      typeof x.id !== "string" ||
      !/^[a-f0-9-]{36}$/.test(x.id) ||
      ids.has(x.id) ||
      !types.includes(x.type) ||
      !colors.includes(x.color) ||
      !["Light", "Medium", "Warm"].includes(x.weight) ||
      typeof x.rain !== "boolean" ||
      typeof x.name !== "string" ||
      !x.name.trim() ||
      typeof x.notes !== "string" ||
      !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(x.photo)
    )
      throw Error("Invalid item in backup.");
    ids.add(x.id);
    const img = new Image();
    img.src = x.photo;
    await img.decode();
  }
  return data.items;
}
