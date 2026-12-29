import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import {
  Issue,
  live,
  query,
  Query,
  saveProduct,
  settings,
  tx,
  site,
} from "./db";
import {
  defaults,
  states,
  payments,
  Category,
  OrderState,
  Product,
} from "./model";
import { recognize, soldOut } from "./parser";
import { orders, changeOrder } from "./orders";
import { saveImage } from "./photos";
export const channel = live
  ? process.env.TELEGRAM_CHANNEL_ID === "-1003943331997"
    ? process.env.TELEGRAM_CHANNEL_ID
    : ""
  : "-1000000000001";
const token = process.env.TELEGRAM_BOT_TOKEN?.startsWith("9243951362:")
  ? process.env.TELEGRAM_BOT_TOKEN
  : undefined;
function menu(manager: boolean) {
  return {
    inline_keyboard: [
      [{ text: "Відкрити магазин", web_app: { url: site } }],
      [
        { text: "Каталог", url: site + "/catalog" },
        { text: "Наш канал", url: defaults.channel },
      ],
      [{ text: "Написати менеджеру", url: defaults.manager }],
      ...(manager
        ? [[{ text: "Керування магазином", url: site + "/admin" }]]
        : []),
    ],
  };
}
async function reply(chat_id: number, text: string, manager = false) {
  if (live)
    await bot("sendMessage", {
      chat_id,
      text,
      protect_content: manager,
      reply_markup: menu(manager),
    });
}
async function managerAction(chat: number, command: string) {
  if (command === "/admin") {
    const code = randomBytes(9).toString("base64url");
    await query(
      "insert into zori_login values($1,$2,now()+interval '5 minutes') on conflict(channel) do update set digest=excluded.digest,expires=excluded.expires",
      [channel, createHash("sha256").update(code).digest("hex")],
    );
    await reply(
      chat,
      "ZORI STORE • Одноразовий код входу на 5 хвилин\n" +
        code +
        "\nНікому не передавайте код.",
      true,
    );
    return "code";
  }
  if (command === "/review") {
    const list = await query(
      "select name,(select min(message_id) from telegram_posts where group_key=products.source) post from products where status='draft' order by created desc limit 15",
    );
    await reply(
      chat,
      "ZORI STORE • Потрібна перевірка\n" +
        (list.map((p) => p.name + (p.post ? " · №" + p.post : "")).join("\n") ||
          "Нових чернеток немає."),
      true,
    );
    return "review";
  }
  const m = /^\/(sold|restore)\s+(\d{1,12})$/.exec(command);
  if (!m) return "ignored";
  const row = await tx(async (q) => {
    const [r] = await q(
      "select p.* from telegram_posts t join products p on p.source=t.group_key where t.channel=$1 and t.message_id=$2 for update of p",
      [channel, +m[2]],
    );
    if (!r) return "Товар не знайдено";
    if (
      m[1] === "restore" &&
      (!["sold", "hidden"].includes(r.status) ||
        !r.price ||
        !(
          await q(
            "select 1 from product_variants v join inventory i on i.variant=v.id join product_images im on im.product=v.product where v.product=$1 and enabled and (stock is null or stock>0) limit 1",
            [r.id],
          )
        ).length)
    )
      return "Перевірте товар та залишки в панелі.";
    const restore = m[1] === "restore";
    if (restore)
      await q("delete from zori_replies where source=$1", [r.source]);
    await q(
      "update products set status=$2,sync=$3,version=version+1 where id=$1",
      [r.id, restore ? "active" : "hidden", restore],
    );
    return (restore ? "Повернуто у продаж • " : "Приховано • ") + r.name;
  });
  await reply(chat, row, true);
  return row;
}
async function lookupManager(id: number) {
  const chat = await bot("getChat", { chat_id: id });
  return (
    chat?.type === "private" &&
    chat.id === id &&
    chat.username?.toLowerCase() === "zoristoreua"
  );
}
async function recipient(check = lookupManager) {
  const [row] = await query(
    "select manager_id from telegram_manager where channel=$1",
    [channel],
  );
  const id = Number(row?.manager_id);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  if (await check(id)) return id;
  return null;
}
async function bot(method: string, data: object = {}) {
  if (!live || !token) throw new Issue("Бот не підключений");
  const res = await fetch(
    "https://api.telegram.org/bot" + token + "/" + method,
    {
      method: "POST",
      headers:
        data instanceof FormData
          ? undefined
          : { "Content-Type": "application/json" },
      body: data instanceof FormData ? data : JSON.stringify(data),
      signal: AbortSignal.timeout(data instanceof FormData ? 15000 : 6000),
    },
  );
  const body = await res.json();
  if (!body.ok) throw new Issue("Помилка Telegram: " + method);
  return body.result;
}
export async function botStatus() {
  if (!live || !token) return "Бот не підключений";
  try {
    const info = await bot("getWebhookInfo");
    return info.url === site + "/api/telegram" && !info.last_error_date
      ? "Webhook підключено"
      : info.last_error_date
        ? "Перевірте помилки webhook"
        : "Перевірте адресу webhook";
  } catch {
    return "Немає зв’язку з Telegram";
  }
}
async function sendItem(chat: number, data: Record<string, unknown>) {
  const photo = String(data.photo);
  const local = photo.startsWith(site + "/api/images/")
    ? photo.slice((site + "/api/images/").length)
    : "";
  if (/^[0-9a-f]{64}\.webp$/.test(local)) {
    const [row] = await query(
      "select content from store_photos where path=$1",
      [local],
    );
    if (row) {
      const { default: sharp } = await import("sharp");
      const jpg = await sharp(Buffer.from(row.content))
        .resize({
          width: 1200,
          height: 1200,
          fit: "inside",
          withoutEnlargement: true,
        })
        .jpeg({ quality: 88 })
        .toBuffer()
        .catch(() => null);
      if (jpg) {
        const form = new FormData();
        form.set("chat_id", String(chat));
        form.set("protect_content", "true");
        form.set("caption", String(data.caption));
        form.set(
          "photo",
          new Blob([new Uint8Array(jpg)], { type: "image/jpeg" }),
          "product.jpg",
        );
        try {
          return await bot("sendPhoto", form);
        } catch (error) {
          if (!(error instanceof Issue)) throw error;
        }
      }
    }
  } else {
    try {
      return await bot("sendPhoto", {
        chat_id: chat,
        ...data,
        protect_content: true,
      });
    } catch (error) {
      if (!(error instanceof Issue)) throw error;
    }
  }
  // Keep the order deliverable if Telegram declines the attachment.
  await bot("sendMessage", {
    chat_id: chat,
    text: data.caption + "\n" + photo,
    protect_content: true,
  });
}

