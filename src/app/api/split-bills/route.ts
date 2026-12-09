import { body, route } from "@/server/http";
import { SplitBillSchema, saveSplitBill } from "@/server/split-bill";

export const runtime = "nodejs";

/** Bagi tagihan: bagian Anda jadi pengeluaran, bagian tiap teman jadi piutang (kas keluar total = tagihan). Idempoten via client_ref. */
export const POST = route(async ({ req, q }) => saveSplitBill(q, await body(req, SplitBillSchema)));
