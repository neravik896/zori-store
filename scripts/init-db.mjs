import postgres from "postgres";
import { readFile } from "node:fs/promises";
const uri = process.env.DATABASE_URL;
if (
  !uri ||
  new URL(uri).pathname !== "/zori" ||
  new URL(uri).username !== "zori_owner"
)
  throw Error("Need isolated zori database");
const sql = postgres(uri, { ssl: "verify-full", prepare: false, max: 1 });
try {
  await sql.begin(async (q) => {
    const [info] =
      await q`select current_database() as db,current_user as role,count(*)::int as tables from pg_tables where schemaname='public'`;
    if (info.db !== "zori" || info.role !== "zori_owner" || info.tables)
      throw Error("Expected empty ZORI database");
    await q.unsafe(await readFile("database/migrations/001_zori.sql", "utf8"));
    await q.unsafe(
      await readFile("database/migrations/002_replies.sql", "utf8"),
    );
    await q.unsafe(
      await readFile("database/migrations/003_transfer.sql", "utf8"),
    );
    console.log(
      await q`select store, (select count(*) from products) as listings,(select count(*) from orders) as orders from zori_installation`,
    );
  });
} finally {
  await sql.end();
}