export async function sendOrders() {
  if (!live || !token) return;
  if (
    !(await query("select 1 from telegram_manager where channel=$1", [channel]))
      .length
  )
    return;
  const rows =
    await query(`update outbox set attempts=attempts+1,due=now()+interval '2 minutes' where order_id in
 (select order_id from outbox where not sent and due<=now() order by due limit 3 for update skip locked) returning order_id,progress`);
  for (const { order_id: id, progress } of rows) {
    try {
      const chat = await recipient();
      if (!chat) return;
      const [o] = await orders(id),
        c = o.customer;
      const parts: { method: string; data: Record<string, unknown> }[] = [];
      for (const [n, i] of o.items.entries()) {
        const caption = [
          "ZORI STORE №" + id + " • " + (n + 1) + "/" + o.items.length,
          i.name,
          "Розмір: " + i.size,
          "Колір: " + (i.color || "—"),
          i.qty + " × " + i.price + " ₴ = " + i.qty * i.price + " ₴",
        ].join("\n");
        const photo = i.image?.startsWith("/") ? site + i.image : i.image;
        parts.push(
          photo
            ? { method: "sendPhoto", data: { photo, caption } }
            : { method: "sendMessage", data: { text: caption } },
        );
      }
      const text = [
        "🛍 ZORI STORE • Замовлення №" + id,
        new Intl.DateTimeFormat("uk-UA", {
          timeZone: "Europe/Kyiv",
          dateStyle: "short",
          timeStyle: "short",
        }).format(new Date(o.created)) + " (Київ)",
        "Сума: " + o.total + " ₴",
        "Оплата: " + payments[o.method],
        "Передоплата: " + o.deposit + " ₴" + (o.paid ? " • отримано" : ""),
        "Покупець: " + c.first + " " + c.last,
        "Телефон: " + c.phone,
        "Telegram: " + (c.telegram || "—"),
        c.region + ", " + c.city,
        "Нова пошта: " + c.delivery + " " + c.branch,
        "Статус: " + states[o.state],
        "Коментар: " + (c.comment || "—"),
      ].join("\n");
      const key = (label: string, state: OrderState) => ({
        text: label,
        callback_data: "o:" + id + ":" + state,
      });
      parts.push({
        method: "sendMessage",
        data: {
          text,
          link_preview_options: { is_disabled: true },
          reply_markup: {
            inline_keyboard: [
              [
                key("✅ Підтвердити", "confirmed"),
                key("📦 Відправлено", "sent"),
              ],
              [key("❌ Скасувати", "cancelled"), key("✔️ Виконано", "done")],
              ...(o.method === "advance" && !o.paid
                ? [
                    [
                      {
                        text: "Передоплату отримано",
                        callback_data: "o:" + id + ":paid",
                      },
                    ],
                  ]
                : []),
            ],
          },
        },
      });
      for (let n = progress; n < parts.length; n++) {
        const { method, data } = parts[n];
        if (method === "sendPhoto") await sendItem(chat, data);
        else
          await bot(method, { chat_id: chat, ...data, protect_content: true });
        await query(
          "update outbox set progress=$2,due=now()+interval '2 minutes' where order_id=$1",
          [id, n + 1],
        );
      }
      await query("update outbox set sent=true where order_id=$1", [id]);
    } catch {
      await log(
        query,
        "order-" + id,
        "error",
        "Сповіщення не доставлено. Повтор через 2 хв.",
      );
    }
  }
}
async function log(q: Query, key: string, status: string, note: string) {
  await q("insert into sync_logs(key,status,note) values($1,$2,$3)", [
    key,
    status,
    note,
  ]);
}
const photo = z.object({
  file_id: z.string(),
  width: z.number(),
  height: z.number(),
});
const message = z.object({
  message_id: z.int().positive(),
  date: z.int(),
  edit_date: z.int().optional(),
  media_group_id: z.string().max(100).optional(),
  chat: z.object({ id: z.int() }),
  caption: z.string().max(8000).optional(),
  text: z.string().max(8000).optional(),
  reply_to_message: z.object({ message_id: z.int().positive() }).optional(),
  photo: z.array(photo).optional(),
});
const update = z.object({
  update_id: z.int(),
  message: z
    .object({
      chat: z.object({ id: z.int(), type: z.string() }),
      from: z
        .object({
          id: z.int(),
          username: z.string().optional(),
          is_bot: z.boolean().optional(),
        })
        .optional(),
      text: z.string().optional(),
    })
    .optional(),
  channel_post: message.optional(),
  edited_channel_post: message.optional(),
  callback_query: z
    .object({
      id: z.string(),
      from: z.object({ id: z.int() }),
      data: z.string().optional(),
      message: z
        .object({
          chat: z.object({ id: z.int(), type: z.string().optional() }),
        })
        .optional(),
    })
    .optional(),
});
export async function ingest(raw: unknown, check = lookupManager) {
  const u = update.parse(raw),
    m = u.edited_channel_post || u.channel_post,
    cb = u.callback_query;
  if (u.message) {
    const { chat, from, text } = u.message;
    if (
      chat.type !== "private" ||
      chat.id <= 0 ||
      from?.id !== chat.id ||
      from.is_bot ||
      !text
    )
      return "ignored";
    const command = text.trim().split("@zory_store_bot").join("");
    const isStart = /^\/start(?:\s|$)/.test(command);
    if (!isStart && !/^\/(?:admin|sold|restore|review)(?:\s|$)/.test(command)) {
      if (["/catalog", "/help"].includes(command))
        await reply(chat.id, "ZORI STORE • Оберіть потрібний розділ.");
      return "ignored";
    }
    if (
      !channel ||
      from.username?.toLowerCase() !== "zoristoreua" ||
      !(await check(chat.id))
    ) {
      if (isStart)
        await reply(
          chat.id,
          "Вітаємо у ZORI STORE! Обирайте одяг і взуття в каталозі. Якщо потрібна допомога з розміром, напишіть менеджеру.",
        );
      return "denied";
    }
    if (!isStart)
      return (await recipient(check)) === chat.id
        ? managerAction(chat.id, command)
        : "denied";
    const linked = await query(
      "insert into telegram_manager(channel,manager_id) values($1,$2) on conflict(channel) do update set started=now() where telegram_manager.manager_id=excluded.manager_id returning manager_id",
      [channel, chat.id],
    );
    if (!linked.length) return "denied";
    await query("update outbox set due=now() where not sent and attempts=0");
    await reply(
      chat.id,
      "ZORI STORE • Отримання замовлень увімкнено.\n/admin — код входу\n/review — чернетки\n/sold 123 — приховати допис №123\n/restore 123 — повернути товар",
      true,
    );
    return "linked";
  }
  if (cb) {
    const match = /^o:(\d+):(confirmed|sent|cancelled|done|paid)$/.exec(
      cb.data || "",
    );
    if (
      !match ||
      cb.message?.chat.type !== "private" ||
      cb.message.chat.id !== cb.from.id ||
      (await recipient(check)) !== cb.from.id
    )
      return "denied";
    const state = match[2] as OrderState;
    const status = await tx(async (q) => {
      if (
        !(
          await q(
            "insert into telegram_updates(id) values($1) on conflict do nothing returning id",
            [u.update_id],
          )
        ).length
      )
        return "duplicate";
      try {
        if (match[2] === "paid") {
          const result = await q(
            "update orders set paid=true where id=$1 and method='advance' and state<>'cancelled' returning id",
            [Number(match[1])],
          );
          return result.length
            ? "Передоплату підтверджено"
            : "Перевірте замовлення";
        }
        await changeOrder(q, Number(match[1]), state);
        return states[state];
      } catch (e) {
        if (e instanceof Issue) return e.message;
        throw e;
      }
    });
    if (live)
      await bot("answerCallbackQuery", {
        callback_query_id: cb.id,
        text: status,
      }).catch(() => {});
    return status;
  }
  if (!channel || !m || String(m.chat.id) !== channel) return "ignored";
  if (!m.photo?.length) {
    if (!m.reply_to_message || !m.text) return "ignored";
    const ref = m.reply_to_message.message_id;
    const command = m.text
      .normalize("NFKC")
      .replace(/([0-9])\uFE0F?\u20E3/g, "$1")
      .replace(/[\p{Extended_Pictographic}\uFE0F]/gu, "")
      .trim();
    const remove = /^(?:#?sold|продано|немає в наявності)[! .]*$/i.test(
      command,
    );
    const price =
      /^(?:(?:нова )?(?:ціна|цена|price)\s*[:=]?\s*)?(?:(\d{2,6})\s*(?:→|->|\s)\s*)?(\d{2,6})\s*(?:грн|₴|uah)?$/i.exec(
        command,
      );
    if (!remove && (!price || !Number(price[2]))) return "ignored";
    return tx(async (q) => {
      const [p] = await q(
        "select p.* from telegram_posts t join products p on p.source=t.group_key where t.channel=$1 and t.message_id=$2 for update of p",
        [channel, ref],
      );
      if (!p || !p.sync || p.status !== "active") return "ignored";
      if (
        !(
          await q(
            "insert into telegram_updates(id) values($1) on conflict do nothing returning id",
            [u.update_id],
          )
        ).length
      )
        return "duplicate";
      const changed = m.edit_date || m.date;
      const [fresh] = await q(
        "select max(edited) as stamp from telegram_posts where group_key=$1",
        [p.source],
      );
      if (Number(fresh.stamp) > changed) return "ignored";
      if (price?.[1] && Number(price[1]) !== p.price) {
        await log(
          q,
          p.source,
          "review",
          "Ціна відповіді не збігається з поточною",
        );
        return "review";
      }
      const [accepted] = await q(
        "insert into zori_replies(source,stamp,uid,price,sold) values($1,$2,$3,$4,$5) on conflict(source) do update set stamp=$2,uid=$3,price=$4,sold=$5 where (zori_replies.stamp,zori_replies.uid)<(excluded.stamp,excluded.uid) returning source",
        [
          p.source,
          changed,
          u.update_id,
          remove ? null : Number(price![2]),
          remove,
        ],
      );
      if (!accepted) return "ignored";
      if (remove)
        await q(
          "update products set status='sold',version=version+1 where id=$1",
          [p.id],
        );
      else
        await q(
          "update products set old=case when price>$2 then price else 0 end,price=$2,version=version+1 where id=$1",
          [p.id, Number(price![2])],
        );
      await log(q, p.source, remove ? "sold" : "price", command);
      return remove ? "sold" : "price";
    });
  }
  const file = m.photo
    .slice()
    .sort((a, b) => b.width * b.height - a.width * a.height)[0].file_id;
  return tx(async (q) => {
    if (
      !(
        await q(
          "insert into telegram_updates(id) values($1) on conflict do nothing returning id",
          [u.update_id],
        )
      ).length
    )
      return "duplicate";
    const [old] = await q(
      "select group_key from telegram_posts where channel=$1 and message_id=$2",
      [channel, m.message_id],
    );
    const key =
      old?.group_key ||
      channel +
        ":" +
        (m.media_group_id ? "a" + m.media_group_id : "m" + m.message_id);
    if (m.caption && u.edited_channel_post)
      await q(
        "delete from zori_replies where source=$1 and (stamp,uid)<($2,$3)",
        [key, m.edit_date || m.date, u.update_id],
      );
    await q(
      `insert into telegram_media_groups(key,album_id,due) values($1,$2,now()+interval '3 seconds')
   on conflict(key) do update set due=now()+interval '3 seconds',status='pending',attempts=0,version=telegram_media_groups.version+1`,
      [key, m.media_group_id || null],
    );
    await q(
      `insert into telegram_posts(channel,message_id,group_key,file_id,caption,published,edited,last_update)
  values($1,$2,$3,$4,$5,to_timestamp($6),$7,$8)
  on conflict(channel,message_id) do update set file_id=$4,caption=$5,edited=$7,last_update=$8,
  photo=case when telegram_posts.file_id=$4 then telegram_posts.photo end
  where (telegram_posts.edited,telegram_posts.last_update)<(excluded.edited,excluded.last_update)`,
      [
        channel,
        m.message_id,
        key,
        file,
        m.caption || "",
        m.date,
        m.edit_date || m.date,
        u.update_id,
      ],
    );
    return "queued";
  });
}
async function download(file_id: string) {
  const { file_path } = await bot("getFile", { file_id });
  const res = await fetch(
    "https://api.telegram.org/file/bot" + token + "/" + file_path,
    { signal: AbortSignal.timeout(9000) },
  );
  if (!res.ok) throw new Issue("Не вдалося завантажити фото");
  return saveImage(Buffer.from(await res.arrayBuffer()));
}
export async function publish(
  q: Query,
  key: string,
  caption: string,
  images: string[],
  context?: { current: boolean; review?: string; listing?: string },
) {
  if (
    (
      await q("select 1 from telegram_media_groups where key=$1 and archived", [
        key,
      ])
    ).length
  )
    return "skipped";
  const [prev] = await q("select * from products where source=$1 for update", [
    key,
  ]);
  const s = await settings(q, true);
  const parsed = recognize(
    context?.listing || caption,
    images,
    key,
    await q<Category>("select * from categories order by position"),
    s.rules,
    prev && { name: prev.name, category: prev.category },
    context?.current ?? true,
  );
  const { product: p, ignore, reason } = parsed;
  if (prev && !prev.sync) {
    await log(q, key, "skipped", "Синхронізацію вимкнено");
    return "skipped";
  }
  if (ignore && !prev) {
    await log(q, key, "ignored", "Не товар");
    return "ignored";
  }
  if (prev) {
    const [reply] = await q("select * from zori_replies where source=$1", [
      key,
    ]);
    if (reply?.sold) return "sold";
    if (reply?.price && !reason) {
      p.old = p.price > reply.price ? p.price : 0;
      p.price = reply.price;
    }
    p.id = prev.id;
    p.chart = prev.chart;
    p.fresh = prev.fresh;
    if (prev.status === "hidden") return "skipped";
    if (prev.status === "sold" && p.status === "draft" && !soldOut(caption))
      return "sold";
    else if (soldOut(caption) && reason) {
      await q(
        "update products set status='sold',version=version+1 where id=$1",
        [p.id],
      );
      await log(q, key, "sold", "Продано");
      return "sold";
    } else if (ignore) p.status = "draft";
  }
  if ((!s.auto || context?.review) && p.status === "active") p.status = "draft";
  if (context?.review) p.sync = false;
  await saveProduct(q, p, "telegram");
  await log(
    q,
    key,
    p.status,
    context?.review
      ? "Перевірити: " + context.review
      : reason
        ? "Перевірити: " + reason
        : p.name,
  );
  return p.status;
}
export async function processOne(fetchPhoto = download) {
  const [job] =
    await query(`update telegram_media_groups set status='working',attempts=attempts+1,due=now()+interval '2 minutes'
 where key=(select key from telegram_media_groups where status in ('pending','working') and due<=now() order by due limit 1 for update skip locked) returning *`);
  if (!job) return false;
  try {
    const rows = await query(
      "select * from telegram_posts where group_key=$1 order by message_id",
      [job.key],
    );
    const images: string[] = [];
    for (const row of rows) {
      const url = row.photo || (await fetchPhoto(row.file_id));
      images.push(url);
      if (!row.photo)
        await query(
          "update telegram_posts set photo=$1 where channel=$2 and message_id=$3 and file_id=$4",
          [url, channel, row.message_id, row.file_id],
        );
    }
    await tx(async (q) => {
      const [current] = await q(
        "select version from telegram_media_groups where key=$1 for update",
        [job.key],
      );
      if (current.version !== job.version) return;
      await publish(
        q,
        job.key,
        rows
          .map((r) => r.caption)
          .filter(Boolean)
          .join("\n"),
        images,
      );
      await q(
        "update telegram_media_groups set status='done',error=null where key=$1",
        [job.key],
      );
    });
  } catch (e) {
    const note =
      e instanceof Issue ? e.message : "Помилка імпорту фото або товару";
    await query(
      `update telegram_media_groups set status=case when attempts>=6 then 'failed' else 'pending' end,error=$2,due=now()+interval '30 seconds'*attempts where key=$1 and version=$3`,
      [job.key, note, job.version],
    );
    await log(query, job.key, "error", note);
  }
  return true;
}
export async function drain() {
  const start = Date.now();
  await sendOrders();
  for (let i = 0; i < 8 && Date.now() - start < 16000; i++)
    if (!(await processOne())) break;
}
export const importSchema = z.object({
  album: z.string().regex(/^[\w-]{0,80}$/),
  entries: z
    .array(
      z.object({
        id: z.int().positive(),
        date: z.int().positive(),
        caption: z.string().max(8000),
        url: z
          .string()
          .max(1500)
          .refine(
            (s) =>
              s.startsWith("/api/images/") ||
              s.startsWith(
                (process.env.NEXT_PUBLIC_SUPABASE_URL || "") +
                  "/storage/v1/object/public/products/",
              ),
          ),
      }),
    )
    .min(1)
    .max(10),
});
export async function importGroup(
  raw: unknown,
  context: { current: boolean; review?: string; listing?: string } = {
    current: false,
  },
) {
  if (!channel) throw new Issue("Канал не підключено");
  const { entries, album } = importSchema.parse(raw);
  entries.sort((a, b) => a.id - b.id);
  const key = channel + ":" + (album ? "a" + album : "m" + entries[0].id);
  return tx(async (q) => {
    if (
      (
        await q(
          "select 1 from telegram_posts where channel=$1 and message_id in (" +
            entries.map((_, i) => "$" + (i + 2)).join(",") +
            ")",
          [channel, ...entries.map((e) => e.id)],
        )
      ).length
    )
      return "duplicate";
    await q(
      "insert into telegram_media_groups(key,album_id,status) values($1,$2,'done')",
      [key, album || null],
    );
    for (const e of entries)
      await q(
        "insert into telegram_posts(channel,message_id,group_key,photo,caption,published,edited,last_update) values($1,$2,$3,$4,$5,to_timestamp($6),$6,0)",
        [channel, e.id, key, e.url, e.caption, e.date],
      );
    const result = await publish(
      q,
      key,
      entries.map((e) => e.caption).join("\n"),
      entries.map((e) => e.url),
      context,
    );
    await q("update products set created=to_timestamp($2) where source=$1", [
      key,
      entries[0].date,
    ]);
    return result;
  });
}
