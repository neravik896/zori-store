import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/oswald";
import "@fontsource/anton/latin-400.css";
import "./globals.css";
import { site, live } from "@/lib/runtime";
export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: "ZORI STORE — Одягну тебе на будь-який сезон",
  description:
    "Магазин вуличного одягу. Худі, футболки, куртки, джинси, взуття та аксесуари.",
  robots: live ? undefined : { index: false, follow: false },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="uk">
      <body>{children}</body>
    </html>
  );
}
