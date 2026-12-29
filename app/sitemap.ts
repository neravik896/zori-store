import { site, query, live, availableStock } from "@/lib/db";
export const dynamic = "force-dynamic";
export default async function sitemap() {
  return live
    ? [
        "",
        "/catalog",
        "/new",
        "/sale",
        "/contacts",
        "/delivery",
        "/returns",
        "/privacy",
        ...(
          await query<{ slug: string }>(
            `select slug from products p where status='active' and ${availableStock} order by id limit 49992`,
          )
        ).map((p) => "/product/" + p.slug),
      ].map((path) => ({ url: site + path }))
    : [];
}
