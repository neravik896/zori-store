"use client";
import { useEffect, useState, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Heart,
  ShoppingBag,
  Search,
  Menu,
  ChevronDown,
  ArrowUpRight,
  ArrowRight,
  X,
  Send,
  ChevronRight,
} from "lucide-react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { Store, Line, Product, linesFor, money } from "@/lib/model";
import { api, titles } from "@/lib/pages";
import { Context, useShop, Panel } from "./context";
import { Home, Catalog, Empty } from "./Catalog";
import { Detail, Options } from "./Detail";
import { Cart, HomeCart, Checkout, Success } from "./Cart";

function useLocal<T>(key: string, init: T): [T, (t: T) => void] {
  const [value, set] = useState(init);
  useEffect(() => {
    function read() {
      try {
        set(JSON.parse(localStorage.getItem(key) || "null") ?? init);
      } catch {}
    }
    read();
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, [key]);
  return [
    value,
    (v: T) => {
      set(v);
      try {
        localStorage.setItem(key, JSON.stringify(v));
      } catch {}
    },
  ];
}
export default function Shop({
  db,
  route,
  slug,
  search,
  hits,
}: {
  db: Store;
  route: string;
  slug?: string;
  search: Record<string, string>;
  hits?: string[];
}) {
  const router = useRouter(),
    prefix = db.demo ? "zori.demo." : "zori.";
  const [cart, setCart] = useLocal<Line[]>(prefix + "cart", []),
    [favs, setFavs] = useLocal<string[]>(prefix + "fav", []),
    [recent, setRecent] = useLocal<string[]>(prefix + "seen", []);
  const [code, setCode] = useLocal(prefix + "code", ""),
    [percent, setPercent] = useState(0);
  const [panel, open] = useState<Panel>(""),
    [quickItem, pick] = useState<Product>(),
    [notice, notify] = useState("");
  const p = db.products.find((p) => p.slug === slug);
  useEffect(() => {
    if (!db.revision || panel || !["home","catalog","new","popular","sale","favorites"].includes(route)) return;
    let active = true;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const latest = await api("revision");
        if (active && latest.revision && latest.revision !== db.revision) router.refresh();
      } catch {
        // Leave the current page usable during a transient outage.
      }
    };
    const interval = setInterval(check, 60000);
    document.addEventListener("visibilitychange", check);
    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", check);
    };
  }, [db.revision, route, panel, router]);
  useEffect(() => {
    if (p) {
      let old: string[] = [];
      try {
        old = JSON.parse(localStorage.getItem(prefix + "seen") || "[]");
      } catch {}
      setRecent([p.id, ...old.filter((id) => id !== p.id)].slice(0, 9));
    }
  }, [slug]);
  useEffect(() => {
    if (!code) {
      setPercent(0);
      return;
    }
    let ok = true;
    api("promo", { code })
      .then((r) => ok && setPercent(r.percent))
      .catch(() => {
        if (ok) {
          setPercent(0);
          setCode("");
        }
      });
    return () => {
      ok = false;
    };
  }, [code]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => notify(""), 2700);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    if (!panel) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") open("");
    };
    window.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", key);
    };
  }, [panel]);
  function add(id: string, qty: number, buy = false) {
    const item = linesFor([{ id, qty }], db.products)[0],
      n = (cart.find((l) => l.id === id)?.qty || 0) + qty;
    if (
      !item ||
      item.p.status !== "active" ||
      n > Math.min(item.v.stock ?? 99, 99)
    ) {
      notify("Недостатньо залишку з урахуванням кошика");
      return;
    }
    setCart([...cart.filter((l) => l.id !== id), { id, qty: n }]);
    if (buy) {
      open("");
      router.push("/checkout");
    } else open("cart");
  }
  const toggle = (id: string) =>
    setFavs(favs.includes(id) ? favs.filter((x) => x !== id) : [id, ...favs]);
  return (
    <MotionConfig reducedMotion="user">
      <Context.Provider
        value={{
          ...db,
          cart,
          setCart,
          favs,
          toggle,
          panel,
          open,
          quick: (p) => {
            pick(p);
            open("quick");
          },
          add,
          code,
          setCode,
          percent,
          setPercent,
          notify,
        }}
      >
        <Header route={route} />
        <main>
          {route === "home" ? (
            <Home />
          ) : route === "product" && p ? (
            <Detail product={p} recent={recent} />
          ) : route === "checkout" ? (
            <Checkout />
          ) : route === "success" ? (
            <Success />
          ) : ["contacts", "delivery", "returns", "privacy"].includes(route) ? (
            <Info route={route} />
          ) : (
            <Catalog route={route} search={search} hits={hits} />
          )}
        </main>
        <Footer />
        <AnimatePresence>
          {panel && panel !== "filter" && (
            <Drawer
              key={panel}
              title={
                {
                  cart: "Кошик",
                  search: "Пошук",
                  menu: "Меню",
                  quick: "Обрати розмір",
                }[panel]
              }
            >
              {panel === "cart" ? (
                route === "home" && !db.demo ? (
                  <HomeCart />
                ) : (
                  <Cart />
                )
              ) : panel === "menu" ? (
                <MobileMenu />
              ) : panel === "search" ? (
                <SearchBox />
              ) : quickItem ? (
                <div className="pad">
                  <img
                    className="w-full max-h-64 object-contain bg-[#f3f7fc] mb-5"
                    src={quickItem.images[0]}
                    alt={quickItem.name}
                  />
                  <Options product={quickItem} compact />
                </div>
              ) : null}
            </Drawer>
          )}
        </AnimatePresence>
        {notice && (
          <div className="toast" role="status">
            {notice}
          </div>
        )}
      </Context.Provider>
    </MotionConfig>
  );
}
function Plane() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
    >
      <path d="M21.95 2.9c.88-.38 1.62.2 1.31 1.66l-3.54 16.68c-.27 1.18-.96 1.47-1.95.91l-5.41-4-2.6 2.5c-.28.28-.52.52-1.06.52l.38-5.5L19.1 6.61c.44-.4-.1-.63-.68-.24L6.05 14.16.74 12.5c-1.15-.35-1.18-1.15.24-1.7z" />
    </svg>
  );
}
export function Logo() {
  const { settings: s } = useShop();
  return (
    <Link href="/" className="logo" aria-label={s.name}>
      {s.logo && s.logo !== "/media/mark.webp" ? (
        <img src={s.logo} alt={s.name} />
      ) : (
        <>
        {s.logo && <img className="mark" src={s.logo} alt="" />}
        <b className="wordmark">
          {s.name === "ZORI STORE" ? (
            <>
              ZORI <i>STORE</i>
            </>
          ) : (
            s.name
          )}
        </b></>
      )}
    </Link>
  );
}
const nav = ["catalog", "new", "sale", "delivery", "contacts"];
function Header({ route }: { route: string }) {
  const { settings: s, demo, open, favs, cart, categories } = useShop();
  return (
    <header>
      <div className="top">
        {s.announcement && (
          <a href={s.channel} target="_blank" rel="noreferrer">
            <Plane />
            {s.announcement}
            <ArrowUpRight size={14} />
          </a>
        )}
        {demo && <span>ДЕМО</span>}
      </div>
      <div className="wrap headerbar">
        <div className="mobile flex gap-3">
          <button aria-label="Меню" onClick={() => open("menu")}>
            <Menu />
          </button>
          <button aria-label="Пошук" onClick={() => open("search")}>
            <Search />
          </button>
        </div>
        <Logo />
        <nav>
          {nav.map((id) => (
            <div key={id} className={id === "catalog" ? "hasMenu" : ""}>
              <Link
                href={"/" + id}
                className={
                  (id === "sale" ? "accent " : "") + (route === id ? "active" : "")
                }
              >
                {titles[id]}
                {id === "catalog" && <ChevronDown size={15} />}
              </Link>
              {id === "catalog" && (
                <div className="mega">
                  <div className="wrap">
                    <Link href="/catalog">
                      <b>Усі товари ↗</b>
                    </Link>
                    {categories.map((c) => (
                      <Link href={"/catalog?category=" + c.id} key={c.id}>
                        {c.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </nav>
        <div className="actions">
          <button
            className="desktop"
            aria-label="Пошук"
            onClick={() => open("search")}
          >
            <Search />
          </button>
          <Link aria-label="Обране" href="/favorites">
            <Heart />
            {favs.length > 0 && <small>{favs.length}</small>}
          </Link>
          <button aria-label="Кошик" onClick={() => open("cart")}>
            <ShoppingBag />
            <small>{cart.reduce((s, l) => s + l.qty, 0)}</small>
          </button>
        </div>
      </div>
    </header>
  );
}
export function Drawer({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const { panel, open } = useShop();
  const left = panel === "menu";
  return (
    <>
      <motion.div
        className="shade"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => open("")}
      />
      <motion.aside
        className={"drawer " + (left ? "left" : "")}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ x: left ? "-100%" : "100%" }}
        animate={{ x: 0 }}
        exit={{ x: left ? "-100%" : "100%" }}
        transition={{ duration: 0.32, ease: [0.22, 0.61, 0.36, 1] }}
      >
        <div className="drawerTop">
          <h2>{title}</h2>
          <button aria-label="Закрити" onClick={() => open("")}>
            <X />
          </button>
        </div>
        {children}
      </motion.aside>
    </>
  );
}
function MobileMenu() {
  const { categories, settings: s, open } = useShop();
  return (
    <div
      className="pad mobNav"
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("a")) open("");
      }}
    >
      {nav.map((id) => (
        <Link className={id === "sale" ? "accent" : ""} key={id} href={"/" + id}>
          {titles[id]}
          <ArrowUpRight size={18} />
        </Link>
      ))}
      <p>Категорії</p>
      <div className="grid grid-cols-2 gap-4 text-sm">
        {categories.map((c) => (
          <Link key={c.id} href={"/catalog?category=" + c.id}>
            {c.name}
          </Link>
        ))}
      </div>
      <a href={s.channel}>
        <Plane />
        Telegram
        <ArrowUpRight size={18} />
      </a>
    </div>
  );
}
function SearchBox() {
  const [q, set] = useState(""),
    [result, show] = useState<Product[]>([]),
    [busy, load] = useState(false),
    [error, fail] = useState("");
  const { products, open } = useShop();
  const router = useRouter();
  useEffect(() => {
    if (!q.trim()) {
      show([]);
      load(false);
      return;
    }
    const controller = new AbortController();
    load(true);
    fail("");
    const t = setTimeout(
      () =>
        fetch("/api/search?q=" + encodeURIComponent(q), {
          signal: controller.signal,
        })
          .then((r) => r.json())
          .then((data) => {
            if (!Array.isArray(data)) throw Error();
            show(data);
          })
          .catch(
            () =>
              !controller.signal.aborted && fail("Не вдалося виконати пошук"),
          )
          .finally(() => !controller.signal.aborted && load(false)),
      230,
    );
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [q]);
  return (
    <div className="pad">
      <form
        className="joined"
        onSubmit={(e) => {
          e.preventDefault();
          open("");
          router.push("/catalog?q=" + encodeURIComponent(q));
        }}
      >
        <input
          autoFocus
          maxLength={80}
          type="search"
          value={q}
          placeholder="Назва, бренд або артикул"
          onChange={(e) => set(e.target.value)}
        />
        <button className="btn" aria-label="Знайти">
          <Search />
        </button>
      </form>
      <h3 className="my-6">
        {q
          ? busy
            ? "Шукаємо…"
            : error || (!result.length ? "Товарів не знайдено" : "Результати")
          : "Новинки"}
      </h3>
      {busy ? (
        <div className="grid gap-3">
          {[1, 2, 3].map((n) => (
            <div className="skeleton h-20" key={n} />
          ))}
        </div>
      ) : (
        (q ? result : products).slice(0, 8).map((p) => (
          <Link
            className="mini"
            key={p.id}
            href={"/product/" + p.slug}
            onClick={() => open("")}
          >
            <img src={p.images[0]} alt="" />
            <span>
              {p.name}
              <br />
              {money(p.price)}
            </span>
            <ChevronRight size={18} />
          </Link>
        ))
      )}
      {result.length > 0 && (
        <Link
          className="btn mt-5"
          href={"/catalog?q=" + encodeURIComponent(q)}
          onClick={() => open("")}
        >
          Усі результати <ArrowRight />
        </Link>
      )}
    </div>
  );
}
function Footer() {
  const { settings: s, demo } = useShop();
  return (
    <footer>
      <div className="wrap">
        <div className="footerTop">
          <div>
            <Logo />
            <p>Одягну тебе на будь-який сезон</p>
          </div>
          <div>
            <b>Магазин</b>
            {nav.slice(0, 3).map((id) => (
              <Link key={id} href={"/" + id}>
                {titles[id]}
              </Link>
            ))}
          </div>
          <div>
            <b>Інформація</b>
            {["delivery", "returns", "privacy"].map((id) => (
              <Link key={id} href={"/" + id}>
                {titles[id]}
              </Link>
            ))}
          </div>
          <div>
            <b>Контакти</b>
            <a href={s.channel}>Telegram-канал ↗</a>
            <a href={s.manager}>Написати менеджеру ↗</a>
            <Link href="/contacts">Усі контакти</Link>
          </div>
        </div>
        <div className="between border-t border-neutral-700 py-5">
          <small>
            © {new Date().getFullYear()} {s.name}
          </small>
          {demo && <small>Демо • Замовлення не надсилаються</small>}
          <Link href="/admin">Адмінка</Link>
        </div>
      </div>
    </footer>
  );
}
function Info({ route }: { route: string }) {
  const { settings: s, demo } = useShop();
  return (
    <div className="wrap section info">
      <h1>{titles[route]}</h1>
      {demo && (
        <p className="accent">
          Демонстраційна версія. Реальні замовлення не приймаються.
        </p>
      )}
      <p className="whitespace-pre-line">
        {route === "contacts"
          ? s.contact
          : route === "privacy"
            ? s.privacy
            : route === "returns"
              ? s.returns
              : s.delivery}
      </p>
      {route === "contacts" && (
        <>
          <a href={s.channel}>
            Telegram-канал <ArrowUpRight />
          </a>
          {s.social && (
            <a href={s.social}>
              Соціальні мережі <ArrowUpRight />
            </a>
          )}
        </>
      )}
      <a href={s.manager} className="btn">
        <Send /> Запитати менеджера
      </a>
    </div>
  );
}
