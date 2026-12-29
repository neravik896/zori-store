import { drain } from "@/lib/telegram";
import { live } from "@/lib/db";
import { equal } from "@/lib/orders";
export async function POST(req: Request) {
  if (
    !live ||
    !equal(
      req.headers.get("x-zori-worker") || "",
      process.env.TELEGRAM_WEBHOOK_SECRET || "",
    )
  )
    return new Response(null, { status: 403 });
  await drain();
  return new Response(null, { status: 204 });
}
