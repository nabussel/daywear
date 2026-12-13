import { test } from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { middleware } from "../stylist.mjs";

const mac = "127.0.0.1";
const phone = "192.168.1.9";

function clientFixture() {
  let connected = true;
  return {
    async getSession() {
      return { status: connected ? "connected" : "disconnected", sharing: connected };
    },
    async disconnect() {
      connected = false;
    },
  };
}

async function post(handler, address, action, body = {}, device) {
  const host = address === mac ? "localhost:4182" : "192.168.1.20:4182";
  const req = Readable.from([JSON.stringify(body)]);
  Object.assign(req, {
    url: "/stylist/" + action,
    method: "POST",
    headers: { host, origin: "http://" + host, "content-type": "application/json", "x-daywear": device },
    socket: { localAddress: "192.168.1.20", remoteAddress: address },
  });
  let status, result;
  await handler(req, {
    writeHead(value) { status = value; },
    end(json) { result = JSON.parse(json); },
  });
  assert.equal(status, 200);
  return result;
}

test("phone pairing accepts a Mac-issued code once and disconnect revokes it", async () => {
  const handler = middleware(clientFixture());
  assert.deepEqual(await post(handler, phone, "status"), { pair: true });
  assert.equal((await post(handler, mac, "status")).local, true);
  const { code } = await post(handler, mac, "code");
  assert.match(code, /^\d{6}$/);
  assert.deepEqual(await post(handler, phone, "pair", { code: "incorrect" }), { pair: true });

  const { device } = await post(handler, phone, "pair", { code });
  assert.equal(typeof device, "string");
  const paired = await post(handler, phone, "status", {}, device);
  assert.equal(paired.local, false);
  assert.equal(paired.sharing, true);
  assert.deepEqual(await post(handler, phone, "pair", { code }), { pair: true });

  await post(handler, mac, "disconnect");
  assert.deepEqual(await post(handler, phone, "status", {}, device), { pair: true });
});

test("a phone pairing code expires after two minutes", async (t) => {
  t.mock.timers.enable({ apis: ["Date"] });
  const handler = middleware(clientFixture());
  const { code } = await post(handler, mac, "code");
  t.mock.timers.tick(120_001);
  assert.deepEqual(await post(handler, phone, "pair", { code }), { pair: true });
});
