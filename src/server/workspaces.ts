import "server-only";
import { randomUUID } from "node:crypto";
import { withOwner } from "./db";
import { HttpError } from "./http";
import { loadWorkspaces, type WorkspaceInfo, type WorkspaceKind } from "./workspace-data";
import { recordAttempt, tooManyAttempts, type SessionUser } from "./auth";
import { ALL_EDIT, INVITE_TTL_DAYS, normalizePermissions, type Permissions } from "@/lib/permissions";
import type { Q } from "./db";

export const MAX_OWNED_WORKSPACES = 10;

export interface Invitation { workspaceId: string; workspaceName: string; kind: WorkspaceKind; ownerName: string; permissions: Permissions }
export interface WorkspaceState { active: WorkspaceInfo; list: WorkspaceInfo[]; invitations: Invitation[] }
export interface MemberRow { memberId: string; name: string; email: string | null; role: "owner" | "admin" | "member"; status: "pending" | "active"; permissions: Permissions; isMe: boolean; expired: boolean }

async function loadInvitations(q: Q, me: string): Promise<Invitation[]> {
  const rows = await q<{ workspace_id: string; name: string | null; kind: WorkspaceKind; permissions: unknown; owner_name: string | null }>(
    `select w.workspace_id, p.full_name as name, p.workspace_kind as kind, w.permissions,
            (select coalesce(po.full_name, split_part(uo.email, '@', 1)) from workspace_members o join users uo on uo.id = o.member_id left join profiles po on po.id = o.member_id
              where o.workspace_id = w.workspace_id and o.role = 'owner') as owner_name
       from workspace_members w join profiles p on p.id = w.workspace_id
      where w.member_id = $1 and w.status = 'pending' and w.created_at > now() - ($2::int * interval '1 day') order by w.created_at`, [me, INVITE_TTL_DAYS]);
  return rows.map((r) => ({ workspaceId: r.workspace_id, workspaceName: r.name ?? "", kind: r.kind, ownerName: r.owner_name ?? "", permissions: normalizePermissions(r.permissions) }));
}

export async function workspaceState(user: SessionUser): Promise<WorkspaceState> {
  return withOwner(async (q) => {
    const wl = await loadWorkspaces(q, user.id);
    return { active: wl.list.find((w) => w.id === user.dataId) ?? user.workspace, list: wl.list, invitations: await loadInvitations(q, user.id) };
  });
}

/** Pastikan akun ini pemilik aktif ruang tambahan (bukan ruang Pribadi). */
async function assertOwner(q: Q, user: SessionUser, wsId: string) {
  const [r] = await q("select 1 from workspace_members where workspace_id = $1 and member_id = $2 and role = 'owner' and status = 'active'", [wsId, user.id]);
  if (!r) throw new HttpError(403, "Hanya pemilik ruang yang dapat melakukan ini.");
}

/** Pemilik atau admin aktif ruang (boleh mengelola anggota biasa). Mengembalikan peran pemanggil. */
async function assertManager(q: Q, user: SessionUser, wsId: string): Promise<"owner" | "admin"> {
  const [r] = await q<{ role: "owner" | "admin" }>("select role from workspace_members where workspace_id = $1 and member_id = $2 and role in ('owner', 'admin') and status = 'active'", [wsId, user.id]);
  if (!r) throw new HttpError(403, "Hanya pemilik atau admin ruang yang dapat melakukan ini.");
  return r.role;
}

/** Anggota ruang. Pemilik melihat email & undangan yang menunggu; anggota hanya melihat nama anggota aktif. */
export async function listMembers(user: SessionUser, wsId: string): Promise<MemberRow[]> {
  return withOwner(async (q) => {
    const [me] = await q<{ role: "owner" | "admin" | "member"; status: string }>("select role, status from workspace_members where workspace_id = $1 and member_id = $2", [wsId, user.id]);
    if (!me || me.status !== "active") throw new HttpError(404, "Ruang tidak ditemukan.");
    const rows = await q<{ member_id: string; name: string | null; email: string; role: "owner" | "admin" | "member"; status: "pending" | "active"; permissions: unknown; expired: boolean }>(
      `select w.member_id, coalesce(p.full_name, split_part(u.email, '@', 1)) as name, u.email, w.role, w.status, w.permissions,
              (w.status = 'pending' and w.created_at <= now() - ($2::int * interval '1 day')) as expired
         from workspace_members w join users u on u.id = w.member_id left join profiles p on p.id = w.member_id
        where w.workspace_id = $1 order by (w.role = 'owner') desc, (w.role = 'admin') desc, w.created_at`, [wsId, INVITE_TTL_DAYS]);
    return rows
      .filter((r) => me.role !== "member" || r.status === "active")
      .map((r) => ({ memberId: r.member_id, name: r.name ?? "", email: me.role !== "member" ? r.email : null, role: r.role, status: r.status, permissions: normalizePermissions(r.permissions), isMe: r.member_id === user.id, expired: r.expired }));
  });
}

