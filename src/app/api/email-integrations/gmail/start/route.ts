import { authorizationUrl, personal } from "@/server/gmail";

export const runtime = "nodejs";

export const POST = personal(async ({ user }) => ({ url: authorizationUrl(user.id) }));
