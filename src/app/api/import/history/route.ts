import { route } from "@/server/http";

export const runtime = "nodejs";

export const GET = route(async ({ q }) => ({
  rows: await q(
    `select h.id, h.file_name, h.row_count, h.imported_count, h.skipped_count, h.created_at, a.name as account_name,
            (select count(*) from transactions t where t.import_id = h.id) as remaining
       from import_history h left join accounts a on a.id = h.account_id
      order by h.created_at desc limit 50`),
}));