/** Pemilik atau admin mengundang akun lain lewat email; baru berlaku setelah yang diundang menyetujui. */
export async function inviteMember(user: SessionUser, wsId: string, email: string, permissions: Permissions = ALL_EDIT): Promise<void> {
  if (await tooManyAttempts(`workspace:${user.id}`, 20, 60)) throw new HttpError(429, "Terlalu sering mencoba. Coba lagi sebentar.");
  await recordAttempt(`workspace:${user.id}`);
  await withOwner(async (q) => {
    await assertManager(q, user, wsId);
    const [target] = await q<{ id: string }>("select id from users where lower(email) = $1 and not is_workspace", [email.toLowerCase()]);
    if (!target || target.id === user.id) throw new HttpError(404, "Akun dengan email itu tidak ditemukan. Orangnya perlu mendaftar dulu.");
    // undangan lama yang kedaluwarsa dihapus supaya orang yang sama bisa diundang ulang
    await q("delete from workspace_members where workspace_id = $1 and member_id = $2 and status = 'pending' and created_at <= now() - ($3::int * interval '1 day')", [wsId, target.id, INVITE_TTL_DAYS]);
    const [dup] = await q("select 1 from workspace_members where workspace_id = $1 and member_id = $2", [wsId, target.id]);
    if (dup) throw new HttpError(409, "Akun itu sudah menjadi anggota atau sudah diundang ke ruang ini.");
    const [cnt] = await q<{ n: number }>("select count(*)::int as n from workspace_members where workspace_id = $1", [wsId]);
    if (cnt.n >= 10) throw new HttpError(409, "Satu ruang maksimal 10 anggota.");
    await q("insert into workspace_members (workspace_id, member_id, role, status, permissions, invited_by) values ($1, $2, 'member', 'pending', $3::jsonb, $4)", [wsId, target.id, JSON.stringify(permissions), user.id]);
  });
}

/** Yang diundang menyetujui / menolak. */
export async function respondInvitation(user: SessionUser, wsId: string, accept: boolean): Promise<void> {
  await withOwner(async (q) => {
    const rows = accept
      ? await q("update workspace_members set status = 'active', approved_at = now() where workspace_id = $1 and member_id = $2 and status = 'pending' and created_at > now() - ($3::int * interval '1 day') returning 1", [wsId, user.id, INVITE_TTL_DAYS])
      : await q("delete from workspace_members where workspace_id = $1 and member_id = $2 and status = 'pending' returning 1", [wsId, user.id]);
    if (!rows[0]) throw new HttpError(404, "Tidak ada undangan untuk Anda, atau undangan sudah kedaluwarsa.");
  });
}

export async function setMemberPermissions(user: SessionUser, wsId: string, memberId: string, permissions: Permissions): Promise<void> {
  await withOwner(async (q) => {
    const mine = await assertManager(q, user, wsId);
    // admin hanya boleh mengubah anggota biasa; pemilik boleh mengubah anggota biasa dan admin
    const rows = await q("update workspace_members set permissions = $3::jsonb where workspace_id = $1 and member_id = $2 and role = any($4::text[]) returning 1", [wsId, memberId, JSON.stringify(permissions), mine === "owner" ? ["member", "admin"] : ["member"]]);
    if (!rows[0]) throw new HttpError(404, "Anggota tidak ditemukan.");
  });
}

