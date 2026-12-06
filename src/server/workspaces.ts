import "server-only";
import { randomUUID } from "node:crypto";
import { withOwner } from "./db";
import { HttpError } from "./http";
import { loadWorkspaces, type WorkspaceInfo, type WorkspaceKind } from "./workspace-data";
import type { SessionUser } from "./auth";

export const MAX_OWNED_WORKSPACES = 10;

export interface WorkspaceState { active: WorkspaceInfo; list: WorkspaceInfo[] }

export async function workspaceState(user: SessionUser): Promise<WorkspaceState> {
  const wl = await withOwner((q) => loadWorkspaces(q, user.id));
  return { active: wl.list.find((w) => w.id === user.dataId) ?? user.workspace, list: wl.list };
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
