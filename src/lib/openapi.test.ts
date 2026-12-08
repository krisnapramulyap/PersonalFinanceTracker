import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.join(__dirname, "../..");
const spec = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/openapi.json"), "utf8"));

function routes(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) routes(p, out); else if (e.name === "route.ts") out.push(p);
  }
  return out;
}

test("openapi.json sinkron dengan rute di src/app/api (jalankan: node scripts/gen-openapi.cjs)", () => {
  const api = path.join(ROOT, "src/app/api");
  const have = new Set<string>();
  for (const f of routes(api)) {
    const url = path.relative(api, path.dirname(f)).split(path.sep).filter(Boolean).map((s) => "/" + s).join("").replace(/\[(\w+)\]/g, "{$1}") || "/";
    const src = fs.readFileSync(f, "utf8");
    for (const m of src.matchAll(/export (?:const|async function|function) (GET|POST|PATCH|PUT|DELETE)\b/g)) have.add(`${m[1].toLowerCase()} ${url}`);
  }
  const doc = new Set<string>();
  for (const [p, item] of Object.entries<Record<string, unknown>>(spec.paths)) for (const m of Object.keys(item)) doc.add(`${m} ${p}`);
  assert.deepEqual([...have].filter((x) => !doc.has(x)), [], "rute belum ada di openapi.json");
  assert.deepEqual([...doc].filter((x) => !have.has(x)), [], "openapi.json memuat rute yang sudah tidak ada");
});

test("openapi: operationId unik, skema keamanan terdefinisi, endpoint token tanpa auth", () => {
  const ids = Object.values<Record<string, { operationId: string }>>(spec.paths).flatMap((i) => Object.values(i).map((o) => o.operationId));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(spec.components.securitySchemes.bearer && spec.components.securitySchemes.cookie);
  assert.deepEqual(spec.paths["/auth/token"].post.security, []);
  assert.equal(spec.openapi, "3.1.0");
});

test("openapi.yaml dihasilkan dari spesifikasi yang sama (path, metode, operationId)", () => {
  const yaml = fs.readFileSync(path.join(ROOT, "docs/openapi.yaml"), "utf8");
  assert.match(yaml, /^openapi: "3\.1\.0"$/m);
  for (const [p, item] of Object.entries<Record<string, { operationId: string }>>(spec.paths)) {
    assert.ok(yaml.includes(`  ${/^[A-Za-z_][\w-]*$/.test(p) ? p : JSON.stringify(p)}:`), `path ${p} tidak ada di yaml`);
    for (const o of Object.values(item)) assert.ok(yaml.includes(`operationId: "${o.operationId}"`), o.operationId);
  }
});

test("openapi: skema Error memuat code dan requestId (kontrak galat v1)", () => {
  assert.ok(spec.components.schemas.Error.properties.requestId && spec.components.schemas.Error.properties.code);
});

test("middleware memberi x-request-id pada /api dan http.ts menyertakannya di galat", () => {
  const mw = fs.readFileSync(path.join(ROOT, "src/middleware.ts"), "utf8");
  const http = fs.readFileSync(path.join(ROOT, "src/server/http.ts"), "utf8");
  assert.match(mw, /x-request-id/);
  assert.match(http, /requestId/);
  assert.ok(!/NextResponse\.json\(\{ error:/.test(http), "semua galat harus lewat fail()");
});
