import { createChatGPT } from "@siwc/local";
import { Entry } from "@napi-rs/keyring";
import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
  randomInt,
} from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { homedir } from "node:os";
import { join } from "node:path";

function key(create) {
  const entry = new Entry("Daywear ChatGPT", "encryption-v1");
  const saved = entry.getSecret();
  if (saved) return Buffer.from(saved);
  if (!create) throw Error("Keychain key unavailable");
  const value = randomBytes(32);
  entry.setSecret(value);
  return value;
}
const credentialEncryption = {
  id: "daywear-keychain-v1",
  isAvailable: () => process.platform === "darwin",
  encrypt(text) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key(true), iv);
    const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]);
  },
  decrypt(bytes) {
    const data = Buffer.from(bytes);
    const cipher = createDecipheriv(
      "aes-256-gcm",
      key(false),
      data.subarray(0, 12),
    );
    cipher.setAuthTag(data.subarray(12, 28));
    return Buffer.concat([
      cipher.update(data.subarray(28)),
      cipher.final(),
    ]).toString();
  },
};
export function localClient() {
  return createChatGPT({
    appName: "Daywear",
    appId: "daywear",
    redirectPort: 0,
    credentialEncryption,
    storageDir: join(
      homedir(),
      "Library",
      "Application Support",
      "Daywear",
      "ChatGPT",
    ),
    openBrowser: async (url) => {
      if (new URL(url).origin !== "https://auth.openai.com")
        throw Error("Unexpected login destination");
      await promisify(execFile)("/usr/bin/open", [url]);
    },
  });
}
import { gemini } from "./gemini.mjs";
import { suggest } from "./recommend.mjs";
export function middleware(client) {
  let pairing,
    active = false;
  const devices = new Set();
  return async (req, res, next) => {
    if (!req.url.startsWith("/stylist/")) return next();
    const send = (value, status = 200) => {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(value));
    };
    const host = req.headers.host;
    if (
      req.method !== "POST" ||
      req.headers.origin !== "http://" + host ||
      req.headers["content-type"] !== "application/json" ||
      !["localhost", "127.0.0.1", req.socket.localAddress].includes(
        host.split(":")[0],
      )
    )
      return send({ error: "Open Daywear directly on this device." }, 403);
    const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
      req.socket.remoteAddress,
    );
    const action = req.url.slice(9);
    try {
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 2400000)
          return send({ error: "Closet is too large." }, 413);
      }
      const body = JSON.parse(raw);
      if (
        action === "pair" &&
        pairing &&
        pairing.until > Date.now() &&
        pairing.attempts-- > 0 &&
        body.code === pairing.code
      ) {
        pairing = null;
        const device = randomBytes(32).toString("hex");
        devices.add(device);
        return send({ device });
      }
      if (!local && !devices.has(req.headers["x-daywear"]))
        return send({ pair: true });
      if (["image-key", "image-status", "image-generate"].includes(action))
        return send(await gemini(action, body, local));
      if (local && action === "code") {
        pairing = {
          code: String(randomInt(100000, 1000000)),
          until: Date.now() + 120000,
          attempts: 5,
        };
        return send({ code: pairing.code });
      }
      if (local && action === "connect")
        await client.signIn({ reconsent: true });
      if (local && action === "disconnect") {
        devices.clear();
        pairing = null;
        await client.disconnect();
      }
      const session = await client.getSession();
      if (action === "ask" && session.sharing) {
        if (active)
          return send({ error: "An outfit request is already running." }, 409);
        active = true;
        try {
          return send(await suggest(client, body));
        } finally {
          active = false;
        }
      }
      return send({
        local,
        sharing: session.sharing,
        connected: session.status === "connected",
        account: local ? session.identity?.email : undefined,
      });
    } catch (e) {
      const message =
        e.status === 429
          ? "Plan limit reached. Check Manage usage."
          : e.code === "sign_in_cancelled"
            ? "Sign-in canceled."
            : action === "ask"
              ? "Could not complete this request. Check plan access, photo or search support, and try again."
              : "Connection failed. Check your Mac and retry.";
      send({ error: message }, 400);
    }
  };
}
