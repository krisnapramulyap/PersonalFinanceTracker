import assert from "node:assert/strict";
import { test } from "node:test";
import { SMTPServer } from "smtp-server";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Module = require("node:module");
const orig = Module._load;
Module._load = function (req: string, ...rest: unknown[]) { return req === "server-only" ? {} : orig.call(this, req, ...rest); };

test("sendMail lewat SMTP mengirim email reset ke alamat mana pun", async () => {
  const received: { from: string; to: string[]; body: string; user: string | null }[] = [];
  const server = new SMTPServer({
    authOptional: false, secure: false, disabledCommands: ["STARTTLS"], allowInsecureAuth: true,
    onAuth(auth, _s, cb) { return auth.username === "me@gmail.test" && auth.password === "app-pass" ? cb(null, { user: auth.username }) : cb(new Error("auth")); },
    onData(stream, session, cb) {
      let body = "";
      stream.on("data", (c) => (body += c));
      stream.on("end", () => { received.push({ from: session.envelope.mailFrom ? String(session.envelope.mailFrom.address) : "", to: session.envelope.rcptTo.map((r) => r.address), body, user: (session.user as string) ?? null }); cb(); });
    },
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.server.address() as { port: number }).port;
  Object.assign(process.env, { SMTP_HOST: "127.0.0.1", SMTP_PORT: String(port), SMTP_SECURE: "false", SMTP_USER: "me@gmail.test", SMTP_PASS: "app-pass" });
  delete process.env.MAIL_OUTBOX_FILE; delete process.env.EMAIL_FROM;
  try {
    const { sendMail, resetEmail } = await import("./mailer");
    assert.equal(await sendMail(resetEmail("siapa.saja@contoh.org", "https://app.test/reset-password?token=abc", "en")), true);
    assert.equal(received.length, 1);
    assert.deepEqual(received[0].to, ["siapa.saja@contoh.org"]);
    assert.equal(received[0].from, "me@gmail.test");
    const plain = received[0].body.replace(/=\r\n/g, "").replace(/=3D/g, "=");
    assert.match(plain, /app\.test\/reset-password\?token=abc/);
    assert.match(received[0].body, /Subject: /);

    process.env.SMTP_PASS = "salah";
    assert.equal(await sendMail(resetEmail("x@y.org", "https://app.test/r", "id")), false, "kredensial salah -> false, tidak melempar");
  } finally { server.close(); }
});
