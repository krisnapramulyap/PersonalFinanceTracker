// Membuat docs/openapi.json dari daftar rute di src/app/api (metode diambil dari export GET/POST/PATCH/PUT/DELETE).
// Ringkasan & skema inti ditulis di OVERRIDES; sisanya generik. Jalankan: node scripts/gen-openapi.cjs
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const API = path.join(ROOT, "src/app/api");

function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.name === "route.ts") out.push(p);
  }
  return out;
}
const TAGS = { auth: "Auth", accounts: "Rekening", transactions: "Transaksi", entries: "Transaksi", sync: "Sinkronisasi", "net-worth": "Kekayaan bersih", ai: "AI", pockets: "Pocket", workspaces: "Ruang", cron: "Cron" };
const tagOf = (p) => TAGS[p.split("/")[2]] || "Lainnya";

const ref = (n) => ({ $ref: `#/components/schemas/${n}` });
const json = (schema) => ({ "application/json": { schema } });
const OVERRIDES = {
  "POST /api/auth/token": {
    summary: "Masuk klien native; mengembalikan token Bearer",
    security: [],
    requestBody: { required: true, content: json({ type: "object", required: ["email", "password"], properties: { email: { type: "string" }, password: { type: "string" } } }) },
    responses: { 200: { description: "Token sesi (30 hari, diperpanjang saat dipakai)", content: json({ type: "object", properties: { token: { type: "string" }, token_type: { const: "Bearer" }, expires_at: { type: "string", format: "date-time" }, user: { type: "object", properties: { id: { type: "string", format: "uuid" }, email: { type: "string" }, name: { type: "string" } } } } }) }, 401: { description: "Email atau kata sandi salah" }, 429: { description: "Terlalu banyak percobaan" } },
  },
  "POST /api/auth/logout": { summary: "Keluar; token langsung tidak berlaku" },
  "GET /api/sync": {
    summary: "Perubahan data ruang aktif setelah kursor (termasuk penanda hapus)",
    parameters: [{ name: "since", in: "query", schema: { type: "integer", minimum: 0, default: 0 } }, { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 1000, default: 500 } }],
  },
  "GET /api/net-worth": { summary: "Kekayaan bersih (aset − kewajiban), hanya baca", responses: { 200: { description: "OK", content: json(ref("NetWorth")) } } },
  "GET /api/transactions": {
    summary: "Riwayat transaksi dengan filter",
    parameters: [
      { name: "kind", in: "query", schema: { enum: ["all", "income", "expense", "transfer", "debt"] } },
      { name: "account", in: "query", schema: { type: "string", format: "uuid" } }, { name: "category", in: "query", schema: { type: "string", format: "uuid" } },
      { name: "from", in: "query", schema: { type: "string", format: "date-time" } }, { name: "to", in: "query", schema: { type: "string", format: "date-time" } },
      { name: "q", in: "query", schema: { type: "string", maxLength: 100 } },
      { name: "offset", in: "query", schema: { type: "integer", minimum: 0 } }, { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 40 } },
    ],
  },
  "GET /api/transactions/{id}": { summary: "Versi baris (untuk kontrol bentrok pada PATCH)", responses: { 200: { description: "OK", content: json({ type: "object", properties: { id: { type: "string", format: "uuid" }, version: { type: "string" } } }) }, 404: { description: "Tidak ditemukan" } } },
  "PATCH /api/transactions/{id}": { summary: "Ubah pemasukan/pengeluaran; if_version (dari GET) mencegah menimpa perubahan perangkat lain", responses: { 200: { description: "OK" }, 404: { description: "Tidak ditemukan" }, 409: { description: "Sudah diubah di perangkat lain (if_version tidak cocok)" } } },
  "POST /api/split-bills": { summary: "Bagi tagihan: bagian Anda = pengeluaran, bagian teman = piutang (idempoten lewat client_ref)" },
  "POST /api/entries": { summary: "Catat transaksi (idempoten lewat client_ref)" },
  "GET /api/accounts": { summary: "Daftar rekening beserta saldo turunan" },
  "POST /api/ai/ask": { summary: "Tanya Analis Keuangan AI (baca-saja; kunci Gemini milik pengguna lewat header x-ai-key)", parameters: [{ name: "x-ai-key", in: "header", required: false, schema: { type: "string" } }, { name: "x-ai-model", in: "header", required: false, schema: { type: "string" } }] },
};

