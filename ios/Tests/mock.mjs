// Server tiruan dengan bentuk respons seperti rute di src/app/api.
import http from "node:http";

const tx = (id, at) => ({ id, kind: "expense", amount: 25000, occurred_at: at, description: null, merchant: null, account_name: "BCA", category_name: "Makanan" });
const routes = {
  "GET /api/v1/ref": { accounts: [{ id: "a1", name: "BCA", type: "bank", balance: 1500000.25 }], categories: [{ id: "c1", name: "Makanan", kind: "expense" }], pockets: [] },
  "GET /api/v1/transactions": { rows: [tx("t1", "2026-12-07T02:30:00.000Z"), tx("t2", "2026-12-07T09:30:00+07:00")], total: 2 },
  "GET /api/v1/dashboard": { total_balance: 100, income: 0, expense: 25000, by_category: [{ id: null, name: "Tanpa Kategori", total: 25000 }], recent: [tx("t1", "2026-12-07T02:30:00.123456+00:00")] },
  "GET /api/v1/net-worth": { net_worth: -5 },
  "GET /api/v1/workspaces": {
    active: { id: "w1", name: "Uji", kind: "personal", role: "owner", ownerName: "Uji", permissions: {}, legacy: false },
    list: [{ id: "w1", name: "Uji", kind: "personal" }, { id: "w2", name: "Keluarga", kind: "shared" }],
    invitations: [],
  },
  "GET /api/v1/budgets": { total_budget: 1000, total_spent: 0, budgets: [{ id: "b1", category_id: "c1", name: "Makanan", amount: 1000, spent: 0 }] },
};

const server = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const send = (status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
    const key = `${req.method} ${req.url.split("?")[0]}`;
    if (key === "POST /api/v1/auth/token") return send(200, { token: "tkn", user: { id: "u1", email: "a@b.c", name: "Uji" } });
    if (req.headers.authorization !== "Bearer tkn") return send(401, { error: "Silakan masuk terlebih dahulu." });
    if (key === "POST /api/v1/entries") {
      const b = JSON.parse(raw);
      const ok = b.client_ref === "r1" && b.account_id === "a1" && b.category_id === "c1" && b.amount === 25000 && b.occurred_at === "1970-01-01T00:00:00Z";
      return send(ok ? 200 : 400, ok ? { ok: true } : { error: "Bentuk entri salah: " + raw });
    }
    if (key === "GET /api/v1/gagal") return send(400, { error: "Pilih kategori." });
    return routes[key] ? send(200, routes[key]) : send(404, { error: "tidak ada" });
  });
});
server.listen(0, "127.0.0.1", () => console.log(server.address().port));
