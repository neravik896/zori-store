import { createHash, timingSafeEqual } from "node:crypto";
import {
  transferCard,
  canPay,
  live,
  site,
  query,
  Query,
  settings,
  Issue,
  tx,
} from "./db";
import { Line, Receipt, Order, OrderState } from "./model";
import { orderSchema } from "./validation";
export function equal(a: string, b: string) {
  return (
    !!a &&
    !!b &&
    Buffer.byteLength(a) === Buffer.byteLength(b) &&
    timingSafeEqual(Buffer.from(a), Buffer.from(b))
  );
}
export async function promo(code: string, q: Query = query, lock = false) {
  if (!code) return 0;
  const [r] = await q(
    "select percent from promo_codes where code=$1 and (expires is null or expires>=(now() at time zone 'Europe/Kyiv')::date) and (max_uses is null or max_uses>uses)" +
      (lock ? " for update" : ""),
    [code],
  );
  if (!r) throw new Issue("Промокод недійсний або вичерпаний");
  return Number(r.percent);
}
async function quote(q: Query, lines: Line[], code: string) {
  const items = [];
  let sum = 0;
  for (const line of [...lines].sort((a, b) => a.id.localeCompare(b.id))) {
    const [r] = await q<{
      image: string;
      product: string;
      name: string;
      price: number;
      color: string;
      size: string;
      stock: number | null;
    }>(
      `select (select url from product_images where product=p.id order by position limit 1) image,v.product,p.name,p.price,v.color,v.size,i.stock from product_variants v join products p on p.id=product join inventory i on i.variant=v.id where v.id=$1 and enabled and p.status='active' for update of p,i`,
      [line.id],
    );
    if (!r || (r.stock !== null && r.stock < line.qty))
      throw new Issue("Залишки змінилися. Оновіть кошик.", 409);
    items.push({ ...line, ...r });
    sum += r.price * line.qty;
  }
  const discount = Math.floor((sum * (await promo(code, q, true))) / 100);
  if (sum > 1_000_000_000) throw new Issue("Перевищено максимальну суму");
  return { items, discount, total: sum - discount };
}
function signature(data: string) {
  const k = process.env.LIQPAY_PRIVATE_KEY!;
  return createHash("sha3-256")
    .update(k + data + k)
    .digest("base64");
}
async function receipt(o: Record<string, any>, q: Query): Promise<Receipt> {
  const r: Receipt = {
    number: o.id,
    total: o.total,
    method: o.method,
    deposit: o.deposit,
  };
  if (live && o.method === "advance" && !o.paid && o.state === "new") {
    r.transferCard = await transferCard(q);
    if (!r.transferCard)
      throw new Issue(
        "Передоплата тимчасово недоступна. Напишіть @Zoristoreua у Telegram.",
        503,
      );
  }
  if (o.method === "online" && canPay() && !o.paid && o.state !== "cancelled") {
    const data = Buffer.from(
      JSON.stringify({
        version: 7,
        public_key: process.env.LIQPAY_PUBLIC_KEY,
        action: "pay",
        amount: o.total,
        currency: "UAH",
        description: "ZORI STORE №" + o.id,
        order_id: "zori-" + o.id,
        server_url: site + "/api/liqpay",
        result_url: site + "/success",
      }),
    ).toString("base64");
    r.payment = { data, signature: signature(data) };
  }
  return r;
}
export async function placeOrder(input: unknown) {
  const { cart, customer, code, method, request, total } =
    orderSchema.parse(input);
  const fingerprint = createHash("sha256")
    .update(JSON.stringify({ cart, customer, code, method, total }))
    .digest("hex");
  return tx(async (q) => {
    await q("select pg_advisory_xact_lock(hashtext($1))", [request]);
    const [prior] = await q("select * from orders where request_id=$1", [
      request,
    ]);
    if (prior) {
      if (prior.fingerprint !== fingerprint)
        throw new Issue(
          "Дані змінилися. Перевірте попереднє замовлення перед повтором.",
          409,
        );
      return receipt(prior, q);
    }
    if (live) {
      const channel = process.env.TELEGRAM_CHANNEL_ID;
      if (
        channel !== "-1003943331997" ||
        !process.env.TELEGRAM_BOT_TOKEN?.startsWith("9243951362:") ||
        !process.env.TELEGRAM_WEBHOOK_SECRET ||
        !(await q("select 1 from telegram_manager where channel=$1", [channel]))
          .length
      )
        throw new Issue(
          "Замовлення на сайті тимчасово недоступні. Напишіть @Zoristoreua у Telegram.",
          503,
        );
    }
    const s = await settings(q);
    if (!s[method] || (method === "online" && !canPay()))
      throw new Issue("Цей метод оплати недоступний");
    const calculated = await quote(q, cart, code);
    if (total !== calculated.total)
      throw new Issue("Ціни змінилися. Оновіть кошик і перевірте суму.", 409);
    const [o] = await q(
      `insert into orders(request_id,fingerprint,customer,method,total,code,discount,deposit) values($1,$2,$3::text::jsonb,$4,$5,$6,$7,$8) returning *`,
      [
        request,
        fingerprint,
        JSON.stringify(customer),
        method,
        total,
        code,
        calculated.discount,
        method === "advance" ? Math.min(total, s.deposit) : 0,
      ],
    );
    for (const i of calculated.items) {
      if (i.stock !== null)
        await q("update inventory set stock=stock-$2 where variant=$1", [
          i.id,
          i.qty,
        ]);
      await q(
        "update products set sales=sales+$2,version=version+1 where id=$1",
        [i.product, i.qty],
      );
      await q("insert into order_items values($1,$2,$3,$4,$5,$6,$7,$8)", [
        o.id,
        i.id,
        i.name,
        i.size,
        i.color,
        i.price,
        i.qty,
        i.image,
      ]);
      await q(
        "insert into inventory_movements(variant,order_id,delta,reason) values($1,$2,$3,$4)",
        [
          i.id,
          o.id,
          i.stock === null ? 0 : -i.qty,
          i.stock === null ? "untracked" : "reserve",
        ],
      );
    }
    if (code)
      await q("update promo_codes set uses=uses+1 where code=$1", [code]);
    if (method === "online")
      await q("insert into payments(order_id,amount) values($1,$2)", [
        o.id,
        total,
      ]);
    if (live) await q("insert into outbox(order_id) values($1)", [o.id]);
    return receipt(o, q);
  });
}
export async function changeOrder(
  q: Query,
  id: number,
  state: OrderState,
  ttn?: string,
  paid?: boolean,
) {
  const [o] = await q("select * from orders where id=$1 for update", [id]);
  if (!o) throw new Issue("Замовлення не знайдено", 404);
  if (o.state === "cancelled" && state !== o.state)
    throw new Issue("Скасоване замовлення не можна відновити");
  if (state === "cancelled" && o.state !== "cancelled") {
    for (const i of await q(
      "select oi.*,exists(select 1 from inventory_movements m where m.order_id=oi.order_id and m.variant=oi.variant and m.reason='untracked') as untracked from order_items oi where oi.order_id=$1 order by oi.variant",
      [id],
    )) {
      if (!i.untracked)
        await q("update inventory set stock=stock+$1 where variant=$2", [
          i.qty,
          i.variant,
        ]);
      await q(
        "update products set sales=greatest(0,sales-$1),version=version+1 where id=(select product from product_variants where id=$2)",
        [i.qty, i.variant],
      );
      await q(
        "insert into inventory_movements(variant,order_id,delta,reason) values($1,$2,$3,'cancel')",
        [i.variant, id, i.untracked ? 0 : i.qty],
      );
    }
    if (o.code)
      await q("update promo_codes set uses=greatest(0,uses-1) where code=$1", [
        o.code,
      ]);
  }
  await q("update orders set state=$2,ttn=$3,paid=$4 where id=$1", [
    id,
    state,
    ttn ?? o.ttn,
    o.method === "online" ? o.paid : (paid ?? o.paid),
  ]);
}
export async function paymentCallback(form: FormData) {
  const data = String(form.get("data") || "");
  if (!canPay() || !equal(String(form.get("signature") || ""), signature(data)))
    throw new Issue("Недійсний підпис", 403);
  const event = JSON.parse(Buffer.from(data, "base64").toString());
  if (
    event.public_key !== process.env.LIQPAY_PUBLIC_KEY ||
    event.currency !== "UAH" ||
    !/^zori-\d+$/.test(event.order_id)
  )
    throw new Issue("Недійсна оплата");
  await tx(async (q) => {
    const id = +event.order_id.split("-")[1];
    const [o] = await q(
      "select * from orders where id=$1 and method='online' for update",
      [id],
    );
    if (!o || Number(event.amount) !== o.total)
      throw new Issue("Сума не збігається");
    if (event.status === "success" && event.payment_id && !o.paid) {
      await q(
        "update payments set status='success',reference=$2,updated=now() where order_id=$1",
        [id, String(event.payment_id)],
      );
      await q("update orders set paid=true where id=$1", [id]);
    }
  });
}
export function orders(id?: number) {
  return query<Order>(
    `select id,customer,total,method,deposit,paid,ttn,state,created,
 (select json_agg(json_build_object('image',image,'name',name,'price',price,'qty',qty,'size',size,'color',color)) from order_items where order_id=o.id) items
 from orders o ${id ? "where id=$1" : ""} order by created desc`,
    id ? [id] : [],
  );
}