const paths = {};
for (const f of walk(API).sort()) {
  const rel = "/api" + path.relative(API, path.dirname(f)).split(path.sep).filter(Boolean).map((s) => "/" + s).join("");
  const url = rel.replace(/\[(\w+)\]/g, "{$1}");
  const src = fs.readFileSync(f, "utf8");
  const methods = [...src.matchAll(/export (?:const|async function|function) (GET|POST|PATCH|PUT|DELETE)\b/g)].map((m) => m[1]);
  if (!methods.length) continue;
  const params = [...url.matchAll(/\{(\w+)\}/g)].map((m) => ({ name: m[1], in: "path", required: true, schema: { type: "string", format: "uuid" } }));
  paths[url] = {};
  for (const m of [...new Set(methods)]) {
    const o = OVERRIDES[`${m} ${url}`] || {};
    const isWrite = m !== "GET";
    paths[url][m.toLowerCase()] = {
      tags: [tagOf(url)],
      summary: o.summary || `${m} ${url}`,
      operationId: `${m.toLowerCase()}_${url.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "")}`,
      ...(o.security ? { security: o.security } : {}),
      parameters: [...params, ...(o.parameters || [])],
      ...(o.requestBody ? { requestBody: o.requestBody } : isWrite && m !== "DELETE" ? { requestBody: { content: json({ type: "object" }) } } : {}),
      responses: o.responses || { 200: { description: "OK" }, 400: { description: "Parameter tidak valid", content: json(ref("Error")) }, 401: { description: "Belum masuk / token tidak valid" } },
    };
  }
}

const spec = {
  openapi: "3.1.0",
  info: { title: "Smart Finance Tracker API", version: "1.0.0", description: "Basis URL /api/v1 (alias dari /api). Uang dalam numeric(18,2); saldo diturunkan dari transaksi. Detail perilaku: docs/API_DOCUMENTATION.md." },
  servers: [{ url: "/api/v1" }],
  security: [{ bearer: [] }, { cookie: [] }],
  paths: Object.fromEntries(Object.entries(paths).map(([k, v]) => [k.replace(/^\/api/, ""), v])),
  components: {
    securitySchemes: { bearer: { type: "http", scheme: "bearer" }, cookie: { type: "apiKey", in: "cookie", name: "sft_session" } },
    schemas: {
      Error: { type: "object", required: ["error"], properties: { error: { type: "string", description: "Pesan siap tampil (mengikuti bahasa pengguna)" }, code: { type: "string", description: "Kode mesin, bila ada (mis. VERSION_CONFLICT)" }, requestId: { type: "string", format: "uuid", description: "Sama dengan header x-request-id; sertakan saat melapor galat" } } },
      NetWorth: { type: "object", properties: { assets: { type: "object", properties: { accounts: { type: "number" }, receivables: { type: "number" }, total: { type: "number" } } }, liabilities: { type: "object", properties: { credit_cards: { type: "number" }, borrowed: { type: "number" }, total: { type: "number" } } }, net_worth: { type: "number" } } },
    },
  },
};
fs.writeFileSync(path.join(ROOT, "docs/openapi.json"), JSON.stringify(spec, null, 2) + "\n");
console.log(`openapi: ${Object.keys(spec.paths).length} path`);

// openapi.yaml: serializer YAML minimal (spesifikasi hanya berisi objek/larik/skalar), supaya tanpa dependensi baru.
function y(v, ind) {
  const pad = "  ".repeat(ind);
  if (Array.isArray(v)) return v.length ? v.map((x) => pad + "- " + y(x, ind + 1).replace(/^\s+/, "")).join("\n") : "[]";
  if (v && typeof v === "object") {
    const ks = Object.keys(v);
    if (!ks.length) return "{}";
    return ks.map((k) => {
      const val = v[k];
      const key = /^[A-Za-z_][\w-]*$/.test(k) ? k : JSON.stringify(k);
      const scalar = val === null || typeof val !== "object" || (Array.isArray(val) ? !val.length : !Object.keys(val).length);
      return scalar ? `${pad}${key}: ${y(val, 0)}` : `${pad}${key}:\n${y(val, ind + 1)}`;
    }).join("\n");
  }
  return typeof v === "string" ? JSON.stringify(v) : String(v);
}
fs.writeFileSync(path.join(ROOT, "docs/openapi.yaml"), "# Dihasilkan oleh scripts/gen-openapi.cjs dari rute; jangan sunting manual.\n" + y(spec, 0) + "\n");
console.log("openapi.yaml ditulis");