/** Pemilik mengangkat anggota biasa menjadi admin, atau menurunkan admin menjadi anggota biasa. */
export async function setMemberRole(user: SessionUser, wsId: string, memberId: string, role: "admin" | "member"): Promise<void> {
  await withOwner(async (q) => {
    await assertOwner(q, user, wsId);
    const rows = await q("update workspace_members set role = $3 where workspace_id = $1 and member_id = $2 and role in ('admin', 'member') and status = 'active' returning 1", [wsId, memberId, role]);
    if (!rows[0]) throw new HttpError(404, "Anggota aktif tidak ditemukan.");
  });
}

/** Pemilik (atau admin, untuk anggota biasa) mengeluarkan anggota / membatalkan undangan; anggota keluar sendiri (memberId = dirinya). Pemilik tidak bisa keluar (hapus ruang saja). */
export async function removeMember(user: SessionUser, wsId: string, memberId: string): Promise<void> {
  await withOwner(async (q) => {
    // keluar sendiri: anggota atau admin; mengeluarkan orang lain: pemilik (anggota & admin) atau admin (anggota biasa saja)
    const mine = memberId === user.id ? null : await assertManager(q, user, wsId);
    const roles = memberId === user.id || mine === "owner" ? ["member", "admin"] : ["member"];
    const rows = await q("delete from workspace_members where workspace_id = $1 and member_id = $2 and role = any($3::text[]) returning 1", [wsId, memberId, roles]);
    if (!rows[0]) throw new HttpError(404, memberId === user.id ? "Anda bukan anggota ruang ini." : "Anggota tidak ditemukan.");
    await q("update sessions set workspace_id = null where user_id = $1 and workspace_id = $2", [memberId, wsId]);
    await q("delete from push_subscriptions where user_id = $1 and actor_id = $2", [wsId, memberId]);
  });
}

export async function renameWorkspace(user: SessionUser, wsId: string, name: string): Promise<void> {
  await withOwner(async (q) => {
    await assertOwner(q, user, wsId);
    await q("update profiles set full_name = $2 where id = $1", [wsId, name]);
  });
}

/** Hapus ruang beserta SELURUH datanya (permanen). Hanya pemilik, dan harus mengetik nama ruang. */
export async function deleteWorkspace(user: SessionUser, wsId: string, confirmName: string): Promise<void> {
  await withOwner(async (q) => {
    await assertOwner(q, user, wsId);
    const [p] = await q<{ name: string | null; is_workspace: boolean }>("select p.full_name as name, u.is_workspace from profiles p join users u on u.id = p.id where p.id = $1", [wsId]);
    if (!p?.is_workspace) throw new HttpError(404, "Ruang tidak ditemukan.");
    if ((p.name ?? "").trim() !== confirmName.trim()) throw new HttpError(400, "Nama ruang yang diketik tidak sama.");
    await q("delete from users where id = $1 and is_workspace", [wsId]);
  });
}

/** Buat ruang baru (Bersama / Bisnis). Ruang adalah pemilik data tersendiri; pembuatnya menjadi pemilik. */
export async function createWorkspace(user: SessionUser, name: string, kind: Exclude<WorkspaceKind, "personal">): Promise<WorkspaceInfo> {
  return withOwner(async (q) => {
    const [n] = await q<{ n: number }>("select count(*)::int as n from workspace_members where member_id = $1 and role = 'owner'", [user.id]);
    if (n.n >= MAX_OWNED_WORKSPACES) throw new HttpError(409, "Maksimal 10 ruang yang Anda miliki.");
    const [me] = await q<{ timezone: string; language: string }>("select timezone, language from profiles where id = $1", [user.id]);
    const id = randomUUID();
    // email sintetis di domain .invalid + hash bukan scrypt: baris ini tidak mungkin dipakai login
    await q("insert into users (id, email, password_hash, is_workspace) values ($1, $2, 'workspace', true)", [id, `ws-${id}@workspace.invalid`]);
    await q("update profiles set full_name = $2, workspace_kind = $3, timezone = $4, language = $5 where id = $1", [id, name, kind, me?.timezone ?? "Asia/Jakarta", me?.language ?? "id"]);
    await q("insert into workspace_members (workspace_id, member_id, role, status, approved_at, invited_by) values ($1, $2, 'owner', 'active', now(), $2)", [id, user.id]);
    const wl = await loadWorkspaces(q, user.id);
    return wl.list.find((w) => w.id === id)!;
  });
}
