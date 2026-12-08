import { deleteImportData, pendingImports, personal } from "@/server/gmail";

export const runtime = "nodejs";

export const GET = personal(async ({ user }) => ({ items: await pendingImports(user) }));
export const DELETE = personal(({ user }) => deleteImportData(user.id));
