import { z } from "zod";
import {
  store,
  query,
  tx,
  saveProduct,
  canPay,
  transferCard,
  Issue,
} from "@/lib/db";
import { auth, fail, respond, rate, origin } from "@/lib/security";
import {
  productSchema,
  categorySchema,
  promoSchema,
  settingSchema,
} from "@/lib/validation";
import { changeOrder, orders } from "@/lib/orders";
import { importGroup, botStatus, channel, processOne } from "@/lib/telegram";
import { saveImage } from "@/lib/photos";
export async function GET() {
  try {
    await auth();
    const [s, list, promos, logs, posts, queue, pending] = await Promise.all([
      store(true),
      orders(),
      query("select * from promo_codes order by code"),
      query("select * from sync_logs order by id desc limit 100"),
      query("select message_id from telegram_posts"),
      query(
        "select count(*) as count from telegram_media_groups where status in ('pending','working')",
      ),
      query("select count(*) as count from outbox where not sent"),
    ]);
    return respond({
      ...s,
      orders: list,
      promos,
      logs,
      channel,
      known: posts.map((p) => Number(p.message_id)),
      canPay: canPay(),
      queue: Number(queue[0].count),
      pending: Number(pending[0].count),
    });
  } catch (e) {
    return fail(e);
  }
}
const id = z.string().min(1).max(180);
export async function POST(req: Request) {
  try {
    origin(req);
    await auth();
    await rate(req, "admin", 240);
    if (Number(req.headers.get("content-length")) > 4200000)
      throw new Issue("Максимум 4 МБ за запит");
    if (req.headers.get("content-type")?.startsWith("multipart/form-data")) {
      const file = (await req.formData()).get("image");
      if (!(file instanceof File) || file.size > 4000000)
        throw new Issue("Оберіть фото до 4 МБ");
      return respond({
        url: await saveImage(Buffer.from(await file.arrayBuffer())),
      });
    }
    const { action, data } = await req.json();
    switch (action) {
      case "bot":
        return respond({ status: await botStatus() });
      case "product": {
        const product = productSchema.parse(data);
        if (product.status === "sold" || product.status === "hidden")
          product.sync = false;
        await tx((q) => saveProduct(q, product));
        break;
      }
      case "delete": {
        const value = id.parse(data);
        await tx(async (q) => {
          await q("select id from products where id=$1 for update", [value]);
          if (
            (
              await q(
                "select 1 from order_items join product_variants v on v.id=variant join orders o on o.id=order_id where v.product=$1 and o.state not in ('done','cancelled')",
                [value],
              )
            ).length
          )
            throw new Issue("Є активні замовлення. Спочатку приховайте товар.");
          await q(
            "update telegram_media_groups set archived=true where key=(select source from products where id=$1)",
            [value],
          );
          await q("delete from products where id=$1", [value]);
        });
        break;
      }
      case "bulk": {
        const { ids, status } = z
          .object({
            ids: z.array(id).min(1).max(500),
            status: z.enum(["hidden", "draft", "sold"]),
          })
          .parse(data);
        await tx(async (q) => {
          for (const product of ids.sort())
            await q(
              "update products set status=$2,version=version+1,sync=case when $2 in ('hidden','sold','draft') then false else sync end where id=$1",
              [product, status],
            );
        });
        break;
      }
      case "category": {
        const v = categorySchema.parse(data);
        await query(
          "insert into categories(id,name,image) values($1,$2,$3) on conflict(id) do update set name=$2,image=$3",
          [v.id, v.name, v.image],
        );
        break;
      }
      case "removeCategory":
        await query("delete from categories where id=$1", [id.parse(data)]);
        break;
      case "promo": {
        const v = promoSchema.parse(data);
        await query(
          "insert into promo_codes(code,percent,expires,max_uses) values($1,$2,$3,$4) on conflict(code) do update set percent=$2,expires=$3,max_uses=$4",
          [v.code, v.percent, v.expires, v.max_uses],
        );
        break;
      }
      case "removePromo":
        await query("delete from promo_codes where code=$1", [id.parse(data)]);
        break;
      case "order": {
        const o = z
          .object({
            id: z.int().positive(),
            state: z.enum(["new", "confirmed", "sent", "cancelled", "done"]),
            paid: z.boolean(),
            ttn: z.string().trim().max(50),
          })
          .parse(data);
        await tx((q) => changeOrder(q, o.id, o.state, o.ttn, o.paid));
        break;
      }
      case "settings": {
        const { banners, ...s } = settingSchema.parse(data);
        if (s.advance && !(await transferCard()))
          throw new Issue("Спочатку підтвердьте реквізити на сервері");
        if (s.online && !canPay())
          throw new Issue("Спочатку підключіть LiqPay на сервері");
        await tx(async (q) => {
          await q(
            "insert into store_settings values(1,$1::text::jsonb) on conflict(id) do update set data=excluded.data",
            [JSON.stringify(s)],
          );
          await q("delete from banners");
          for (const [n, b] of banners.entries())
            await q("insert into banners values($1,$2,$3,$4,$5)", [
              n,
              b.image,
              b.title,
              b.label,
              b.url,
            ]);
        });
        break;
      }
      case "import":
        return respond({ status: await importGroup(data) });
      case "retry": {
        const changed = await query(
          "update telegram_media_groups set due=now(),attempts=0,status='pending',version=version+1 where key=$1 returning key",
          [id.parse(data)],
        );
        if (!changed.length) throw new Issue("Публікацію не знайдено");
        await processOne();
        break;
      }
      default:
        throw new Issue("Невідома дія");
    }
    return respond({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
