import { after } from "next/server";
import { drain, ingest, sendOrders } from "@/lib/telegram";
import { equal } from "@/lib/orders";
import { live } from "@/lib/db";
import { fail, respond } from "@/lib/security";
export async function POST(req: Request) {
  if (
    !live ||
    !process.env.TELEGRAM_BOT_TOKEN ||
    !equal(
      req.headers.get("x-telegram-bot-api-secret-token") || "",
      process.env.TELEGRAM_WEBHOOK_SECRET || "",
    )
  )
    return new Response(null, { status: 403 });
  try {
    const status = await ingest(await req.json());
    if (status === "linked") after(sendOrders);
    if (status === "queued")
      after(async () => {
        await new Promise((r) => setTimeout(r, 3200));
        await drain();
      });
    return respond({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
