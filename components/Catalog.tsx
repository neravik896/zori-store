"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useRef,
  useState,
  useEffect,
  type PointerEvent,
  type TouchEvent,
} from "react";
import {
  ArrowRight,
  ArrowLeft,
  ArrowUpRight,
  Heart,
  Plus,
  SlidersHorizontal,
  ChevronDown,
  Send,
  ShoppingBag,
  Ruler,
  Check,
  X,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { available, discount, money, Product, unique } from "@/lib/model";
import { titles } from "@/lib/pages";
import { useShop } from "./context";
import { Drawer } from "./Shop";

export function useSwipe(onMove: (n: number) => void) {
  const start = useRef([0, 0]);
  return {
    onTouchStart: (e: TouchEvent) => {
      start.current = [e.touches[0].clientX, e.touches[0].clientY];
    },
    onTouchEnd: (e: TouchEvent) => {
      const dx = start.current[0] - e.changedTouches[0].clientX;
      if (
        Math.abs(dx) > 44 &&
        Math.abs(dx) > Math.abs(start.current[1] - e.changedTouches[0].clientY)
      )
        onMove(Math.sign(dx));
    },
  };
}
function Arrows({ move, title }: { move: (d: number) => void; title: string }) {
  return (
    <div className="arrows">
      <button aria-label={title + " назад"} onClick={() => move(-1)}>
        <ArrowLeft />
      </button>
      <button aria-label={title + " вперед"} onClick={() => move(1)}>
        <ArrowRight />
      </button>
    </div>
  );
}
function Hero() {
  const {
      settings: { banners },
    } = useShop(),
    [n, set] = useState(0),
    b = banners[n],
    move = (d: number) => set((v) => (v + d + banners.length) % banners.length);
  const swipe = useSwipe(move);
  const bannerVersion: Record<string, string> = {
    "/media/winter.webp": "/media/winter.webp?v=2",
    "/media/core.webp": "/media/core.webp?v=2",
    "/media/run.webp": "/media/run.webp?v=2",
  };
  const src = bannerVersion[b.image] ?? b.image;
  return (
    <section
      className="hero"
      {...swipe}
      aria-roledescription="карусель"
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        e.currentTarget.style.setProperty(
          "--x",
          (e.clientX / window.innerWidth - 0.5) * -12 + "px",
        );
      }}
      onPointerLeave={(e) => e.currentTarget.style.setProperty("--x", "0px")}
    >
      <AnimatePresence initial={false}>
        <motion.div
          className="scene"
          key={src + n}
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.55 }}
        >
          <img
            alt=""
            src={src}
            fetchPriority="high"
            style={
              b.image === "/media/run.webp"
                ? { objectPosition: "86% top" }
                : undefined
            }
          />
        </motion.div>
      </AnimatePresence>
      <div className="wrap heroIn">
        <motion.div
          className="copy"
          key={n}
          initial={{ y: 12 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.44 }}
        >
          <div className="eyebrow">
            <span />
            {b.label}
          </div>
          <h1
            style={
              b.title.length > 12
                ? { fontSize: "clamp(42px,6vw,110px)", maxWidth: "9em" }
                : undefined
            }
          >
            {b.title}
          </h1>
          <p>Одягну тебе на будь-який сезон</p>
          <Link className="btn blueBtn" href={b.url}>
            Перейти до каталогу
            <ArrowRight size={22} />
          </Link>
        </motion.div>
        {banners.length > 1 && (
          <div className="heroFoot between">
            <div className="pager">
              <b>0{n + 1}</b>
              <div>
                {banners.map((slide, i) => (
                  <button
                    key={i}
                    className={i === n ? "selected" : ""}
                    aria-label={"Слайд " + (i + 1)}
                    onClick={() => set(i)}
                  />
                ))}
              </div>
              <span>0{banners.length}</span>
            </div>
            <Arrows move={move} title="Банер" />
          </div>
        )}
      </div>
    </section>
  );
}
function tilt(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== "mouse") return;
  const el = e.currentTarget,
    b = el.getBoundingClientRect();
  el.style.setProperty(
    "--ry",
    ((e.clientX - b.left) / b.width - 0.5) * 24 + "deg",
  );
  el.style.setProperty(
    "--rx",
    ((e.clientY - b.top) / b.height - 0.5) * -20 + "deg",
  );
}
function Categories() {
  const { categories } = useShop(),
    rail = useRef<HTMLDivElement>(null);
  function move(d: number) {
    const el = rail.current!;
    const max = el.scrollWidth - el.clientWidth;
    const width =
      (el.children[1] as HTMLElement)?.offsetLeft -
      (el.children[0] as HTMLElement)?.offsetLeft;
    el.scrollTo({
      left:
        d < 0 && el.scrollLeft < 3
          ? max
          : d > 0 && max - el.scrollLeft < 3
            ? 0
            : el.scrollLeft + d * (width || 200) * 2,
      behavior: "smooth",
    });
  }
  if (!categories.length) return null;
  return (
    <section className="wrap categories">
      <div className="heading">
        <h2>Популярні категорії</h2>
        <Arrows move={move} title="Категорії" />
      </div>
      <div className="rail" ref={rail}>
        {categories.map((c) => (
          <Link
            className="category"
            key={c.id}
            href={"/catalog?category=" + c.id}
            onPointerMove={tilt}
          >
            {c.image && <img src={c.image} alt={c.name} />}
            <span>
              {c.name}
              <ArrowUpRight />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
export function Home() {
  const { products, settings } = useShop();
  return (
    <>
      <Hero />
      <Categories />
      <Shelf
        name="Новинки"
        href="/new"
        products={products.filter((p) => p.fresh).slice(0, 4)}
      />
      <Shelf
        name="Популярні товари"
        href="/popular"
        products={[...products].sort((a, b) => b.sales - a.sales).slice(0, 4)}
      />
      <Shelf
        name="Знижки"
        href="/sale"
        products={products.filter((p) => discount(p)).slice(0, 4)}
      />
      <div className="center py-12">
        <Link className="btn" href="/catalog">
          Дивитися всі товари <ArrowUpRight />
        </Link>
      </div>
      <section className="benefits wrap">
        {settings.benefits.map((b, i) => {
          const Icon = [Send, Ruler, ShoppingBag][i];
          return (
            <div key={i}>
              <Icon />
              {b}
            </div>
          );
        })}
      </section>
    </>
  );
}
export function Fav({ p }: { p: Product }) {
  const { favs, toggle } = useShop(),
    on = favs.includes(p.id);
  return (
    <button
      aria-label={on ? "Видалити з обраного" : "Додати в обране"}
      aria-pressed={on}
      onClick={() => toggle(p.id)}
      className="fav"
    >
      <Heart
        fill={on ? "#0066ff" : "none"}
        color={on ? "#0066ff" : "currentColor"}
      />
    </button>
  );
}
export function Price({ p }: { p: Product }) {
  return (
    <div className="price">
      <b className={discount(p) ? "accent" : ""}>{money(p.price)}</b>
      {discount(p) > 0 && <del>{money(p.old)}</del>}
    </div>
  );
}
export function Badge({ p }: { p: Product }) {
  return (
    <div className="badge">
      {p.status === "sold" || p.variants.every((v) => v.stock === 0) ? (
        <span>SOLD OUT</span>
      ) : (
        <>
          {p.fresh && <span>NEW</span>}
          {!!discount(p) && <span className="sale">SALE −{discount(p)}%</span>}
        </>
      )}
    </div>
  );
}
function Card({ p }: { p: Product }) {
  const { quick } = useShop(),
    url = "/product/" + p.slug,
    sizes = unique(
      p.variants.filter((v) => available(p, v)).map((v) => v.size),
    );
  return (
    <motion.article
      className="card"
      initial={{ y: 10 }}
      whileInView={{ y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.42 }}
    >
      <div className="photo" onPointerMove={tilt}>
        <Link href={url}>
          <img loading="lazy" src={p.images[0]} alt={p.name} />
          {p.images[1] && (
            <img
              className="secondary"
              alt=""
              loading="lazy"
              src={p.images[1]}
            />
          )}
        </Link>
        <Badge p={p} />
        <Fav p={p} />
        {!!sizes.length && (
          <button
            className="add"
            onClick={() => quick(p)}
            aria-label={"Швидко додати " + p.name}
          >
            <Plus />
          </button>
        )}
      </div>
      <Link href={url} className="cardInfo">
        <small>{p.brand || "ZORI STORE"}</small>
        <h3>{p.name}</h3>
        <Price p={p} />
        <div className="sizes">
          {sizes.join("   ") ||
            "Немає в наявності"}
        </div>
      </Link>
    </motion.article>
  );
}
export function Shelf({
  products,
  name,
  href,
}: {
  products: Product[];
  name: string;
  href?: string;
}) {
  return products.length ? (
    <section className="wrap shelf">
      <div className="heading">
        <h2>{name}</h2>
        {href && (
          <Link className="all" href={href}>
            Дивитися всі <ArrowUpRight size={18} />
          </Link>
        )}
      </div>
      <div className="grid4">
        {products.map((p) => (
          <Card p={p} key={p.id} />
        ))}
      </div>
    </section>
  ) : null;
}
export function Empty({ text }: { text: string }) {
  const { open } = useShop();
  return (
    <div className="empty">
      <p>{text}</p>
      <Link href="/catalog" className="btn" onClick={() => open("")}>
        Перейти до каталогу <ArrowRight />
      </Link>
    </div>
  );
}
export function Crumbs({ title }: { title: string }) {
  return (
    <div className="crumbs">
      <Link href="/">Головна</Link> / {title}
    </div>
  );
}
const sorts = [
  "Спочатку нові",
  "Спочатку дешевші",
  "Спочатку дорожчі",
  "За популярністю",
  "За розміром знижки",
];
export function Catalog({
  route,
  search,
  hits,
}: {
  route: string;
  search: Record<string, string>;
  hits?: string[];
}) {
  const { products, categories, favs, open, panel } = useShop();
  // Back can restore cached page props from before an in-place filter change.
  const params = useSearchParams();
  const category = params.get("category");
  const [sort, setSort] = useState(route === "popular" ? 3 : 0),
    [facets, choose] = useState<Record<string, string[]>>({}),
    [min, lo] = useState(""),
    [max, hi] = useState(""),
    [stock, toggle] = useState(false);
  const [limit, more] = useState(24);
  const selected: Record<string, string[]> = {
    category: category ? [category] : [],
    ...facets,
  };
  const filtered = products.filter((p) =>
    route === "favorites"
      ? favs.includes(p.id)
      : route === "sale"
        ? discount(p) > 0
        : route === "new"
          ? p.fresh
          : true,
  );
  const showHits = !!hits && !!params.get("q");
  const cat = categories.find((c) => c.id === category);
  const title = showHits
    ? "Пошук «" + search.q + "»"
    : route === "catalog" && cat
      ? cat.name
      : titles[route];
  const opts: { id: string; label: string; data: string[] }[] = [
    { id: "category", label: "Категорія", data: categories.map((c) => c.id) },
    {
      id: "size",
      label: "Розмір",
      data: unique(filtered.flatMap((p) => p.variants.map((v) => v.size))),
    },
    { id: "brand", label: "Бренд", data: unique(filtered.map((p) => p.brand)) },
    {
      id: "color",
      label: "Колір",
      data: unique(filtered.flatMap((p) => p.variants.map((v) => v.color))),
    },
  ];
  const match = (field: string, v: string) =>
    !selected[field]?.length || selected[field].includes(v);
  function updateLocation(category?: string, clearSearch = false) {
    const url = new URL(window.location.href);
    if (category) url.searchParams.set("category", category);
    else url.searchParams.delete("category");
    if (clearSearch) url.searchParams.delete("q");
    window.history.replaceState(null, "", url);
  }
  function change(key: string, v: string) {
    if (key === "category") {
      updateLocation(category === v ? undefined : v);
      more(24);
      return;
    }
    const a = facets[key] || [];
    choose({
      ...facets,
      [key]: a.includes(v) ? a.filter((x) => x !== v) : [...a, v],
    });
  }
  const list = filtered
    .filter(
      (p) =>
        (!showHits || hits?.includes(p.id)) &&
        match("category", p.category) &&
        match("brand", p.brand) &&
        (!min || p.price >= +min) &&
        (!max || p.price <= +max) &&
        ((!stock && !selected.color?.length && !selected.size?.length) ||
          p.variants.some(
            (v) =>
              match("color", v.color) &&
              match("size", v.size) &&
              (!(stock || selected.size?.length) || available(p, v)),
          )),
    )
    .sort(
      (a, b) =>
        [
          0,
          a.price - b.price,
          b.price - a.price,
          b.sales - a.sales,
          discount(b) - discount(a),
        ][sort],
    );
  function reset() {
    choose({});
    updateLocation(undefined, true);
    more(24);
    lo("");
    hi("");
    toggle(false);
  }
  const count =
    Object.values(selected).flat().length +
    Number(stock) +
    Number(!!(min || max));
  return (
    <section className="wrap section catalog">
      <Crumbs title={title} />
      <h1>
        {title} <sup>{list.length}</sup>
      </h1>
      <div className="between tools">
        <button className="outlineBtn" onClick={() => open("filter")}>
          <SlidersHorizontal size={18} />
          Фільтри {count ? "(" + count + ")" : ""}
        </button>
        <label className="select">
          <select
            value={sort}
            aria-label="Сортування"
            onChange={(e) => setSort(+e.target.value)}
          >
            {sorts.map((s, i) => (
              <option value={i} key={s}>
                {s}
              </option>
            ))}
          </select>
          <ChevronDown size={17} />
        </label>
      </div>
      {(!!count || showHits) && (
        <div className="tags">
          {Object.entries(selected).flatMap(([key, arr]) =>
            arr.map((x) => (
              <button key={key + x} onClick={() => change(key, x)}>
                {categories.find((c) => c.id === x)?.name || x} <X size={14} />
              </button>
            )),
          )}
          {stock && (
            <button onClick={() => toggle(false)}>
              Є в наявності <X size={14} />
            </button>
          )}
          <button onClick={reset}>Скинути все</button>
        </div>
      )}
      {list.length ? (
        <div className="grid4">
          {list.slice(0, limit).map((p) => (
            <Card key={p.id} p={p} />
          ))}
        </div>
      ) : count || showHits ? (
        <div className="empty">
          <p>За цими параметрами нічого не знайдено</p>
          <button className="btn" onClick={reset}>
            Скинути фільтри
          </button>
        </div>
      ) : (
        <Empty
          text={
            route === "favorites"
              ? "Тут з’являться ваші улюблені речі"
              : "Товарів поки немає"
          }
        />
      )}
      {limit < list.length && (
        <button className="btn mx-auto mt-8" onClick={() => more(limit + 24)}>
          Показати ще
        </button>
      )}
      <AnimatePresence>
        {panel === "filter" && (
          <Drawer title="Фільтри">
            <div className="pad filters">
              <label className="check">
                <input
                  type="checkbox"
                  checked={stock}
                  onChange={(e) => toggle(e.target.checked)}
                />
                Є в наявності
              </label>
              <h3>Ціна, ₴</h3>
              <div className="flex gap-3">
                <input
                  type="number"
                  min={0}
                  placeholder="Від"
                  value={min}
                  onChange={(e) => lo(e.target.value)}
                />
                <input
                  type="number"
                  min={0}
                  placeholder="До"
                  value={max}
                  onChange={(e) => hi(e.target.value)}
                />
              </div>
              {opts.map(({ id, label, data }) => (
                <div key={id}>
                  <h3>{label}</h3>
                  <div className="flex gap-2 flex-wrap">
                    {data.filter(Boolean).map((x) => (
                      <button
                        className={
                          "chip " + (selected[id]?.includes(x) ? "chosen" : "")
                        }
                        aria-pressed={!!selected[id]?.includes(x)}
                        key={x}
                        onClick={() => change(id, x)}
                      >
                        {categories.find((c) => c.id === x)?.name || x}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="drawerBottom between">
              <button className="underline" onClick={reset}>
                Скинути
              </button>
              <button className="btn" onClick={() => open("")}>
                <Check size={18} />
                Показати ({list.length})
              </button>
            </div>
          </Drawer>
        )}
      </AnimatePresence>
    </section>
  );
}
