import { route } from "@/server/http";
import { mailStatus } from "@/server/gmail";

export const runtime = "nodejs";

/** Status sambungan email (tanpa token). */
export const GET = route(async ({ user }) => ({ gmail: await mailStatus(user.dataId) }));
