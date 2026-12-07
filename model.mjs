import { createHash } from "node:crypto";
import { readFile, writeFile, rename } from "node:fs/promises";
const path = "public/vision.onnx";
const hash = "583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299";
const valid = (data) =>
  createHash("sha256").update(data).digest("hex") === hash;
const local = await readFile(path).catch((e) => {
  if (e.code !== "ENOENT") throw e;
});
if (!local || !valid(local)) {
  console.log("Downloading the 85 MiB CLIP image model for local tagging…");
  const response = await fetch(
    "https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/6b7c523703ae26e39be4b03774966f8571c7f523/onnx/vision_model_quantized.onnx",
  );
  if (!response.ok) throw Error("Model download failed: " + response.status);
  const data = Buffer.from(await response.arrayBuffer());
  if (!valid(data)) throw Error("Unexpected model checksum");
  const temp = path + "." + process.pid;
  await writeFile(temp, data);
  await rename(temp, path);
}
