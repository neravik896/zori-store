import { z } from "zod";
import { products, query, Issue, catalogRevision, live } from "@/lib/db";
import { nova } from "@/lib/nova";
import { placeOrder, paymentCallback, promo } from "@/lib/orders";
import { fail, respond, origin, rate, login, logout } from "@/lib/security";
import { after } from "next/server";
import { preview } from "@/lib/runtime";
type Params = { params: Promise<{ action: string }> };
export async function GET(req: Request, { params }: Params) {
  try {
    if (live && (await params).action === "revision")
      return respond({ revision: await catalogRevision() });
    if ((await params).action !== "search") throw new Issue("Не знайдено", 404);
    await rate(req, "search", 120);
    const term = z
      .string()
      .trim()
      .min(1)
      .max(80)
      .parse(new URL(req.url).searchParams.get("q"));
    return respond(await products(query, false, term, "suggest"));
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request, { params }: Params) {
  try {
    const { action } = await params;
    if (Number(req.headers.get("content-length")) > 50000)
      throw new Issue("Забагато даних", 413);
    if (action === "liqpay") {
      await paymentCallback(await req.formData());
      return respond(true);
    }
    origin(req);
    if (!["login", "logout", "nova", "promo", "orders"].includes(action))
      throw new Issue("Не знайдено", 404);
    await rate(
      req,
      action,
      action === "login" ? 6 : action === "orders" ? 10 : 50,
    );
    const data = await req.json();
    if (action === "login") return respond(await login(data));
    if (action === "logout") return respond(await logout());
    if (action === "nova") return respond(await nova(data));
    if (action === "promo")
      return respond({
        percent: await (
          preview ? (await import("@/lib/preview")).previewDiscount : promo
        )(z.string().trim().min(1).max(32).toUpperCase().parse(data.code)),
      });
    if (preview)
      return respond((await import("@/lib/preview")).previewOrder(data));
    const order = await placeOrder(data);
    after(async () => {
      await (await import("@/lib/telegram")).sendOrders();
    });
    return respond(order);
  } catch (e) {
    return fail(e);
  }
}
