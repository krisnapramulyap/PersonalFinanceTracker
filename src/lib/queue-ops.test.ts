import test from "node:test";
import assert from "node:assert/strict";
import { classifyEditError, editDue, isEdit, mergeEdit, type QueuedEdit } from "./queue-ops";

const E = (o: Partial<QueuedEdit> = {}): QueuedEdit => ({ client_ref: "r1", op: "update", target_id: "t1", base_version: "v1", label: "x", created_at: "2026-01-01T00:00:00Z", attempts: 0, ...o });

test("klasifikasi hasil kirim ulang", () => {
  assert.equal(classifyEditError("update", undefined, "Failed to fetch"), "network");
  assert.equal(classifyEditError("update", undefined, "boom"), "rejected");
  assert.equal(classifyEditError("update", 409, ""), "conflict-version");
  assert.equal(classifyEditError("update", 404, ""), "conflict-deleted");
  assert.equal(classifyEditError("delete", 404, ""), "gone");
  assert.equal(classifyEditError("update", 400, ""), "rejected");
});
test("mergeEdit: ubah berulang pada transaksi sama dijadikan satu, versi dasar tertua dipertahankan", () => {
  const a = E({ base_version: "v1", created_at: "2026-01-01T00:00:00Z" });
  const b = E({ client_ref: "r2", base_version: "v1-lokal", created_at: "2026-01-02T00:00:00Z" });
  const out = mergeEdit([a], b);
  assert.equal(out.length, 1);
  assert.equal(out[0].client_ref, "r2");
  assert.equal(out[0].base_version, "v1");
  assert.equal(out[0].created_at, "2026-01-01T00:00:00Z");
});
test("mergeEdit: hapus menggantikan ubah; transaksi lain tidak tersentuh", () => {
  const out = mergeEdit([E(), E({ client_ref: "r9", target_id: "t9" })], E({ client_ref: "r3", op: "delete" }));
  assert.equal(out.length, 2);
  assert.equal(out.find((x) => x.target_id === "t1")?.op, "delete");
  assert.ok(out.some((x) => x.target_id === "t9"));
});
test("mergeEdit: konflik lama dibersihkan saat pengguna mengubah lagi", () => {
  const out = mergeEdit([E({ conflict: "version", server: { amount: 1, occurred_at: "", description: null } })], E({ client_ref: "r2" }));
  assert.equal(out[0].conflict, null);
  assert.equal(out[0].server, null);
});
test("editDue: konflik tidak dicoba otomatis; manual melewati batas percobaan tetapi tidak konflik", () => {
  assert.equal(editDue(E({ conflict: "version" }), true, 3), false);
  assert.equal(editDue(E({ attempts: 3 }), false, 3), false);
  assert.equal(editDue(E({ attempts: 3 }), true, 3), true);
  assert.equal(editDue(E(), false, 3), true);
});
test("isEdit membedakan item ubah/hapus dari item buat", () => {
  assert.equal(isEdit(E()), true);
  assert.equal(isEdit({ kind: "expense" }), false);
});
