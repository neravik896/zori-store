import Admin from "@/components/Admin";
import { live, cloud } from "@/lib/runtime";
import "./admin.css";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Керування · ZORI STORE",
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Admin
      demo={!live}
      ready={
        live || (!cloud && (process.env.DEMO_ADMIN_PASSWORD || "").length >= 12)
      }
    />
  );
}
