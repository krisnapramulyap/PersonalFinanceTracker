import "server-only";
import { withOwner } from "./db";
import { getSessionUser, recordAttempt, tooManyAttempts, type SessionUser } from "./auth";
import { HttpError, assertSameOrigin } from "./http";
import { ALL_EDIT, normalizePermissions, type Permissions } from "@/lib/permissions";

export type HouseholdState =
  | { state: "none"; incoming: { id: string; fromName: string; fromEmail: string; permissions: Permissions } | null }
  | { state: "invited"; partnerEmail: string; permissions: Permissions }   // saya pemilik, menunggu persetujuan pasangan
  | { state: "active"; role: "owner" | "member"; partnerName: string; partnerEmail: string; permissions: Permissions };

/** Pengguna login (akun sebenarnya) untuk operasi akun gabungan; tautan dikelola server saja, tanpa akses RLS. */
export async function householdUser(req: Request): Promise<SessionUser> {
  assertSameOrigin(req);
  const user = await getSessionUser();
  if (!user) throw new HttpError(401, "Silakan masuk terlebih dahulu.");
  return user;
}

export async function householdState(userId: string): Promise<HouseholdState> {
  return withOwner(async (q) => {
    const rows = await q<{ id: string; owner_id: string; member_id: string; status: string; permissions: unknown; o_name: string; o_email: string; m_name: string; m_email: string }>(
      `select h.id, h.owner_id, h.member_id, h.status, h.permissions, coalesce(po.full_name, split_part(uo.email, '@', 1)) as o_name, uo.email as o_email,
              coalesce(pm.full_name, split_part(um.email, '@', 1)) as m_name, um.email as m_email
         from household_links h join users uo on uo.id = h.owner_id join users um on um.id = h.member_id
         left join profiles po on po.id = h.owner_id left join profiles pm on pm.id = h.member_id
        where h.owner_id = $1 or h.member_id = $1`, [userId]);
    const h = rows[0];
    if (!h) return { state: "none", incoming: null };
    const iAmOwner = h.owner_id === userId;
    const permissions = normalizePermissions(h.permissions);
    if (h.status === "active") return iAmOwner
      ? { state: "active", role: "owner", partnerName: h.m_name, partnerEmail: h.m_email, permissions }
      : { state: "active", role: "member", partnerName: h.o_name, partnerEmail: h.o_email, permissions };
    return iAmOwner ? { state: "invited", partnerEmail: h.m_email, permissions } : { state: "none", incoming: { id: h.id, fromName: h.o_name, fromEmail: h.o_email, permissions } };
  });
}

/** Pemilik mengundang pasangan lewat email; baru berlaku setelah pasangan menyetujui. */
export async function invitePartner(user: SessionUser, email: string, permissions: Permissions = ALL_EDIT): Promise<void> {
  if (await tooManyAttempts(`household:${user.id}`, 10, 60)) throw new HttpError(429, "Terlalu sering mencoba. Coba lagi sebentar.");
  await recordAttempt(`household:${user.id}`);
  await withOwner(async (q) => {
    const [mine] = await q("select 1 from household_links where owner_id = $1 or member_id = $1", [user.id]);
    if (mine) throw new HttpError(409, "Akun Anda sudah tergabung atau punya undangan aktif. Putuskan dulu bila ingin mengganti.");
    const [target] = await q<{ id: string }>("select id from users where lower(email) = $1", [email.toLowerCase()]);
    if (!target || target.id === user.id) throw new HttpError(404, "Akun dengan email itu tidak ditemukan. Pasangan perlu mendaftar dulu.");
    const [busy] = await q("select 1 from household_links where owner_id = $1 or member_id = $1", [target.id]);
    if (busy) throw new HttpError(409, "Akun itu sudah tergabung atau punya undangan lain.");
    await q("insert into household_links (owner_id, member_id, permissions) values ($1, $2, $3::jsonb)", [user.id, target.id, JSON.stringify(permissions)]);
  });
}

/** Pasangan yang diundang menyetujui / menolak. */
export async function respondInvite(user: SessionUser, accept: boolean): Promise<void> {
  await withOwner(async (q) => {
    const rows = accept
      ? await q("update household_links set status = 'active', approved_at = now() where member_id = $1 and status = 'pending' returning id", [user.id])
      : await q("delete from household_links where member_id = $1 and status = 'pending' returning id", [user.id]);
    if (!rows[0]) throw new HttpError(404, "Tidak ada undangan untuk Anda.");
  });
}

/** Putuskan / keluar / batalkan undangan (pemilik maupun pasangan, kapan saja). Perangkat push pasangan ikut dicabut dari data pemilik. */
export async function leaveHousehold(user: SessionUser): Promise<void> {
  await withOwner(async (q) => {
    const rows = await q<{ owner_id: string; member_id: string }>("delete from household_links where owner_id = $1 or member_id = $1 returning owner_id, member_id", [user.id]);
    if (!rows[0]) throw new HttpError(404, "Tidak ada akun gabungan.");
    await q("delete from push_subscriptions where user_id = $1 and actor_id = $2", [rows[0].owner_id, rows[0].member_id]);
  });
}

/** Pemilik mengatur bagian mana yang boleh diubah pasangan (kapan saja, juga saat undangan belum disetujui). */
export async function setPermissions(user: SessionUser, permissions: Permissions): Promise<void> {
  await withOwner(async (q) => {
    const rows = await q("update household_links set permissions = $2::jsonb where owner_id = $1 returning id", [user.id, JSON.stringify(permissions)]);
    if (!rows[0]) throw new HttpError(404, "Hanya pemilik data yang dapat mengatur izin.");
  });
}
