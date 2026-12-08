import { personal, status } from "@/server/gmail";

export const runtime = "nodejs";

export const GET = personal(({ user }) => status(user.id));
