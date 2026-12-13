import { Entry } from "@napi-rs/keyring";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { homedir } from "node:os";
import { createHash } from "node:crypto";
export function createGemini({
  dir = join(homedir(), "Library", "Application Support", "Daywear", "Images"),
  keyEntry = () => new Entry("Daywear Gemini", "api-key"),
  fetcher = fetch,
} = {}) {
  let running = false;
  async function ledger() {
    try {
      return JSON.parse(await readFile(join(dir, "allowance.json"), "utf8"));
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
      return { reserved: 0, days: {} };
    }
  }
  async function saveLedger(value) {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await writeFile(join(dir, "allowance.tmp"), JSON.stringify(value), {
      mode: 0o600,
    });
    await rename(join(dir, "allowance.tmp"), join(dir, "allowance.json"));
  }
  async function handle(action, body, local) {
    if (action === "image-key") {
      if (!local) return { error: "Set the key on your Mac." };
      if (
        typeof body.key !== "string" ||
        !/^AIza[A-Za-z0-9_-]{20,100}$/.test(body.key)
      )
        return { error: "Check your Gemini API key." };
      keyEntry().setPassword(body.key);
    }
    const today = new Date().toLocaleDateString("en-CA");
    if (action !== "image-generate") {
      const state = await ledger();
      return {
        configured: !!keyEntry().getPassword(),
        reserved: state.reserved,
        remaining: Math.max(0, 1 - state.reserved),
        today: state.days[today] || 0,
      };
    }
    if (running) return { error: "One image is already generating." };
    if (
      typeof body.prompt !== "string" ||
      body.prompt.length > 5000 ||
      typeof body.photo !== "string" ||
      !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(body.photo) ||
      body.photo.length > 1800000
    )
      return { error: "Use a smaller reference sheet." };
    const key = keyEntry().getPassword();
    if (!key)
      return { error: "Add a Gemini API key on the Mac in image settings." };
    const id = createHash("sha256")
      .update(body.prompt + body.photo)
      .digest("hex");
    running = true;
    try {
      const state = await ledger();
      try {
        const cached = JSON.parse(
          await readFile(join(dir, id + ".json"), "utf8"),
        );
        return {
          image: "data:" + cached.mimeType + ";base64," + cached.data,
          cached: true,
        };
      } catch (e) {
        if (e.code !== "ENOENT") throw e;
      }
      if (state.reserved >= 0.999 || (state.days[today] || 0) >= 3)
        return {
          error:
            "Image allowance reached. Daywear allows three requests per day within a $1 total reservation.",
        };
      state.reserved = Math.round((state.reserved + 0.1) * 100) / 100;
      state.days[today] = (state.days[today] || 0) + 1;
      await saveLedger(state);
      const response = await fetcher(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite-image:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key,
          },
          signal: AbortSignal.timeout(120000),
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  { text: body.prompt },
                  {
                    inlineData: {
                      mimeType: "image/jpeg",
                      data: body.photo.split(",")[1],
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              responseModalities: ["IMAGE"],
              candidateCount: 1,
              maxOutputTokens: 2048,
              imageConfig: { aspectRatio: "2:3", imageSize: "1K" },
            },
          }),
        },
      );
      if (!response.ok)
        return {
          error:
            "Gemini declined this request. Check model access, billing and key permissions. No automatic retry was made.",
        };
      const data = await response.json();
      const image = data.candidates?.[0]?.content?.parts?.find((p) =>
        p.inlineData?.mimeType?.startsWith("image/"),
      )?.inlineData;
      if (!image?.data)
        return {
          error:
            "Gemini returned no image. The request reservation remains counted.",
        };
      // Keep the original encoded image and MIME type in a reusable cache.
      await writeFile(join(dir, id + ".json"), JSON.stringify(image), {
        mode: 0o600,
      });
      return {
        image: "data:" + image.mimeType + ";base64," + image.data,
        cached: false,
      };
    } catch {
      return {
        error:
          "Image request interrupted. The reservation remains counted to prevent accidental overspending.",
      };
    } finally {
      running = false;
    }
  }

  return handle;
}
export const gemini = createGemini();
