"use client";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  Trash2,
  Plus,
  LogOut,
  LayoutGrid,
  Shirt,
  Package,
  Tags,
  TicketPercent,
  Send,
  Settings2,
  RefreshCw,
  X,
} from "lucide-react";
import { api } from "@/lib/pages";
import {
  Category,
  Product,
  Promo,
  Order,
  Store,
  Settings,
  states,
  SyncLog,
  payments,
  payKeys,
  money,
  slugify,
} from "@/lib/model";
import { recognize, groupExport, ExportGroup } from "@/lib/parser";
type Data = Store & {
  orders: Order[];
  promos: Promo[];
  logs: SyncLog[];
  known: number[];
  canPay: boolean;
  channel: string;
  pending: number;
  queue: number;
};
const nav = [
  "Огляд",
  "Товари",
  "Замовлення",
  "Категорії",
  "Промокоди",
  "Telegram",
  "Налаштування",
];
const icons = [
  LayoutGrid,
  Shirt,
  Package,
  Tags,
  TicketPercent,
  Send,
  Settings2,
];
const statuses = {
  active: "Активні",
  hidden: "Приховані",
  sold: "Продано",
  draft: "Чернетки",
};
const date = (v: string) => new Date(v).toLocaleString("uk-UA");
const action = (action: string, data?: unknown) =>
  api("admin", { action, data });
