export const dynamic="force-dynamic";
import { site, live } from "@/lib/runtime";
export default function robots() {
  return {
    rules: {
      userAgent: "*",
      disallow: live
        ? ["/admin", "/api/", "/checkout", "/success", "/favorites"]
        : ["/"],
    },
    sitemap: site + "/sitemap.xml",
  };
}
