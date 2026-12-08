import { z } from "zod";
import { personal, resolveImport } from "@/server/gmail";
import { body } from "@/server/http";

export const runtime = "nodejs";

const Body = z.object({ status: z.enum(["confirmed", "ignored"]), account_id: z.uuid().nullish() });

export const PATCH = personal<{ id: string }>(async ({ req, user, params }) => {
  const b = await body(req, Body);
  await resolveImport(user.id, z.uuid().parse(params.id), b.status, b.account_id ?? null);
});
