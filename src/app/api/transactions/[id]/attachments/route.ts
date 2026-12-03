import { route } from "@/server/http";

export const runtime = "nodejs";

export const GET = route<{ id: string }>(async ({ q, params }) => ({
  files: await q("select id, file_name, mime_type, size_bytes from attachments where transaction_id = $1::uuid order by created_at", [params.id]),
}));
