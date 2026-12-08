import { z } from "zod";
import { connect, personal, status } from "@/server/gmail";
import { body } from "@/server/http";

export const runtime = "nodejs";

const Body = z.object({ code: z.string().min(1).max(2048), state: z.string().min(1).max(1024) });

export const POST = personal(async ({ req, user }) => {
  const b = await body(req, Body);
  await connect(user.id, b.code, b.state);
  return status(user.id);
});
