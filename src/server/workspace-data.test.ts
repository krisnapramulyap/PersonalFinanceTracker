import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizePermissions } from "../lib/permissions";
import type { WorkspaceInfo, WorkspaceList } from "./workspace-data";

// "server-only" melempar galat di luar bundler Next; di tes cukup dilewati.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Module = require("node:module");
const orig = Module._load;
Module._load = function (req: string, ...rest: unknown[]) { return req === "server-only" ? {} : orig.call(this, req, ...rest); };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { pickActive } = require("./workspace-data") as typeof import("./workspace-data");

const w = (id: string, over: Partial<WorkspaceInfo> = {}): WorkspaceInfo => ({
  id, name: id, kind: "business", role: "owner", permissions: normalizePermissions({}), ownerName: "x", legacy: false, ...over,
});
const own = w("me", { kind: "personal" });
const biz = w("biz");
const legacy = w("owner", { kind: "shared", role: "member", legacy: true });

test("pickActive: pilihan sesi yang sah dipakai", () => {
  const l: WorkspaceList = { list: [own, biz], legacyOwnerPartner: null };
  assert.equal(pickActive(l, "biz").id, "biz");
});
test("pickActive: tanpa pilihan -> Pribadi", () => {
  assert.equal(pickActive({ list: [own, biz], legacyOwnerPartner: null }, null).id, "me");
});
test("pickActive: ruang yang tidak (lagi) sah dilupakan, jatuh ke bawaan", () => {
  assert.equal(pickActive({ list: [own, biz], legacyOwnerPartner: null }, "ruang-orang-lain").id, "me");
});
test("pickActive: anggota akun gabungan lama bawaannya ruang pemilik, tapi bisa pilih Pribadi", () => {
  const l: WorkspaceList = { list: [own, legacy], legacyOwnerPartner: null };
  assert.equal(pickActive(l, null).id, "owner");
  assert.equal(pickActive(l, "me").id, "me");
});
