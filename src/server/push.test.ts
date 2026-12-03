import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import https from "node:https";
import { createECDH, randomBytes } from "node:crypto";
import { test } from "node:test";

// "server-only" melempar galat di luar bundler Next; di tes cukup dilewati.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Module = require("node:module");
const orig = Module._load;
Module._load = function (req: string, ...rest: unknown[]) { return req === "server-only" ? {} : orig.call(this, req, ...rest); };

interface Seen { host: string; path: string; headers: Record<string, string>; bytes: number }

/** Ganti https.request dengan peniru: web-push selalu memakai https, jadi layanan push disimulasikan di sini. */
function fakePushService(seen: Seen[]) {
  const real = https.request;
  (https as unknown as { request: unknown }).request = (opts: { hostname: string; path: string; headers: Record<string, string> }, cb: (res: EventEmitter & { statusCode: number; headers: object }) => void) => {
    const req = new EventEmitter() as EventEmitter & { write: (b: Buffer) => void; end: () => void; setTimeout: () => void };
    let bytes = 0;
    req.setTimeout = () => {};
    req.write = (b: Buffer) => { bytes += b.length; };
    req.end = () => {
      seen.push({ host: opts.hostname, path: opts.path, headers: opts.headers, bytes });
      const res = new EventEmitter() as EventEmitter & { statusCode: number; headers: object };
      res.statusCode = opts.path === "/gone" ? 410 : 201;
      res.headers = {};
      cb(res);
      res.emit("end");
    };
    return req;
  };
  return () => { (https as unknown as { request: unknown }).request = real; };
}

test("sendPush mengirim Web Push terenkripsi dan melaporkan endpoint kedaluwarsa", async () => {
  const webpush = await import("web-push");
  const keys = webpush.generateVAPIDKeys();
  process.env.VAPID_PUBLIC_KEY = keys.publicKey;
  process.env.VAPID_PRIVATE_KEY = keys.privateKey;
  process.env.VAPID_SUBJECT = "mailto:tes@example.com";
  delete process.env.PUSH_OUTBOX_FILE;
  const { sendPush } = await import("./push");

  const seen: Seen[] = [];
  const restore = fakePushService(seen);
  try {
    const ecdh = createECDH("prime256v1"); ecdh.generateKeys();
    const sub = (path: string) => ({ endpoint: `https://push.example.test${path}`, p256dh: ecdh.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url") });

    const ok = await sendPush([sub("/ok")], { title: "Halo", body: "Isi", url: "/notifikasi" });
    assert.equal(ok.sent, 1);
    assert.equal(seen[0].path, "/ok");
    assert.equal(seen[0].headers["Content-Encoding"], "aes128gcm");
    assert.match(String(seen[0].headers.Authorization), /^vapid /);
    assert.ok(seen[0].bytes > 50);

    const dead = sub("/gone");
    const r = await sendPush([dead], { title: "x", body: "y" });
    assert.equal(r.sent, 0);
    assert.deepEqual(r.gone, [dead.endpoint]);
  } finally { restore(); }
});

test("sendPush tanpa konfigurasi VAPID tidak mengirim apa pun", async () => {
  delete process.env.VAPID_PRIVATE_KEY;
  const { sendPush } = await import("./push");
  assert.deepEqual(await sendPush([{ endpoint: "https://x.test/a", p256dh: "a", auth: "b" }], { title: "t", body: "b" }), { sent: 0, gone: [] });
});
