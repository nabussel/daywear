import * as ort from "onnxruntime-web/wasm";
import wasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import labels from "./labels.json";
import { types, colors } from "./catalog.js";
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = { wasm: new URL(wasm, self.location.href).href };
let session;
async function load() {
  const url = new URL(
    "vision.onnx",
    self.location.origin +
      new URL(self.location.href).pathname.replace(/(assets|src)\/[^/]+$/, ""),
  );
  const key = "closet-clip-v1";
  const cache = await self.caches?.open(key).catch(() => null);
  let response = await cache?.match(url);
  if (!response) {
    response = await fetch(url);
    if (
      !response.ok ||
      response.headers.get("content-type")?.includes("text/html")
    )
      throw Error("Missing model");
    await cache?.put(url, response.clone()).catch(() => {});
  }
  return ort.InferenceSession.create(await response.arrayBuffer(), {
    executionProviders: ["wasm"],
  });
}
self.onmessage = async ({ data: { id, pixels } }) => {
  try {
    session ??= await load();
    const input = new Float32Array(3 * 224 * 224);
    for (let c = 0; c < 3; c++)
      for (let i = 0; i < 224 * 224; i++)
        input[c * 224 * 224 + i] =
          (pixels[4 * i + c] / 255 - [0.48145466, 0.4578275, 0.40821073][c]) /
          [0.26862954, 0.26130258, 0.27577711][c];
    const { image_embeds } = await session.run({
      pixel_values: new ort.Tensor("float32", input, [1, 3, 224, 224]),
    });
    const similarity = (label) =>
      labels[label].reduce((sum, v, i) => sum + v * image_embeds.data[i], 0);
    const top = (list) =>
      list
        .map((label) => ({ label, score: similarity(label) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
        .map((x) => x.label);
    const [type, ...alternatives] = top(types.filter((type) => labels[type]));
    self.postMessage({ id, type, alternatives, color: top(colors)[0] });
  } catch (e) {
    console.error(e);
    self.postMessage({ id, error: true });
  }
};
