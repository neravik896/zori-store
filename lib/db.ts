import type { Transaction, PGlite } from "@electric-sql/pglite";
import type postgres from "postgres";
import { readFile } from "node:fs/promises";
import {
  defaults,
  type Category,
  type Settings,
  type Product,
  type Store,
  type Variant,
} from "./model";

import { openCard } from "./transfer";
import { live, preview, site } from "./runtime";
export { live, site };
export async function transferCard(q: Query = query) {
  if (!live) return;
  const [row] = await q("select sealed from zori_transfer where id=1");
  return row && openCard(row.sealed);
}
export const canPay = () =>
  !!(
    live &&
    process.env.LIQPAY_ENABLED === "true" &&
    process.env.LIQPAY_PUBLIC_KEY &&
    process.env.LIQPAY_PRIVATE_KEY &&
    site.startsWith("https://")
  );
export class Issue extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export type Query = <T = Record<string, any>>(
  sql: string,
  args?: any[],
) => Promise<T[]>;
type Db = {
  query: Query;
  transaction: <T>(fn: (q: Query) => Promise<T>) => Promise<T>;
};
const runtime = globalThis as typeof globalThis & { zori?: Promise<Db> };
function localQuery(pg: PGlite | Transaction): Query {
  return async <T>(sql: string, args: any[] = []) =>
    (await pg.query<T>(sql, args)).rows;
}
async function connect(): Promise<Db> {
  if (live) {
    const uri = process.env.DATABASE_URL;
    if (
      !uri ||
      new URL(uri).pathname !== "/zori" ||
      new URL(uri).username !== "zori_owner" ||
      !site.startsWith("https://")
    )
      throw Error("Live configuration incomplete");
    const { default: makePool } = await import("postgres");
    const db = makePool(uri, {
      ssl: "verify-full",
      prepare: false,
      max: 3,
      idle_timeout: 15,
      connect_timeout: 10,
    });
    try {
      const [identity] = await db.unsafe(
        "select store from zori_installation where id=1",
      );
      if (identity?.store !== "ZORI STORE") throw Error();
    } catch {
      await db.end();
      throw Error("ZORI database identity check failed");
    }
    const wrap =
      (sql: postgres.Sql | postgres.TransactionSql): Query =>
      async <T>(s: string, a: any[] = []) =>
        Array.from(
          await sql
            .unsafe(s, a)
            .signal(
              /^\s*select/i.test(s) && sql === db
                ? AbortSignal.timeout(10000)
                : undefined,
            ),
        ) as T[];
    return {
      query: wrap(db),
      transaction: <T>(fn: (q: Query) => Promise<T>) =>
        db.begin((t) => fn(wrap(t))) as Promise<T>,
    };
  }
  if (preview) throw new Issue("Демо без бази даних", 503);
  const { PGlite } = await import("@electric-sql/pglite");
  const pg = new PGlite();
  await pg.exec(
    await readFile(process.cwd() + "/database/migrations/001_zori.sql", "utf8"),
  );
  await pg.exec(
    await readFile(
      process.cwd() + "/database/migrations/002_replies.sql",
      "utf8",
    ),
  );
  await pg.exec(
    await readFile(
      process.cwd() + "/database/migrations/003_transfer.sql",
      "utf8",
    ),
  );
  return {
    query: localQuery(pg),
    transaction: (fn) => pg.transaction((tx) => fn(localQuery(tx))),
  };
}
function get() {
  return (runtime.zori ??= connect().catch((e) => {
    delete runtime.zori;
    throw e;
  }));
}
export const query: Query = async <T>(sql: string, args: any[] = []) =>
  (await get()).query<T>(sql, args);
export const tx = async <T>(fn: (q: Query) => Promise<T>) =>
  (await get()).transaction(fn);
export async function settings(
  q: Query = query,
  admin = false,
): Promise<Settings> {
  const [[row], banners] = await Promise.all([
    q("select data from store_settings where id=1"),
    q<Settings["banners"][number]>(
      "select title,label,url,image from banners order by position limit 8",
    ),
  ]);
  const s = {
    ...defaults,
    ...row?.data,
    banners: banners.length ? banners : defaults.banners,
  };
  if (live) {
    s.advance = !!(s.advance && s.deposit > 0 && (await transferCard(q)));
    s.online = s.online && canPay();
    if (!s.advance) s.deposit = 0;
  }
  if (!admin) {
    s.rules = "";
    s.online = s.online && canPay();
  }
  return s;
}
export const availableStock =
  "exists (select 1 from product_variants av join inventory ai on av.id=ai.variant where av.product=p.id and av.enabled and (ai.stock is null or ai.stock>0))";