type Save = (name: string, payload: unknown) => Promise<boolean>;
const err = (e: unknown) => (e as Error).message;
async function upload(file: File) {
  if (file.size > 3500000) {
    const img = await createImageBitmap(file),
      scale = Math.min(1, 2000 / Math.max(img.width, img.height)),
      canvas = document.createElement("canvas");
    canvas.width = img.width * scale;
    canvas.height = img.height * scale;
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.88),
    );
    if (blob) file = new File([blob], "photo.jpg", { type: "image/jpeg" });
  }
  const body = new FormData();
  body.set("image", file);
  return (await api("admin", body)).url as string;
}
function Uploader({
  onLoad,
  multiple = false,
}: {
  onLoad: (urls: string[]) => void;
  multiple?: boolean;
}) {
  const [busy, set] = useState(false);
  return (
    <label className="upload">
      {busy ? "Обробляємо…" : "Завантажити фото"}
      <input
        type="file"
        disabled={busy}
        accept="image/jpeg,image/webp,image/png"
        multiple={multiple}
        onChange={async (e) => {
          const files = Array.from(e.target.files || []);
          set(true);
          try {
            const urls = [];
            for (const f of files) urls.push(await upload(f));
            onLoad(urls);
          } catch (e) {
            alert(err(e));
          } finally {
            set(false);
          }
        }}
      />
    </label>
  );
}
function Logo() {
  return (
    <Link href="/" className="wordmark">
      ZORI <i>STORE</i>
    </Link>
  );
}
export default function Admin({
  demo,
  ready,
}: {
  demo: boolean;
  ready: boolean;
}) {
  const [d, set] = useState<Data>(),
    [loading, load] = useState(true),
    [section, go] = useState(0),
    [error, fail] = useState(""),
    [note, say] = useState(""),
    [busy, lock] = useState(false);
  async function refresh() {
    const r = await api("admin");
    set(r);
  }
  useEffect(() => {
    refresh()
      .catch(() => {})
      .finally(() => load(false));
  }, []);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => say(""), 2200);
    return () => clearTimeout(timer);
  }, [note]);
  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    fail("");
    lock(true);
    try {
      await api("login", Object.fromEntries(new FormData(e.currentTarget)));
      await refresh();
    } catch (e) {
      fail(err(e));
    } finally {
      lock(false);
    }
  }
  const save: Save = async (actionName, value) => {
    if (busy) return false;
    lock(true);
    fail("");
    try {
      await action(actionName, value);
      await refresh();
      say("Збережено");
      return true;
    } catch (e) {
      fail(err(e));
      return false;
    } finally {
      lock(false);
    }
  };
  if (loading) return <div className="empty min-h-screen">Завантаження…</div>;
  if (!d)
    return (
      <div className="admin sign">
        <form onSubmit={login}>
          <Logo />
          <h1>Вхід до панелі</h1>
          {demo ? (
            <>
              <input type="hidden" name="email" value="" />
              <p>
                {ready
                  ? "Локальна демоверсія"
                  : "У деморежимі вхід вимкнено. Задайте DEMO_ADMIN_PASSWORD у .env.local (від 12 символів) і перезапустіть локальний сервер."}
              </p>
            </>
          ) : (
            <>
              <input type="hidden" name="email" value="" />
              <p>
                Для входу з акаунта @Zoristoreua надішліть <b>/admin</b> боту{" "}
                <a
                  className="accent"
                  href="https://t.me/zory_store_bot"
                  target="_blank"
                  rel="noreferrer"
                >
                  @zory_store_bot
                </a>
                . Код діє 5 хвилин.
              </p>
            </>
          )}
          {ready && (
            <>
              <label>
                {demo ? "Пароль" : "Одноразовий код"}
                <input
                  type="password"
                  required
                  name="password"
                  autoComplete={demo ? "current-password" : "one-time-code"}
                />
              </label>
              <button className="btn blueBtn" disabled={busy}>
                Увійти <ArrowRight size={18} />
              </button>
            </>
          )}
          {error && <p className="accent">{error}</p>}
          <Link href="/">Повернутися до магазину ↗</Link>
        </form>
      </div>
    );
  return (
    <div className="admin dashboard">
      <aside>
        <Logo />
        <div className="side">
          {nav.map((item, i) => {
            const Icon = icons[i];
            return (
              <button
                key={i}
                className={section === i ? "active" : ""}
                onClick={() => {
                  fail("");
                  go(i);
                }}
              >
                <Icon size={18} />
                {item}
              </button>
            );
          })}
        </div>
        <button
          className="logout"
          onClick={async () => {
            await api("logout", {});
            set(undefined);
          }}
        >
          <LogOut size={17} />
          Вийти
        </button>
      </aside>
      <main>
        <div className="between">
          <h1>{nav[section]}</h1>
          <div className="flex items-center gap-4">
            {demo && <b className="accent">ДЕМО</b>}
            <button
              aria-label="Оновити"
              onClick={() => refresh().catch((e) => fail(err(e)))}
            >
              <RefreshCw size={17} />
            </button>
            <Link className="all" href="/">
              Магазин
              <ArrowUpRight size={17} />
            </Link>
          </div>
        </div>
        {error && (
          <div role="alert" className="demoNote between">
            {error}
            <button onClick={() => fail("")}>
              <X />
            </button>
          </div>
        )}
        {note && <div className="toast">{note}</div>}
        <fieldset disabled={busy}>
          {section === 0 ? (
            <Overview d={d} />
          ) : section === 1 ? (
            <Inventory d={d} save={save} />
          ) : section === 2 ? (
            <Orders d={d} save={save} />
          ) : section === 3 ? (
            <Categories d={d} save={save} />
          ) : section === 4 ? (
            <Promos d={d} save={save} />
          ) : section === 5 ? (
            <Telegram d={d} save={save} refresh={refresh} />
          ) : (
            <Config d={d} save={save} />
          )}
        </fieldset>
      </main>
    </div>
  );
}
type Props = { d: Data; save: Save };
function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="blockA">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
function Overview({ d }: { d: Data }) {
  const paid = d.orders.filter((o) => o.paid && o.state !== "cancelled"),
    newOrders = d.orders.filter((o) => o.state === "new");
  const sum = (list: Order[]) => list.reduce((n, o) => n + o.total, 0);
  const days = Array.from({ length: 7 }, (_, i) => {
    const dt = new Date();
    dt.setDate(dt.getDate() - 6 + i);
    return {
      date: dt.toLocaleDateString("uk-UA", {
        day: "2-digit",
        month: "2-digit",
      }),
      v: sum(
        paid.filter(
          (o) => new Date(o.created).toDateString() === dt.toDateString(),
        ),
      ),
    };
  });
  const low = d.products.flatMap((p) =>
    p.variants
      .filter((v) => v.stock !== null && v.stock <= 2)
      .map((v) => [p.name, v.size, v.stock ?? "Не вказано"]),
  );
  return (
    <>
      <div className="stats">
        {[
          ["Замовлення", d.orders.length],
          ["Сплачено", money(sum(paid))],
          ["Товари", d.products.length],
          ["Нові замовлення", newOrders.length],
        ].map(([k, v]) => (
          <div key={k}>
            {k}
            <b>{v}</b>
          </div>
        ))}
      </div>
      <Block title="Оплачені продажі · 7 днів">
        <div className="sales">
          {days.map((day) => (
            <div key={day.date}>
              <small>{day.v}</small>
              <span
                style={{
                  height: Math.max(
                    3,
                    (day.v / Math.max(...days.map((o) => o.v), 1)) * 120,
                  ),
                }}
              />
              {day.date}
            </div>
          ))}
        </div>
      </Block>
      <div className="dashGrid">
        <Block title="Популярні товари">
          {[...d.products]
            .sort((a, b) => b.sales - a.sales)
            .slice(0, 6)
            .map((p) => (
              <div key={p.id} className="mini">
                <img src={p.images[0]} alt="" />
                <span>{p.name}</span>
                {p.sales} шт.
              </div>
            ))}
        </Block>
        <div>
          <Block title="Нові замовлення">
            {!newOrders.length
              ? "Поки немає"
              : newOrders.slice(0, 6).map((o) => (
                  <p className="between" key={o.id}>
                    №{o.id} <b>{money(o.total)}</b>
                  </p>
                ))}
          </Block>
          <Block title="Малі та невідомі залишки">
            {low.length
              ? low.map(([name, size, n], i) => (
                  <p className="between" key={i}>
                    {name} · {size}
                    <b>{n}</b>
                  </p>
                ))
              : "Немає"}
          </Block>
        </div>
      </div>
    </>
  );
}
function Inventory({ d, save }: Props) {
  const [product, edit] = useState<Product>(),
    [term, find] = useState(""),
    [status, set] = useState(""),
    [selected, select] = useState<string[]>([]);
  const list = d.products.filter(
    (p) =>
      (!status || status === p.status) &&
      (p.name + " " + p.sku + " " + p.brand + " №" + (p.post || ""))
        .toLowerCase()
        .includes(term.toLowerCase()),
  );
  const create = () =>
    edit({
      id: crypto.randomUUID(),
      slug: "",
      brand: "",
      name: "",
      sku: "",
      price: 0,
      old: 0,
      status: "draft",
      category: d.categories[0]?.id || "",
      sync: false,
      fresh: true,
      sales: 0,
      description: "",
      chart: "",
      variants: [],
      images: [],
    });
  if (product)
    return (
      <Editor
        d={d}
        initial={product}
        save={save}
        close={() => {
          edit(undefined);
          select([]);
        }}
      />
    );
  return (
    <>
      <div className="adminRow">
        <input
          type="search"
          placeholder="Назва, бренд, артикул, № допису"
          value={term}
          onChange={(e) => find(e.target.value)}
        />
        <select value={status} onChange={(e) => set(e.target.value)}>
          <option value="">Усі товари</option>
          {Object.entries(statuses).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <button className="btn" onClick={create}>
          <Plus size={18} />
          Додати товар
        </button>
      </div>
      <div className="adminRow">
        <label className="check">
          <input
            type="checkbox"
            checked={
              !!list.length && list.every((p) => selected.includes(p.id))
            }
            onChange={(e) =>
              select(e.target.checked ? list.map((p) => p.id) : [])
            }
          />
          Вибрати всі ({list.length})
        </label>
        {!!selected.length &&
          ["hidden", "draft", "sold"].map((s) => (
            <button
              className="chip"
              key={s}
              onClick={async () => {
                if (await save("bulk", { ids: selected, status: s }))
                  select([]);
              }}
            >
              {statuses[s as keyof typeof statuses]}
            </button>
          ))}
      </div>
      <div className="blockA">
        {list.map((p) => (
          <div className="mini" key={p.id}>
            <input
              type="checkbox"
              checked={selected.includes(p.id)}
              onChange={(e) =>
                select(
                  e.target.checked
                    ? [...selected, p.id]
                    : selected.filter((id) => id !== p.id),
                )
              }
            />
            {p.images[0] && <img src={p.images[0]} alt="" />}
            <span>
              <button className="text-left font-bold" onClick={() => edit(p)}>
                {p.name}
              </button>
              <br />
              {p.post && (
                <a
                  href={"https://t.me/c/" + d.channel.slice(4) + "/" + p.post}
                  className="accent"
                  target="_blank"
                  rel="noreferrer"
                >
                  №{p.post} ↗{" "}
                </a>
              )}{" "}
              {p.sku} · {statuses[p.status]}
              {p.variants.some((v) => v.stock === null) &&
                " · Без обмеження кількості"}
            </span>
            <b>{money(p.price)}</b>
            <button aria-label="Редагувати" onClick={() => edit(p)}>
              <ArrowUpRight size={18} />
            </button>
          </div>
        ))}
        {!list.length && "Немає товарів"}
      </div>
    </>
  );
}
function Editor({
  d,
  initial,
  save,
  close,
}: Props & { initial: Product; close: () => void }) {
  const [p, set] = useState(initial);
  const update = (patch: Partial<Product>) => set({ ...p, ...patch });
  const move = (n: number, k: number) => {
    const a = [...p.images];
    [a[n], a[k]] = [a[k], a[n]];
    update({ images: a });
  };
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (
      await save("product", {
        ...p,
        slug: p.slug || slugify(p.name) + "-" + p.id.slice(0, 7),
      })
    )
      close();
  }
  return (
    <form onSubmit={submit}>
      <div className="between">
        <button type="button" onClick={close}>
          <ArrowLeft size={16} />
          До списку
        </button>
        {p.version && (
          <button
            type="button"
            className="accent"
            onClick={async () => {
              if (confirm("Видалити товар?") && (await save("delete", p.id)))
                close();
            }}
          >
            <Trash2 size={16} />
            Видалити
          </button>
        )}
      </div>
      <Block title="Картка товару">
        <div className="fields">
          <label>
            Назва
            <input
              required
              value={p.name}
              onChange={(e) => update({ name: e.target.value })}
            />
          </label>
          <label>
            Бренд
            <input
              value={p.brand}
              onChange={(e) => update({ brand: e.target.value })}
            />
          </label>
          <label>
            Артикул
            <input
              value={p.sku}
              onChange={(e) => update({ sku: e.target.value })}
            />
          </label>
          <label>
            Категорія
            <select
              value={p.category}
              onChange={(e) => update({ category: e.target.value })}
            >
              {d.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Ціна, ₴
            <input
              type="number"
              value={p.price || ""}
              min={1}
              required={p.status === "active"}
              onChange={(e) => update({ price: +e.target.value })}
            />
          </label>
          <label>
            Стара ціна, ₴
            <input
              type="number"
              value={p.old || ""}
              min={p.price + 1}
              onChange={(e) => update({ old: +e.target.value })}
            />
          </label>
          <label>
            Статус
            <select
              value={p.status}
              onChange={(e) =>
                update({ status: e.target.value as Product["status"] })
              }
            >
              {Object.entries(statuses).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={p.fresh}
              onChange={(e) => update({ fresh: e.target.checked })}
            />
            У новинках
          </label>
          {p.status === "draft" && p.reviewNote && (
            <p className="full">{p.reviewNote}</p>
          )}
          {p.source && (
            <label className="check full">
              <input
                type="checkbox"
                checked={p.sync}
                onChange={(e) => update({ sync: e.target.checked })}
              />
              Синхронізація з Telegram · {p.source}
            </label>
          )}
          <label>
            Опис
            <textarea
              value={p.description}
              onChange={(e) => update({ description: e.target.value })}
            />
          </label>
          <label>
            Таблиця розмірів
            <textarea
              value={p.chart}
              onChange={(e) => update({ chart: e.target.value })}
            />
          </label>
        </div>
      </Block>
      <Block title="Фотографії">
        <div className="adminRow">
          {p.images.map((url, i) => (
            <div key={i}>
              <img width={100} src={url} alt="" />
              <div className="between">
                <button
                  type="button"
                  disabled={!i}
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowLeft size={17} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    update({ images: p.images.filter((_, n) => n !== i) })
                  }
                >
                  <X size={17} />
                </button>
                <button
                  type="button"
                  disabled={i === p.images.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowRight size={17} />
                </button>
              </div>
            </div>
          ))}
        </div>
        <Uploader
          multiple
          onLoad={(urls) => update({ images: [...p.images, ...urls] })}
        />
      </Block>
      <Block title="Розміри та залишки">
        <p>Порожнє поле — без обмеження кількості. 0 — немає в наявності.</p>
        {p.variants.map((v, i) => (
          <div key={i} className="variant">
            {(["size", "color", "stock"] as const).map((k, n) => (
              <label key={k}>
                {["Розмір", "Колір", "Залишок"][n]}
                <input
                  type={n === 2 ? "number" : "text"}
                  min={0}
                  required={!n}
                  value={v[k] ?? ""}
                  onChange={(e) =>
                    update({
                      variants: p.variants.map((x, j) =>
                        j !== i
                          ? x
                          : {
                              ...x,
                              [k]:
                                n === 2
                                  ? e.target.value === ""
                                    ? null
                                    : +e.target.value
                                  : e.target.value,
                            },
                      ),
                    })
                  }
                />
              </label>
            ))}
            <button
              type="button"
              onClick={() =>
                update({ variants: p.variants.filter((_, n) => i !== n) })
              }
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="chip mt-4"
          onClick={() =>
            update({
              variants: [
                ...p.variants,
                {
                  id: "",
                  color: p.variants.at(-1)?.color || "",
                  size: "",
                  stock: null,
                },
              ],
            })
          }
        >
          <Plus size={17} />
          Додати розмір
        </button>
      </Block>
      <button className="btn blueBtn">Зберегти товар</button>
    </form>
  );
}
function Orders({ d, save }: Props) {
  const [term, find] = useState(""),
    [filter, set] = useState("");
  const list = d.orders.filter(
    (o) =>
      (!filter || o.state === filter) &&
      [o.id, ...Object.values(o.customer), o.ttn]
        .join(" ")
        .toLowerCase()
        .includes(term.toLowerCase()),
  );
  return (
    <>
      <div className="adminRow">
        <input
          type="search"
          placeholder="Номер, клієнт або ТТН"
          value={term}
          onChange={(e) => find(e.target.value)}
        />
        <select value={filter} onChange={(e) => set(e.target.value)}>
          <option value="">Усі статуси</option>
          {Object.entries(states).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      {list.length ? (
        list.map((o) => {
          const c = o.customer;
          return (
            <details className="blockA" key={o.id + o.state + o.ttn + o.paid}>
              <summary>
                №{o.id} · {c.first} {c.last} · {money(o.total)} ·{" "}
                {states[o.state]} {o.paid ? "· Сплачено" : ""}
              </summary>
              <p>
                {date(o.created)}
                <br />
                {c.phone} {c.telegram}
                <br />
                {c.region}, {c.city}, {c.delivery} {c.branch}
                <br />
                {c.comment}
              </p>
              {o.items.map((i, k) => (
                <p key={k}>
                  <b>{i.name}</b> · {i.color} {i.size} · {i.qty} ×{" "}
                  {money(i.price)}
                </p>
              ))}
              <p>
                {payments[o.method]} {o.deposit ? money(o.deposit) : ""}
              </p>
              <form
                className="adminRow"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  if (
                    f.get("state") === "cancelled" &&
                    o.state !== "cancelled" &&
                    !confirm("Скасувати й повернути залишки?")
                  )
                    return;
                  save("order", {
                    id: o.id,
                    state: f.get("state"),
                    paid: f.has("paid"),
                    ttn: f.get("ttn"),
                  });
                }}
              >
                <select name="state" defaultValue={o.state}>
                  {Object.entries(states).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <input placeholder="ТТН" name="ttn" defaultValue={o.ttn} />
                <label className="check">
                  <input
                    type="checkbox"
                    name="paid"
                    disabled={o.method === "online"}
                    defaultChecked={o.paid}
                  />
                  Оплачено
                </label>
                <button className="btn">Зберегти</button>
              </form>
            </details>
          );
        })
      ) : (
        <p>Замовлень немає</p>
      )}
    </>
  );
}
function Categories({ d, save }: Props) {
  const empty = { name: "", image: "", id: "" };
  const [c, set] = useState<Category>(empty);
  return (
    <>
      <Block title={c.id ? "Редагувати категорію" : "Додати категорію"}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (await save("category", { ...c, id: c.id || slugify(c.name) }))
              set(empty);
          }}
          className="adminRow"
        >
          <input
            required
            placeholder="Назва"
            value={c.name}
            onChange={(e) => set({ ...c, name: e.target.value })}
          />
          {c.image && <img width={70} src={c.image} alt="" />}
          <Uploader onLoad={([image]) => set({ ...c, image })} />
          <button className="btn">Зберегти</button>
          {c.id && (
            <button type="button" onClick={() => set(empty)}>
              Скасувати
            </button>
          )}
        </form>
      </Block>
      <div className="blockA">
        {d.categories.map((v) => (
          <div key={v.id} className="mini">
            {v.image && <img src={v.image} alt="" />}
            <span>
              <b>{v.name}</b> · {v.id}
            </span>
            <button
              onClick={() => {
                set(v);
                scrollTo(0, 0);
              }}
            >
              Змінити
            </button>
            <button
              onClick={() =>
                confirm("Видалити категорію?") && save("removeCategory", v.id)
              }
            >
              <Trash2 size={17} />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
function Promos({ d, save }: Props) {
  return (
    <Block title="Новий або наявний код">
      <form
        className="fields"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            f = Object.fromEntries(new FormData(form));
          if (
            await save("promo", {
              ...f,
              percent: Number(f.percent),
              max_uses: Number(f.max_uses) || null,
              expires: f.expires || null,
            })
          )
            form.reset();
        }}
      >
        <label>
          Код
          <input name="code" pattern="[a-zA-Z0-9_\-]{2,32}" required />
        </label>
        <label>
          Знижка, %
          <input type="number" required min="1" max="99" name="percent" />
        </label>
        <label>
          Дійсний до
          <input type="date" name="expires" />
        </label>
        <label>
          Ліміт використань
          <input type="number" min="1" name="max_uses" />
        </label>
        <button className="btn">Зберегти</button>
      </form>
      {d.promos.map((p) => (
        <p className="mini" key={p.code}>
          <span>
            {p.code} · {p.percent}% · використано {p.uses}/{p.max_uses || "∞"} ·{" "}
            {p.expires?.slice(0, 10) || "без дати"}
          </span>
          <button
            onClick={() =>
              confirm("Видалити промокод?") && save("removePromo", p.code)
            }
          >
            <Trash2 size={17} />
          </button>
        </p>
      ))}
    </Block>
  );
}
function Config({ d, save }: Props) {
  const [s, set] = useState(d.settings);
  const edit = (patch: Partial<Settings>) => set({ ...s, ...patch });
  const update = (i: number, patch: Partial<Settings["banners"][0]>) =>
    edit({
      banners: s.banners.map((b, n) => (n !== i ? b : { ...b, ...patch })),
    });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save("settings", s);
      }}
    >
      <Block title="Магазин">
        <div className="fields">
          {Object.entries({
            name: "Назва",
            announcement: "Інформаційна смуга",
            channel: "Telegram-канал",
            manager: "Менеджер",
            contact: "Контакти",
            social: "Соціальні мережі",
          }).map(([k, v]) => (
            <label key={k}>
              {v}
              <input
                value={String(s[k as keyof Settings])}
                onChange={(e) => edit({ [k]: e.target.value })}
              />
            </label>
          ))}
          <div>
            Логотип{" "}
            {s.logo && (
              <button type="button" onClick={() => edit({ logo: "" })}>
                Скинути ×
              </button>
            )}
            {s.logo && <img src={s.logo} width={130} alt="" />}
            <Uploader onLoad={([logo]) => edit({ logo })} />
          </div>
        </div>
      </Block>
      <Block title="Банери">
        {s.banners.map((b, i) => (
          <div className="bannerEditor" key={i}>
            <img src={b.image} alt="" />
            <Uploader onLoad={([image]) => update(i, { image })} />
            <div className="fields">
              {Object.entries({
                title: "Заголовок",
                label: "Підзаголовок",
                url: "Посилання",
              }).map(([k, v]) => (
                <label key={k}>
                  {v}
                  <input
                    required
                    value={b[k as keyof typeof b]}
                    onChange={(e) => update(i, { [k]: e.target.value })}
                  />
                </label>
              ))}
              <button
                disabled={s.banners.length === 1}
                type="button"
                onClick={() =>
                  edit({ banners: s.banners.filter((_, n) => i !== n) })
                }
              >
                <Trash2 size={17} /> Видалити
              </button>
            </div>
          </div>
        ))}
        <button
          className="chip"
          type="button"
          disabled={s.banners.length >= 8}
          onClick={() => edit({ banners: [...s.banners, { ...s.banners[0] }] })}
        >
          Додати банер
        </button>
      </Block>
      <Block title="Інформація">
        <div className="fields">
          {s.benefits.map((v, i) => (
            <label key={i}>
              Перевага {i + 1}
              <input
                required
                value={v}
                onChange={(e) =>
                  edit({
                    benefits: s.benefits.map((b, n) =>
                      n === i ? e.target.value : b,
                    ),
                  })
                }
              />
            </label>
          ))}
          {(["delivery", "returns", "privacy"] as const).map((k, i) => (
            <label key={k}>
              {
                [
                  "Доставка й оплата",
                  "Обмін та повернення",
                  "Конфіденційність",
                ][i]
              }
              <textarea
                value={s[k]}
                onChange={(e) => edit({ [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
      </Block>
      <Block title="Способи оплати">
        <div className="fields">
          {payKeys.map((k) => (
            <label key={k} className="check">
              <input
                type="checkbox"
                checked={s[k]}
                disabled={k === "online" && !d.canPay}
                onChange={(e) => edit({ [k]: e.target.checked })}
              />
              {payments[k]}{" "}
              {k === "online" && !d.canPay && " · LiqPay вимкнено"}
            </label>
          ))}
          <label>
            Сума передоплати, ₴
            <input
              type="number"
              required
              min={s.advance ? 1 : 0}
              value={s.deposit}
              onChange={(e) => edit({ deposit: +e.target.value })}
            />
          </label>
        </div>
      </Block>
      <button className="btn blueBtn sticky bottom-4">Зберегти зміни</button>
    </form>
  );
}
function Telegram({
  d,
  save,
  refresh,
}: Props & { refresh: () => Promise<void> }) {
  const [status, set] = useState("Перевіряємо…"),
    [rules, edit] = useState(d.settings.rules);
  useEffect(() => {
    action("bot")
      .then((r) => set(r.status))
      .catch(() => set("Немає зв’язку"));
  }, []);
  return (
    <>
      <Block title={status}>
        <p>
          Канал {d.channel} · Товарів з Telegram{" "}
          {d.products.filter((p) => p.source).length}
        </p>
        <p>
          Завдань у черзі {d.queue} · Сповіщень в очікуванні {d.pending}
        </p>
        <p>Остання обробка {d.logs[0] ? date(d.logs[0].created) : "—"}</p>
        <label className="check my-4">
          <input
            type="checkbox"
            checked={d.settings.auto}
            onChange={(e) =>
              save("settings", { ...d.settings, auto: e.target.checked })
            }
          />
          Автопублікація розпізнаних товарів
        </label>
        <label>
          Власні правила категорій. Один рядок на правило, наприклад
          «анорак=jackets»
          <textarea value={rules} onChange={(e) => edit(e.target.value)} />
        </label>
        <button
          className="chip mt-3"
          onClick={() => save("settings", { ...d.settings, rules })}
        >
          Зберегти правила
        </button>
      </Block>
      <Import d={d} refresh={refresh} />
      <Block title="Журнал обробки">
        {d.logs.length
          ? d.logs.map((l, i) => (
              <div className="mini" key={i}>
                <span>
                  {date(l.created)} · {l.key} · {l.status}
                  <br />
                  {l.note}
                </span>
                {!l.key.startsWith("order-") && (
                  <button className="chip" onClick={() => save("retry", l.key)}>
                    Повторити
                  </button>
                )}
              </div>
            ))
          : "Подій поки немає"}
      </Block>
    </>
  );
}
type Preview = ExportGroup & {
  name: string;
  reason: string;
  blocked: boolean;
  photos: File[];
  price: number;
};
function PreviewPhoto({ file }: { file: File }) {
  const [url, set] = useState("");
  useEffect(() => {
    const src = URL.createObjectURL(file);
    set(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  return url ? <img alt="" src={url} loading="lazy" /> : null;
}
function Import({ d, refresh }: { d: Data; refresh: () => Promise<void> }) {
  const [rows, set] = useState<Preview[]>([]),
    [chosen, choose] = useState<string[]>([]),
    [progress, step] = useState(0),
    [report, log] = useState<string[]>([]),
    [busy, lock] = useState(false);
  const [files, remember] = useState<File[]>([]);
  async function preview(list: File[], split = false) {
    set([]);
    choose([]);
    step(0);
    log([]);
    remember(list);
    try {
      const json =
        list.find((f) => f.name === "result.json") ||
        list.find((f) => f.name.endsWith(".json"));
      if (!json) throw Error("Оберіть папку з result.json та фотографіями");
      const data = JSON.parse(await json.text());
      if (!d.channel) throw Error("Спочатку підключіть канал ZORI STORE");
      if (!Array.isArray(data.messages))
        throw Error("Експортуйте один канал у форматі JSON");
      if (
        !data.id ||
        ![d.channel, d.channel.replace(/^-100/, "")].includes(String(data.id))
      )
        throw Error("Інший канал у файлі експорту");
      const dict = new Map(
        list.map((f) => [
          f.webkitRelativePath.split("/").slice(1).join("/") || f.name,
          f,
        ]),
      );
      const byName = new Map(list.map((f) => [f.name, f]));
      const groups = groupExport(data, d.channel).flatMap((g) =>
        split && g.guessed
          ? g.entries.map((e) => ({
              ...g,
              key: d.channel + ":m" + e.id,
              text: e.caption,
              entries: [e],
              guessed: false,
            }))
          : [g],
      );
      const rows = groups.map((g) => {
        const photos = g.entries
          .map((e) => dict.get(e.path) || byName.get(e.path.split("/").at(-1)!))
          .filter((f): f is File => !!f);
        const parsed = recognize(
          g.text,
          g.entries.map((e) => e.path),
          g.key,
          d.categories,
          d.settings.rules,
          undefined,
          false,
        );
        const problem = g.entries.some((e) => d.known.includes(e.id))
          ? "Дублікат"
          : g.entries.length !== photos.length
            ? "Немає файлів"
            : parsed.ignore
              ? "Не товар"
              : "";
        return {
          ...g,
          photos,
          name: parsed.product.name,
          price: parsed.product.price,
          reason:
            problem || (parsed.reason ? "Чернетка · " + parsed.reason : ""),
          blocked: !!problem,
        };
      });
      set(rows);
      choose(
        rows
          .filter((g) => !g.blocked && !g.guessed && !g.reason)
          .map((g) => g.key),
      );
      if (!rows.length) log(["Не знайдено повідомлень з фото"]);
    } catch (e) {
      log([err(e)]);
    }
  }
  async function run() {
    lock(true);
    log([]);
    step(0);
    try {
      for (const row of rows.filter((r) => chosen.includes(r.key))) {
        try {
          const entries = [];
          for (const [n, v] of row.entries.entries())
            entries.push({ ...v, url: await upload(row.photos[n]) });
          const res = await action("import", { album: row.album, entries });
          log((prev) => [...prev, row.name + " · " + res.status]);
        } catch (e) {
          log((prev) => [...prev, row.name + " · Помилка · " + err(e)]);
        }
        step((i) => i + 1);
      }
      await refresh();
    } catch (e) {
      log((prev) => [...prev, err(e)]);
    } finally {
      lock(false);
    }
  }
  return (
    <Block title="Імпорт Telegram Desktop">
      <p>
        Виберіть папку експорту з result.json і фото. Альбоми без ID
        визначаються приблизно. Перевірте їх перед імпортом.
      </p>
      <fieldset disabled={busy}>
        <label className="upload">
          Вибрати папку
          <input
            type="file"
            multiple
            {...{ webkitdirectory: "" }}
            onChange={(e) => preview(Array.from(e.target.files || []))}
          />
        </label>
        <label className="upload ml-2">
          JSON та фото
          <input
            type="file"
            multiple
            accept="application/json,image/*"
            onChange={(e) => preview(Array.from(e.target.files || []))}
          />
        </label>
        {rows.length > 0 && (
          <>
            <div className="adminRow">
              <button
                className="chip"
                onClick={() =>
                  choose(
                    chosen.length
                      ? []
                      : rows.filter((r) => !r.blocked).map((r) => r.key),
                  )
                }
              >
                {chosen.length ? "Зняти вибір" : "Вибрати доступні"}
              </button>
              <button className="chip" onClick={() => preview(files, true)}>
                Розділити припущені альбоми
              </button>
            </div>
            <div className="previewList">
              {rows.map((r, i) => (
                <label className="mini" key={i}>
                  <input
                    type="checkbox"
                    checked={chosen.includes(r.key)}
                    disabled={r.blocked}
                    onChange={(e) =>
                      choose(
                        e.target.checked
                          ? [...chosen, r.key]
                          : chosen.filter((k) => k !== r.key),
                      )
                    }
                  />
                  {r.photos[0] && <PreviewPhoto file={r.photos[0]} />}
                  <span>
                    {r.name} · {r.price ? money(r.price) : "—"} ·{" "}
                    {r.entries.length} фото{" "}
                    {r.guessed ? "· Можливий альбом" : ""}
                    <br />
                    {r.reason}
                  </span>
                </label>
              ))}
            </div>
            <button
              className="btn mt-4"
              onClick={run}
              disabled={!chosen.length}
            >
              Імпортувати ({chosen.length})
            </button>
          </>
        )}
      </fieldset>
      {(!!progress || busy) && (
        <progress
          className="w-full"
          value={progress}
          max={Math.max(chosen.length, progress, 1)}
        />
      )}
      <div className="previewList">
        {report.map((r, i) => (
          <p key={i}>{r}</p>
        ))}
      </div>
    </Block>
  );
}
