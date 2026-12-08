import { z } from "zod";
import { body, route } from "@/server/http";
import { loadRules } from "@/server/rules";
import { suggest } from "@/lib/rules";

export const runtime = "nodejs";

const Draft = z.object({
  kind: z.enum(["expense", "income"]),
  amount: z.number().positive().max(1e13),
  merchant: z.string().trim().max(200).nullish(),
  description: z.string().trim().max(300).nullish(),
});

/** Uji aturan terhadap contoh draf (tidak menyimpan apa pun). */
export const POST = route(async ({ req, q }) => ({ suggestion: suggest(await loadRules(q), await body(req, Draft)) }));
