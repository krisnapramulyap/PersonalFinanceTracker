import "server-only";
import { normalizePermissions, type Permissions } from "@/lib/permissions";
import type { Q } from "./db";

export type WorkspaceKind = "personal" | "shared" | "business";

export interface WorkspaceInfo {
  id: string;
  name: string;
  kind: WorkspaceKind;
  /** owner = pemilik ruang (atau ruang Pribadi sendiri); member = anggota dengan izin per bagian */
  role: "owner" | "member";
  permissions: Permissions;
  ownerName: string;
  /** admin ruang: tetap "member" untuk akses data, tetapi boleh mengelola anggota biasa */
  admin?: boolean;
  /** true bila berasal dari akun gabungan lama (household_links) */
  legacy: boolean;
}

export interface WorkspaceList { list: WorkspaceInfo[]; legacyOwnerPartner: { name: string; permissions: Permissions } | null }

/** Semua ruang yang boleh dipakai akun ini: Pribadi sendiri + akun gabungan lama (sebagai anggota) + ruang tempat ia anggota/pemilik. */
export async function loadWorkspaces(q: Q, me: string): Promise<WorkspaceList> {
  const [self] = await q<{ name: string | null; email: string }>(
    "select p.full_name as name, u.email from users u left join profiles p on p.id = u.id where u.id = $1", [me]);
  const myName = self?.name || self?.email.split("@")[0] || "";
  const list: WorkspaceInfo[] = [{ id: me, name: myName, kind: "personal", role: "owner", permissions: normalizePermissions({}), ownerName: myName, legacy: false }];

  const links = await q<{ owner_id: string; member_id: string; permissions: unknown; owner_name: string; member_name: string }>(
    `select h.owner_id, h.member_id, h.permissions, coalesce(po.full_name, split_part(uo.email, '@', 1)) as owner_name, coalesce(pm.full_name, split_part(um.email, '@', 1)) as member_name
       from household_links h join users uo on uo.id = h.owner_id join users um on um.id = h.member_id
       left join profiles po on po.id = h.owner_id left join profiles pm on pm.id = h.member_id
      where h.status = 'active' and (h.owner_id = $1 or h.member_id = $1)`, [me]);
  const link = links[0];
  let legacyOwnerPartner: WorkspaceList["legacyOwnerPartner"] = null;
  if (link && link.member_id === me) {
    list.push({ id: link.owner_id, name: link.owner_name, kind: "shared", role: "member", permissions: normalizePermissions(link.permissions), ownerName: link.owner_name, legacy: true });
  } else if (link) {
    legacyOwnerPartner = { name: link.member_name, permissions: normalizePermissions(link.permissions) };
  }

  const rows = await q<{ workspace_id: string; role: "owner" | "admin" | "member"; permissions: unknown; name: string | null; kind: WorkspaceKind; owner_name: string | null }>(
    `select w.workspace_id, w.role, w.permissions, p.full_name as name, p.workspace_kind as kind,
            (select coalesce(po.full_name, split_part(uo.email, '@', 1)) from workspace_members o join users uo on uo.id = o.member_id left join profiles po on po.id = o.member_id
              where o.workspace_id = w.workspace_id and o.role = 'owner') as owner_name
       from workspace_members w join profiles p on p.id = w.workspace_id
      where w.member_id = $1 and w.status = 'active'
      order by w.created_at`, [me]);
  for (const r of rows) {
    list.push({ id: r.workspace_id, name: r.name ?? "", kind: r.kind === "personal" ? "shared" : r.kind, role: r.role === "owner" ? "owner" : "member", admin: r.role === "admin", permissions: normalizePermissions(r.permissions), ownerName: r.owner_name ?? "", legacy: false });
  }
  return { list, legacyOwnerPartner };
}

/** Ruang aktif: pilihan sesi bila masih sah, jika tidak bawaan (anggota akun gabungan lama -> ruang pemiliknya, selain itu Pribadi). */
export function pickActive(l: WorkspaceList, selected: string | null): WorkspaceInfo {
  const chosen = selected ? l.list.find((w) => w.id === selected) : undefined;
  return chosen ?? l.list.find((w) => w.legacy) ?? l.list[0];
}
