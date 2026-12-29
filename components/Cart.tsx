"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Trash2, Check, ShoppingBag, X } from "lucide-react";
import {
  available,
  linesFor,
  money,
  payments,
  payKeys,
  type Receipt,
} from "@/lib/model";
import { api } from "@/lib/pages";
import { Context, useShop } from "./context";
import { Counter } from "./Detail";
import { Crumbs, Empty } from "./Catalog";
function useSummary() {
  const { cart, products, percent } = useShop(),
    lines = linesFor(cart, products);
  const subtotal = lines.reduce((s, l) => s + l.qty * l.p.price, 0),
    original = lines.reduce(
      (s, l) => s + l.qty * Math.max(l.p.price, l.p.old),
      0,
    );
  const saving = Math.floor((subtotal * percent) / 100);
  return {
    lines,
    subtotal,
    saving,
    original,
    total: subtotal - saving,
    invalid:
      lines.length !== cart.length ||
      lines.some((l) => !available(l.p, l.v) || l.qty > (l.v.stock ?? 99)),
  };
}
function Summary() {
  const { saving, subtotal, original, total } = useSummary();
  const { code, setCode, setPercent, demo } = useShop();
  const [value, set] = useState(code),
    [error, fail] = useState("");
  async function apply() {
    try {
      const r = await api("promo", { code: value });
      setCode(value.toUpperCase().trim());
      setPercent(r.percent);
      fail("");
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <div className="summary">
      {code ? (
        <div className="between">
          <span>Промокод {code}</span>
          <button
            type="button"
            aria-label="Видалити промокод"
            onClick={() => {
              setCode("");
              set("");
              setPercent(0);
            }}
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        <div className="joined">
          <input
            placeholder={demo ? "Промокод · DROP10" : "Промокод"}
            value={value}
            onChange={(e) => set(e.target.value)}
            maxLength={32}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                apply();
              }
            }}
          />
          <button
            className="btn"
            type="button"
            disabled={!value}
            onClick={apply}
          >
            Застосувати
          </button>
        </div>
      )}
      {error && <p className="accent">{error}</p>}
      <div className="between">
        <span>Сума товарів</span>
        <b>{money(original)}</b>
      </div>
      {original > subtotal && (
        <div className="between">
          <span>Знижка на товари</span>
          <span>−{money(original - subtotal)}</span>
        </div>
      )}
      {saving > 0 && (
        <div className="between accent">
          <span>За промокодом</span>
          <span>−{money(saving)}</span>
        </div>
      )}
      <div className="between total">
        <b>Разом</b>
        <b>{money(total)}</b>
      </div>
    </div>
  );
}
export function Cart() {
  const { cart, setCart, open, notify } = useShop(),
    { lines, invalid } = useSummary();
  const remove = (id: string) => setCart(cart.filter((l) => l.id !== id));
  if (!cart.length) return <Empty text="Ваш кошик порожній" />;
  return (
    <>
      <div className="pad grow">
        {lines.map(({ p, v, id, qty }) => (
          <div className="cartRow" key={id}>
            <Link href={"/product/" + p.slug} onClick={() => open("")}>
              <img alt={p.name} src={p.images[0]} />
            </Link>
            <div>
              <div className="between">
                <b>{p.name}</b>
                <button aria-label="Видалити товар" onClick={() => remove(id)}>
                  <Trash2 size={17} />
                </button>
              </div>
              <div className="flex items-center gap-3 my-3">
                {v.color}
                <select
                  aria-label="Змінити розмір"
                  value={id}
                  onChange={(e) => {
                    const newId = e.target.value,
                      n = qty + (cart.find((l) => l.id === newId)?.qty || 0);
                    if (
                      n >
                      Math.min(
                        99,
                        p.variants.find((v) => v.id === newId)?.stock ?? 99,
                      )
                    )
                      return notify("Недостатньо товару");
                    setCart([
                      ...cart.filter((l) => l.id !== id && l.id !== newId),
                      { id: newId, qty: n },
                    ]);
                  }}
                >
                  {p.variants
                    .filter((x) => x.color === v.color)
                    .map((x) => (
                      <option
                        key={x.id}
                        value={x.id}
                        disabled={!available(p, x) || qty > (x.stock ?? 99)}
                      >
                        {x.size}
                      </option>
                    ))}
                </select>
              </div>
              <div className="between">
                <Counter
                  n={qty}
                  max={v.stock ?? 99}
                  set={(num) =>
                    setCart(
                      cart.map((l) => (l.id === id ? { id, qty: num } : l)),
                    )
                  }
                />
                <b>{money(qty * p.price)}</b>
              </div>
            </div>
          </div>
        ))}
        {cart
          .filter((l) => !lines.some((x) => l.id === x.id))
          .map((l) => (
            <button key={l.id} onClick={() => remove(l.id)}>
              Видалити недоступний товар <Trash2 />
            </button>
          ))}
      </div>
      <div className="drawerBottom">
        <Summary />
        {invalid ? (
          <p className="accent">Перевірте наявність, кількість та розміри</p>
        ) : (
          <Link
            href="/checkout"
            className="btn blueBtn w-full"
            onClick={() => open("")}
          >
            Оформити замовлення
            <ArrowRight size={20} />
          </Link>
        )}
        <button className="ask w-full" onClick={() => open("")}>
          Продовжити покупки
        </button>
      </div>
    </>
  );
}
function Suggest({
  label,
  name,
  city,
  type,
}: {
  label: string;
  name: string;
  city?: string;
  type?: string;
}) {
  const [value, set] = useState(""),
    [items, list] = useState<string[]>([]);
  useEffect(() => {
    if (value.length < 2) {
      list([]);
      return;
    }
    let alive = true;
    const timer = setTimeout(
      () =>
        api("nova", { term: value, city, type })
          .then((d) => alive && list(d))
          .catch(() => list([])),
      420,
    );
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [value, city, type]);
  return (
    <label>
      {label} *
      <input
        name={name}
        required
        maxLength={120}
        autoComplete="off"
        placeholder="Введіть вручну або оберіть"
        list={name}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
      <datalist id={name}>
        {items.map((t, i) => (
          <option key={i} value={t} />
        ))}
      </datalist>
    </label>
  );
}
export function Checkout() {
  const { demo, cart, code, settings: s, setCart, setCode, open } = useShop(),
    router = useRouter();
  const { lines, total, invalid } = useSummary();
  const [method, choose] = useState(payKeys.find((k) => s[k])),
    [type, kind] = useState("Відділення"),
    [busy, send] = useState(false),
    [error, fail] = useState(""),
    [city, setCity] = useState(""),
    pending = useRef(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending.current || invalid || !method) return;
    const { website, ...customer } = Object.fromEntries(
      new FormData(e.currentTarget),
    );
    pending.current = true;
    send(true);
    fail("");
    try {
      const request =
        sessionStorage.getItem("zori-request") || crypto.randomUUID();
      sessionStorage.setItem("zori-request", request);
      const order: Receipt = await api("orders", {
        cart,
        code,
        customer,
        website,
        method,
        total,
        request,
      });
      sessionStorage.setItem("zori-result", JSON.stringify(order));
      sessionStorage.removeItem("zori-request");
      setCart([]);
      setCode("");
      router.replace("/success");
    } catch (e) {
      fail((e as Error).message);
      if ((e as Error).message.includes("змінилися"))
        sessionStorage.removeItem("zori-request");
      send(false);
      pending.current = false;
    }
  }
  if (!lines.length && !busy) return <Empty text="Кошик порожній" />;
  return (
    <section className="wrap section checkout">
      <Crumbs title="Оформлення" />
      <h1>Оформлення замовлення</h1>
      {demo && (
        <p className="demoNote">
          Демонстраційний режим. Використовуйте вигадані дані. Оплати та
          відправлення не буде.
        </p>
      )}
      <div className="checkgrid">
        <form id="order" className="fields" onSubmit={submit}>
          <h2>01 / Контактні дані</h2>
          <label>
            Ім’я *
            <input
              name="first"
              autoComplete="given-name"
              required
              maxLength={60}
            />
          </label>
          <label>
            Прізвище *
            <input
              name="last"
              autoComplete="family-name"
              required
              maxLength={60}
            />
          </label>
          <label>
            Телефон *
            <input
              name="phone"
              type="tel"
              autoComplete="tel"
              placeholder="+380 XX XXX XX XX"
              required
              maxLength={22}
            />
          </label>
          <label>
            Telegram
            <input name="telegram" placeholder="@username" maxLength={33} />
          </label>
          <input
            className="honey"
            name="website"
            tabIndex={-1}
            aria-hidden
            autoComplete="off"
          />
          <h2>02 / Нова пошта</h2>
          <label>
            Область *
            <input
              required
              name="region"
              autoComplete="address-level1"
              maxLength={100}
            />
          </label>
          <div onChange={(e) => setCity((e.target as HTMLInputElement).value)}>
            <Suggest name="city" label="Місто" />
          </div>
          <label>
            Тип доставки
            <select
              name="delivery"
              value={type}
              onChange={(e) => kind(e.target.value)}
            >
              <option>Відділення</option>
              <option>Поштомат</option>
            </select>
          </label>
          <Suggest
            key={type}
            name="branch"
            label={type + " №"}
            city={city}
            type={type}
          />
          <h2>03 / Оплата</h2>
          {payKeys
            .filter((k) => s[k])
            .map((k) => (
              <label key={k} className="check full">
                <input
                  type="radio"
                  checked={method === k}
                  onChange={() => choose(k)}
                />
                {payments[k]}
                {k === "advance"
                  ? " · " + money(Math.min(total, s.deposit))
                  : ""}
              </label>
            ))}
          {!method && (
            <a className="accent full" href={s.manager}>
              Способи оплати недоступні. Зверніться до менеджера ↗
            </a>
          )}
          <label className="full">
            Коментар
            <textarea name="comment" maxLength={500} />
          </label>
          <label className="check full">
            <input type="checkbox" required />
            <span>
              Погоджуюся з{" "}
              <Link href="/privacy" target="_blank" className="underline">
                політикою конфіденційності
              </Link>
            </span>
          </label>
        </form>
        <aside>
          <div className="between">
            <h2>Ваш кошик</h2>
            <button onClick={() => open("cart")} aria-label="Редагувати кошик">
              <ShoppingBag />
            </button>
          </div>
          {lines.map(({ p, v, id, qty }) => (
            <div className="mini" key={id}>
              <img src={p.images[0]} alt="" />
              <span>
                {p.name}
                <br />
                {v.color} · {v.size} × {qty}
              </span>
              <b>{money(p.price * qty)}</b>
            </div>
          ))}
          <Summary />
          {(invalid || error) && (
            <p className="accent mb-4" role="alert">
              {error || "Перевірте доступність товарів у кошику"}
            </p>
          )}
          <button
            form="order"
            disabled={busy || invalid || !method}
            className="btn blueBtn w-full"
          >
            {busy
              ? "Зберігаємо…"
              : demo
                ? "Оформити демозамовлення"
                : "Підтвердити замовлення"}
            <ArrowRight size={19} />
          </button>
        </aside>
      </div>
    </section>
  );
}
export function Success() {
  const { demo, settings } = useShop(),
    [order, set] = useState<Receipt>();
  useEffect(() => {
    const data = sessionStorage.getItem("zori-result");
    if (data) set(JSON.parse(data));
  }, []);
  if (!order) return <Empty text="Немає останнього замовлення" />;
  return (
    <section className="empty success">
      <Check size={54} color="#0066ff" />
      <h1>
        {demo ? "Демозамовлення" : "Замовлення"} №{order.number} прийнято
      </h1>
      <p>
        {money(order.total)} · {payments[order.method]}
      </p>
      {demo && (
        <p>Це тест. Оплата не стягується, дані не надсилалися менеджеру.</p>
      )}
      {!demo&&order.method==="advance"&&order.transferCard&&<div><h2>Передоплата {money(order.deposit)}</h2><p>Картка для переказу</p><strong style={{userSelect:"all",fontSize:"1.25rem"}}>{order.transferCard.match(/.{1,4}/g)?.join(" ")}</strong><p>У призначенні вкажіть №{order.number}. Залишок при отриманні — {money(order.total-order.deposit)}. Оплату перевірить менеджер.</p></div>}
      {order.method === "advance" && !order.transferCard && (
        <a className="underline" href={settings.manager}>
          Узгодити передоплату {money(order.deposit)} з менеджером ↗
        </a>
      )}
      {!demo && order.payment && (
        <form action="https://www.liqpay.ua/api/3/checkout" method="POST">
          <input type="hidden" name="data" value={order.payment.data} />
          <input
            type="hidden"
            name="signature"
            value={order.payment.signature}
          />
          <button className="btn blueBtn">Оплатити через LiqPay</button>
        </form>
      )}
      <Link href="/catalog" className="btn">
        До каталогу <ArrowRight />
      </Link>
    </section>
  );
}

// A cached home page knows only the three shelves. Fetch the actual basket
// when opened so returning visitors can still edit unrelated items.
export function HomeCart() {
  const ctx = useShop();
  const ids = JSON.stringify(ctx.cart.map((l) => l.id).sort());
  const [result, set] = useState<{
    key: string;
    products: typeof ctx.products;
  } | null>(null);
  const [error, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (ids === "[]") return;
    let current = true;
    fail(false);
    api("cart-products", {
      cart: JSON.parse(ids).map((id: string) => ({ id, qty: 1 })),
    })
      .then((products) => {
        if (current) set({ key: ids, products });
      })
      .catch(() => {
        if (current) fail(true);
      });
    return () => {
      current = false;
    };
  }, [ids, attempt]);
  if (!ctx.cart.length) return <Cart />;
  if (error)
    return (
      <button className="btn" onClick={() => retry((n) => n + 1)}>
        Спробувати ще раз
      </button>
    );
  if (result?.key !== ids) return <div className="skeleton h-32 m-6" />;
  return (
    <Context.Provider value={{ ...ctx, products: result.products }}>
      <Cart />
    </Context.Provider>
  );
}
