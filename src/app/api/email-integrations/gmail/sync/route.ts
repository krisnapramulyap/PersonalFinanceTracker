import { personal, sync } from "@/server/gmail";

export const runtime = "nodejs";
export const maxDuration = 60;

export const POST = personal(({ user }) => sync(user.id));