export async function products(
  q: Query = query,
  admin = false,
  search = "",
  mode: "full" | "home" | "suggest" | "cart" = "full",
  variantIds: string[] = [],
) {
  if (preview) {
    const { previewSearch } = await import("./preview");
    const result = previewSearch(search);
    return mode === "suggest" ? result.slice(0, 10) : result;
  }
  const compact = mode !== "full";
  // Limit IDs before aggregating images and stock. Only these shelves appear on /.
  const source =
    mode === "home"
      ? `(select * from products where id in (
  (select id from products p where status='active' and ${availableStock} and fresh order by created desc,id limit 4)
  union (select id from products p where status='active' and ${availableStock} order by sales desc,created desc,id limit 4)
  union (select id from products p where status='active' and ${availableStock} and old>price order by created desc,id limit 4)
 ))`
      : mode === "cart"
        ? `(select * from products where id in (select product from product_variants where id in (select jsonb_array_elements_text($2::text::jsonb))))`
        : "products";

  const sql = `select p.id,slug,p.name,coalesce(p.brand,'') brand,p.category,sku,${compact ? "'' as description,'' as chart" : "description,chart"},price,old,status,sales,fresh, ${admin ? "sync,source,version,(select min(message_id)::int from telegram_posts where group_key=p.source) post,(select note from sync_logs where key=p.source and status in ('draft','review') order by id desc limit 1) as \"reviewNote\"," : "false as sync,"}
 coalesce((select json_agg(url order by position) from product_images where product=p.id ${compact ? "and position<2" : ""}),'[]') images,
 coalesce((select json_agg(json_build_object('id',v.id,'size',size,'color',color,'stock',stock) order by v.id) from product_variants v join inventory i on v.id=i.variant where product=p.id and enabled),'[]') variants
 from ${source} p join categories c on p.category=c.id where ${admin ? "true" : "status='active' and " + availableStock}
 and ($1='' or position(lower($1) in lower(concat_ws(' ',p.name,brand,sku,c.name,description)))>0) order by p.created desc,p.id ${mode === "suggest" ? "limit 10" : ""}`;
  return q<Product>(
    sql,
    mode === "cart"
      ? [search.trim(), JSON.stringify(variantIds)]
      : [search.trim()],
  );
}
export async function catalogRevision(q: Query = query) {
  const [row] = await q("select revision from catalog_revision where id=1");
  return String(row.revision);
}
let cached: { key: string; data: Store } | undefined;
export async function store(admin = false): Promise<Store> {
  if (preview) return (await import("./preview")).previewStore();
  const revision = !admin && live ? await catalogRevision() : "";
  if (revision && cached?.key === revision) return cached.data;
  const [list, categories, s] = await Promise.all([
    products(query, admin),
    query<Category>("select id,name,image from categories order by position"),
    settings(query, admin),
  ]);
  const data = {
    products: list,
    categories,
    settings: s,
    demo: !live,
    revision,
  };
  if (revision) cached = { key: revision, data };
  return data;
}
export async function saveProduct(
  q: Query,
  p: Product,
  kind: "seed" | "manual" | "telegram" = "manual",
) {
  const [current] = await q(
    "select version,sync,last_supply from products where id=$1 for update",
    [p.id],
  );
  if (current && kind === "manual" && current.version !== p.version)
    throw new Issue(
      "Дані змінилися. Оновіть сторінку, щоб перевірити залишки.",
      409,
    );
  if (current && kind === "telegram" && !current.sync) return;
  if (p.brand)
    await q("insert into brands(name) values($1) on conflict do nothing", [
      p.brand,
    ]);
  await q(
    `insert into products(id,slug,name,brand,category,sku,description,chart,price,old,status,sales,fresh,sync,source)
 values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
 on conflict(id) do update set name=$3,brand=$4,category=$5,sku=$6,description=$7,chart=$8,price=$9,old=$10,status=$11,fresh=$13,sync=$14,version=products.version+1`,
    [
      p.id,
      p.slug,
      p.name,
      p.brand || null,
      p.category,
      p.sku,
      p.description,
      p.chart,
      p.price,
      p.old,
      p.status,
      kind === "seed" ? p.sales : 0,
      p.fresh,
      p.sync,
      p.source || null,
    ],
  );
  await q("delete from product_images where product=$1", [p.id]);
  for (const [n, url] of p.images.entries())
    await q("insert into product_images values($1,$2,$3)", [p.id, n, url]);
  await q("update product_variants set enabled=false where product=$1", [p.id]);
  for (const [n, v] of p.variants.entries()) {
    const [prev] = await q<Variant>(
      "select id,size,color,stock from product_variants join inventory on variant=id where product=$1 and size=$2 and color=$3",
      [p.id, v.size, v.color],
    );
    const id =
      prev?.id ||
      (kind === "seed"
        ? v.id
        : p.id + "-" + String(n).padStart(3, "0") + "-" + crypto.randomUUID());
    if (!prev)
      await q(
        "insert into product_variants(id,product,size,color) values ($1,$2,$3,$4)",
        [id, p.id, v.size, v.color],
      );
    else await q("update product_variants set enabled=true where id=$1", [id]);
    if (prev && kind === "telegram") {
      const priorSupply =
        current?.last_supply?.[JSON.stringify([v.size, v.color])];
      // Replaying a price or photo edit must never restore units already ordered.
      if (v.stock === null || v.stock === priorSupply) continue;
    }
    await q(
      "insert into inventory values($1,$2) on conflict(variant) do update set stock=$2",
      [id, v.stock],
    );
    if (v.stock !== prev?.stock)
      await q(
        "insert into inventory_movements(variant,delta,reason) values($1,$2,$3)",
        [id, (v.stock || 0) - (prev?.stock || 0), kind],
      );
  }
  if (kind === "telegram") {
    const supply = Object.fromEntries(
      p.variants.map((v) => [JSON.stringify([v.size, v.color]), v.stock]),
    );
    await q("update products set last_supply=$2::text::jsonb where id=$1", [
      p.id,
      JSON.stringify(supply),
    ]);
  }
}

export async function homeStore(q: Query = query): Promise<Store> {
  const revision = live ? await catalogRevision(q) : "";
  const [list, categories, s] = await Promise.all([
    products(q, false, "", "home"),
    q<Category>(
      "select id,name,image from categories order by position limit 100",
    ),
    settings(q),
  ]);
  return { products: list, categories, settings: s, demo: !live, revision };
}
