import { test } from "node:test";
import assert from "node:assert/strict";
import {
  query,
  store,
  products,
  live,
  tx,
  saveProduct,
  homeStore,
} from "../lib/db";
import { placeOrder, orders, changeOrder } from "../lib/orders";
import { groupExport, recognize } from "../lib/parser";
import { channel, ingest, importGroup, processOne } from "../lib/telegram";
import { saveImage } from "../lib/photos";
import { readFile } from "node:fs/promises";
if (live) throw Error("Isolated mode only");
const caption =
  "Polo zip ✅\nБірки - присутні 🔍\nРозміри : S,M,L,XL\nДоставка: 1-2 дні 📦\n🔤Ціна:1️⃣7️⃣5️⃣0️⃣\n✅Для замовлення писати:@Zoristoreua";
const parse = (v: string) => recognize(v, ["/media/1.webp"], "test");
test("Current channel formats, numeric belts, stock notices and marketing exclusions", () => {
  const p = parse(caption).product;
  assert.equal(p.price, 1750);
  assert.equal(p.status, "active");
  assert.equal(p.variants.length, 4);
  assert.equal(p.description, "Бірки - присутні");
  assert.equal(
    recognize(caption, ["photo"], "test", undefined, "", undefined, false)
      .product.status,
    "draft",
  );
  assert.equal(
    parse("Ремінь Valentino\nРозміри : 105 , 110\nЦіна:8️⃣9️⃣9️⃣").product
      .variants[1].size,
    "110",
  );
  const deal = parse("Худі\nS-XL\nЦіна: 1250 🔜 1️⃣0️⃣9️⃣9️⃣").product;
  assert.equal(deal.price, 1099);
  assert.equal(deal.old, 1250);
  assert.equal(
    parse("Худі\nS-XL\nСтара ціна: 2500 грн\nЦіна: 1 200 ₴").product.old,
    2500,
  );
  for (const t of [
    "Конкурс",
    "Відгук",
    "Розіграш",
    "Реклама",
    "Графік роботи",
    "Відправки за тиждень",
  ])
    assert.equal(parse(t + "\n" + caption).ignore, true);
  for (const t of [
    "Худі\nM",
    "Худі\nЦіна:1234",
    "Шорти\nМ\nціна 1250\nПід замовлення",
    "Худі\nM\n900 грн\n850 грн",
  ])
    assert.equal(parse(t).product.status, "draft");
  assert.equal(parse("Худі\nM\n1050 грн\nПродано").product.status, "sold");
  const part = parse(
    "Футболка\nБірки - відсутні\nРозміри: (S продано)M✔️\nЦіна:290 грн",
  ).product;
  assert.equal(part.status, "active");
  assert.equal(part.variants[0].size, "M");
});
const item = (
  id: number,
  msg: number,
  text: string,
  edit = false,
  file = "f" + msg,
): any => ({
  update_id: id,
  [edit ? "edited_channel_post" : "channel_post"]: {
    message_id: msg,
    date: 101,
    edit_date: 101 + id,
    chat: { id: +channel },
    caption: text,
    media_group_id: "42",
    photo: [{ file_id: file, width: 900, height: 1200 }],
  },
});
const processGroup = async (f?: (id: string) => Promise<string>) => {
  await query(
    "update telegram_media_groups set due=now() where status='pending'",
  );
  return processOne(f || (async (file) => "/api/images/" + file));
};
const getProduct = async () =>
  (await products(query, true)).find((p) => p.source === channel + ":a42")!;
