import { notFound } from "next/navigation";
import { cache } from "react";
import { store, query, site, live } from "@/lib/db";
import { preview } from "@/lib/runtime";
import Shop from "@/components/Shop";
import { titles } from "@/lib/pages";
export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string>>;
};
const data = cache(() => store());
export async function generateMetadata({ params }: Props) {
  const { path = [] } = await params;
  const { settings: s, products } = await data(),
    p =
      (path[0] === "product" && products.find((p) => p.slug === path[1])) ||
      null;
  const title =
    (p?.name || titles[path[0]] || "Одягну тебе на будь-який сезон") +
    " — " +
    s.name;
  const description =
    p?.description.slice(0, 160) ||
    "Вуличний одяг, взуття та аксесуари. Одягну тебе на будь-який сезон.";
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: site + "/" + path.join("/"),
      images: [p?.images[0] || s.banners[0].image],
      locale: "uk_UA",
    },
    robots:
      !live || ["checkout", "favorites", "success"].includes(path[0])
        ? { index: false, follow: false }
        : undefined,
  };
}
export default async function Page({ params, searchParams }: Props) {
  const { path = [] } = await params,
    route = path[0],
    search = await searchParams,
    db = await data();
  const product = db.products.find((p) => p.slug === path[1]);
  if (
    route === "product"
      ? !product || path.length !== 2
      : path.length > 1 || !Object.hasOwn(titles, route)
  )
    notFound();
  const q = typeof search.q === "string" ? search.q.slice(0, 80) : "";
  const hits = q
    ? preview
      ? (await import("@/lib/preview")).previewSearch(q).map((p) => p.id)
      : (
          await query<{ id: string }>(
            `select p.id from products p join categories c on p.category=c.id
     where status='active' and position(lower($1) in lower(concat_ws(' ',p.name,brand,sku,c.name,description)))>0`,
            [q.trim()],
          )
        ).map((p) => p.id)
    : undefined;
  return (
    <Shop
      key={path.join("/") + JSON.stringify(search)}
      db={db}
      route={route}
      slug={path[1]}
      search={search}
      hits={hits}
    />
  );
}
