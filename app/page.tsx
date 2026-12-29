import { cache } from "react";
import { connection } from "next/server";
import Shop from "@/components/Shop";
import { live, preview, site } from "@/lib/runtime";
import { defaults, defaultCategories, type Store } from "@/lib/model";

// Only local development needs to reflect mutable PGlite state immediately.
export const dynamic = "force-dynamic";
const home = cache(async (): Promise<Store> => {
  if (!live) {
    if (
      !preview &&
      (process.env.NODE_ENV === "development" ||
        process.env.DEMO_ADMIN_PASSWORD)
    ) {
      await connection();
      return (await import("@/lib/db")).store();
    }
    return {
      settings: defaults,
      categories: defaultCategories,
      products: (await import("@/lib/demo")).demoProducts,
      demo: true,
    };
  }
  const { homeStore } = await import("@/lib/db");
  return homeStore();
});
export async function generateMetadata() {
  const { settings: s } = await home();
  const title = s.name + " — Одягну тебе на будь-який сезон";
  return {
    title,
    openGraph: {
      title,
      url: site,
      images: ["/media/zori.png", s.banners[0].image],
      locale: "uk_UA",
    },
  };
}
export default async function Page() {
  return <Shop db={await home()} route="home" search={{}} />;
}