let orderId = 0;
test("Empty database, ordered albums, duplicate and stale events, retries, edits", async () => {
  assert.equal((await store()).products.length, 0);
  assert.equal(
    (
      await query(
        "select count(*)::int as n from pg_tables where schemaname='public' and not rowsecurity",
      )
    )[0].n,
    0,
  );
  assert.equal(
    await ingest({
      update_id: 7,
      channel_post: { ...item(7, 9, "").channel_post, chat: { id: -123 } },
    }),
    "ignored",
  );
  assert.equal(await ingest(item(1, 12, "")), "queued");
  assert.equal(await ingest(item(2, 11, caption)), "queued");
  assert.equal(await ingest(item(2, 11, caption)), "duplicate");
  await processGroup(async () => {
    throw Error("offline");
  });
  assert.equal(
    (await query("select status from telegram_media_groups"))[0].status,
    "pending",
  );
  await processGroup();
  const p = await getProduct();
  assert.deepEqual(p.images, ["/api/images/f11", "/api/images/f12"]);
  assert.equal((await homeStore()).products[0].id, p.id);
  await ingest(
    item(5, 11, "Худі\nКолір: синій\nM: 3\nL: 0\nЦіна: 1599", true, "new"),
  );
  await ingest(item(4, 11, caption, true));
  await processGroup();
  const after = await getProduct();
  assert.equal(after.id, p.id);
  assert.equal(after.price, 1599);
  assert.equal(after.images[0], "/api/images/new");
  assert.equal(after.variants[0].stock, 3);
  assert.equal((await products(query, false, "Худі")).length, 1);
});
test("Atomic checkout, price validation, reservation, captured image, cancellation and no double restock", async () => {
  const p = await getProduct(),
    v = p.variants[0];
  const form = {
    request: crypto.randomUUID(),
    cart: [{ id: v.id, qty: 2 }],
    customer: {
      first: "Тест",
      last: "Тест",
      phone: "0500000000",
      telegram: "",
      city: "Тест",
      region: "Тест",
      delivery: "Відділення",
      branch: "1",
      comment: "",
    },
    code: "",
    method: "cod",
    total: 3198,
    website: "",
  };
  await assert.rejects(placeOrder({ ...form, total: 2 }));
  await assert.rejects(placeOrder({ ...form, method: "advance" }));
  const ok = await placeOrder(form);
  orderId = ok.number;
  assert.equal((await placeOrder(form)).number, ok.number);
  assert.equal((await getProduct()).variants[0].stock, 1);
  assert.equal((await orders(orderId))[0].items[0].image, "/api/images/new");
  await assert.rejects(placeOrder({ ...form, request: crypto.randomUUID() }));
  await ingest(item(6, 11, "Худі\nКолір: синій\nM: 3\nL: 0\nЦіна: 1500", true));
  await processGroup();
  assert.equal((await getProduct()).variants[0].stock, 1);
  await tx((q) => changeOrder(q, orderId, "cancelled"));
  await tx((q) => changeOrder(q, orderId, "cancelled"));
  assert.equal((await getProduct()).variants[0].stock, 3);
});
test("Channel reply, sold, restored, hidden and archived posts keep order history", async () => {
  const reply = (u: number, text: string) => ({
    update_id: u,
    channel_post: {
      message_id: u + 100,
      date: 120 + u,
      chat: { id: +channel },
      text,
      reply_to_message: { message_id: 12 },
    },
  });
  assert.equal(await ingest(reply(11, "1299 🔥")), "price");
  assert.equal((await getProduct()).old, 1500);
  assert.equal((await getProduct()).price, 1299);
  await ingest(reply(12, "Продано"));
  assert.equal((await store()).products.length, 0);
  await ingest(item(45, 11, caption, true));
  await processGroup();
  assert.equal((await getProduct()).status, "active");
  await ingest(item(46, 11, "SOLD", true));
  await processGroup();
  assert.equal((await getProduct()).status, "sold");
  assert.equal((await getProduct()).price, 1750);
  const p = await getProduct();
  await tx((q) => saveProduct(q, { ...p, status: "hidden", sync: false }));
  await ingest(item(47, 11, caption, true));
  await processGroup();
  assert.equal((await getProduct()).status, "hidden");
  await query("update telegram_media_groups set archived=true");
  await query("delete from products where id=$1", [p.id]);
  await ingest(item(48, 11, caption, true));
  await processGroup();
  assert.equal(await getProduct(), undefined);
  assert.equal((await orders(orderId))[0].total, 3198);
});
test("Only the verified manager may link, receive a code or change order status", async () => {
  const start = (id: number, username: string, text = "/start") => ({
    update_id: 70 + id,
    message: { from: { id, username }, chat: { id, type: "private" }, text },
  });
  assert.equal(await ingest(start(10, "other"), async () => true), "denied");
  assert.equal(
    await ingest(start(10, "Zoristoreua"), async () => false),
    "denied",
  );
  assert.equal(
    await ingest(start(10, "Zoristoreua"), async () => true),
    "linked",
  );
  assert.equal(
    await ingest(start(11, "Zoristoreua"), async () => true),
    "denied",
  );
  assert.equal(
    await ingest(start(10, "Zoristoreua", "/admin"), async () => true),
    "code",
  );
  assert.equal(
    (await query("select length(digest) n from zori_login"))[0].n,
    64,
  );
  const cb = {
    update_id: 95,
    callback_query: {
      id: "a",
      from: { id: 11 },
      message: { chat: { type: "private", id: 11 } },
      data: "o:" + orderId + ":confirmed",
    },
  };
  assert.equal(await ingest(cb, async () => true), "denied");
});
test("Telegram Desktop import skips duplicates and validates photo bytes", async () => {
  const data = {
    messages: [12, 13].map((id, i) => ({
      type: "message",
      id,
      photo: id + ".jpg",
      text: i ? "" : [{ text: caption }],
      date_unixtime: 123 + i,
    })),
  };
  const [g] = groupExport(data, channel);
  assert.equal(g.guessed, true);
  assert.equal(g.entries.length, 2);
  const photo = await saveImage(await readFile("public/media/mark.webp"));
  await assert.rejects(saveImage(Buffer.from("no")));
  const group = {
    album: "",
    entries: g.entries.map((e) => ({ ...e, id: e.id + 1000, url: photo })),
  };
  assert.equal(await importGroup(group), "draft");
  assert.equal(await importGroup(group), "duplicate");
});
