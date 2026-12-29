import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { randomBytes } from "node:crypto";
import type { Query } from "../lib/db";
import { sealCard, openCard } from "../lib/transfer";

test("Isolated order, private payment instructions, manager photo and confirmation", async (t) => {
  if (process.env.STORE_MODE === "live") throw Error("Isolated mode only");
  const pg = new PGlite();
  t.after(() => pg.close());
  for (const file of ["001_zori", "002_replies", "003_transfer"])
    await pg.exec(
      await readFile("database/migrations/" + file + ".sql", "utf8"),
    );
  const wrap =
    (db: PGlite | Transaction): Query =>
    async <T>(s: string, a: any[] = []) =>
      (await db.query<T>(s, a)).rows;
  const q = wrap(pg);
  Object.assign(globalThis, {
    zori: Promise.resolve({
      query: q,
      transaction: (f: (q: Query) => Promise<unknown>) =>
        pg.transaction((tx) => f(wrap(tx))),
    }),
  });
  Object.assign(process.env, {
    STORE_MODE: "live",
    SITE_URL: "https://zori.invalid",
    DATABASE_URL: "",
    TELEGRAM_CHANNEL_ID: "-1003943331997",
    TELEGRAM_BOT_TOKEN: "9243951362:isolated",
    TELEGRAM_WEBHOOK_SECRET: "mock",
    ZORI_SESSION_SECRET: randomBytes(32).toString("hex"),
  });
  const sent: any[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const method = url.split("/").pop();
    const data =
      init.body instanceof FormData
        ? Object.fromEntries(init.body)
        : JSON.parse(String(init.body));
    if (method === "getChat")
      return Response.json({
        ok: true,
        result: { type: "private", id: 42, username: "Zoristoreua" },
      });
    sent.push({ method, data });
    return Response.json({ ok: true, result: true });
  });
  const { settings, homeStore, products, store } = await import("../lib/db");
  const { importGroup, sendOrders, ingest, channel } =
    await import("../lib/telegram");
  const { placeOrder, orders } = await import("../lib/orders");
  const digits = "0".repeat(16);
  const sealed = sealCard(digits);
  assert.equal(openCard(sealed), digits);
  assert.equal(openCard("bad"), undefined);
  const key = process.env.ZORI_SESSION_SECRET!;
  process.env.ZORI_SESSION_SECRET = randomBytes(32).toString("hex");
  assert.equal(openCard(sealed), undefined);
  process.env.ZORI_SESSION_SECRET = key;
  await q("insert into store_settings values(1,$1::text::jsonb)", [
    JSON.stringify({ cod: true, advance: true, deposit: 150 }),
  ]);
  assert.equal((await settings()).advance, false);
  await q("insert into zori_transfer(id,sealed) values(1,$1)", [sealed]);
  const path = "a".repeat(64) + ".webp";
  await q("insert into store_photos values($1,$2)", [
    path,
    await readFile("public/media/mark.webp"),
  ]);
  const caption =
    "Худі ZORI\nРозмір: M\nКолір: синій\nM: 1\nСтара ціна: 1900 грн\nЦіна: 1500 грн";
  assert.equal(
    await importGroup(
      {
        album: "",
        entries: [{ id: 1, date: 123, caption, url: "/api/images/" + path }],
      },
      { current: true },
    ),
    "active",
  );
  const data = await homeStore();
  assert.equal(data.settings.advance, true);
  assert.equal(data.settings.cod, true);
  assert(!JSON.stringify(data).includes(digits));
  assert.equal(data.products.length, 1);
  const form = {
    request: crypto.randomUUID(),
    cart: [{ id: data.products[0].variants[0].id, qty: 1 }],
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
    method: "advance",
    total: 1500,
    website: "",
  };
  await assert.rejects(placeOrder(form), /тимчасово/);
  await q("insert into telegram_manager(channel,manager_id) values($1,42)", [
    channel,
  ]);
  const placed = await placeOrder(form);
  assert.equal(placed.transferCard, digits);
  assert.equal(placed.deposit, 150);
  assert.equal(placed.number, (await placeOrder(form)).number);
  assert.equal((await products()).length, 0);
  assert.equal((await homeStore()).products.length, 0);
  assert.equal((await store(true)).products.length, 1);
  await sendOrders();
  await sendOrders();
  assert.deepEqual(
    sent.map((m) => m.method),
    ["sendPhoto", "sendMessage"],
  );
  assert(
    sent.every(
      (m) =>
        Number(m.data.chat_id) === 42 &&
        String(m.data.protect_content) === "true",
    ),
  );
  assert.equal(sent[0].data.photo.type, "image/jpeg");
  assert.match(sent[0].data.caption, /синій/i);
  assert.match(sent[1].data.text, /Передоплата: 150 ₴/);
  assert(!JSON.stringify(sent).includes(digits));
  const cb = {
    update_id: 1,
    callback_query: {
      id: "a",
      from: { id: 42 },
      message: { chat: { type: "private", id: 42 } },
      data: "o:" + placed.number + ":paid",
    },
  };
  assert.equal(await ingest(cb), "Передоплату підтверджено");
  assert.equal((await orders(placed.number))[0].paid, true);
  assert.equal((await placeOrder(form)).transferCard, undefined);
});
