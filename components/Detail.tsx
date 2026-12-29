"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  ArrowUpRight,
  Minus,
  Plus,
  ZoomIn,
  ChevronLeft,
  ChevronRight,
  X,
  Ruler,
} from "lucide-react";
import { available, Product, unique } from "@/lib/model";
import { useShop } from "./context";
import { Badge, Fav, Price, Shelf, useSwipe } from "./Catalog";
export function Counter({
  n,
  max,
  set,
}: {
  n: number;
  max: number;
  set: (d: number) => void;
}) {
  return (
    <div className="counter">
      <button
        aria-label="Зменшити"
        disabled={n <= 1}
        onClick={() => set(n - 1)}
      >
        <Minus size={15} />
      </button>
      {n}
      <button
        aria-label="Збільшити"
        disabled={n >= Math.min(max, 99)}
        onClick={() => set(n + 1)}
      >
        <Plus size={15} />
      </button>
    </div>
  );
}
export function Options({
  product: p,
  compact = false,
}: {
  product: Product;
  compact?: boolean;
}) {
  const { add, settings: s, notify } = useShop();
  const [color, pick] = useState(
      p.variants.find((v) => available(p, v))?.color ||
        p.variants[0]?.color ||
        "",
    ),
    [qty, set] = useState(1),
    [size, select] = useState(""),
    [chart, show] = useState(false);
  const variants = p.variants.filter((v) => v.color === color),
    v = variants.find((v) => v.size === size);
  const ok = variants.some((v) => available(p, v));
  const submit = (buy = false) =>
    v && available(p, v)
      ? add(v.id, qty, buy)
      : notify("Оберіть доступний розмір");
  return (
    <div className="options">
      <div className="between meta">
        <b>{p.brand}</b>
        {p.sku && <span>Арт. {p.sku}</span>}
      </div>
      <div className="between gap-4">
        <h1>{p.name}</h1>
        <Fav p={p} />
      </div>
      <Price p={p} />
      <p className="availability">
        <i style={{ background: ok ? "#279858" : "#777" }} />
        {ok
          ? "Є в наявності"
          : "Немає в наявності"}
      </p>
      {color && (
        <>
          <h3>Колір</h3>
          <div className="flex gap-2 flex-wrap">
            {unique(p.variants.map((v) => v.color)).map((c) => (
              <button
                className={"chip " + (color === c ? "chosen" : "")}
                key={c}
                onClick={() => {
                  pick(c);
                  select("");
                  set(1);
                }}
              >
                {c || "Базовий"}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="between">
        <h3>Розмір</h3>
        {p.chart && (
          <button className="chartBtn" onClick={() => show(!chart)}>
            <Ruler size={16} /> Таблиця розмірів
          </button>
        )}
      </div>
      {chart && <pre>{p.chart}</pre>}
      <div className="flex gap-2 flex-wrap">
        {variants.map((v) => (
          <button
            className={"chip " + (size === v.size ? "chosen" : "")}
            disabled={!available(p, v)}
            key={v.id}
            onClick={() => {
              select(v.size);
              set(1);
            }}
          >
            {v.size}
          </button>
        ))}
      </div>
      <div className="buyrow">
        <Counter n={qty} set={set} max={v?.stock ?? 99} />
        <button className="btn blueBtn" disabled={!ok} onClick={() => submit()}>
          <ShoppingBag size={19} />
          Додати в кошик
        </button>
      </div>
      {!compact && (
        <>
          <button
            className="btn w-full"
            disabled={!ok}
            onClick={() => submit(true)}
          >
            Купити зараз
          </button>
          <a className="ask" href={s.manager} target="_blank" rel="noreferrer">
            Запитати менеджера <ArrowUpRight size={17} />
          </a>
          {p.description && (
            <details open>
              <summary>Опис товару</summary>
              <p>{p.description}</p>
            </details>
          )}
          <details>
            <summary>Доставка та оплата</summary>
            <p>{s.delivery}</p>
          </details>
          <details>
            <summary>Обмін і повернення</summary>
            <p>{s.returns}</p>
          </details>
        </>
      )}
    </div>
  );
}
export function Detail({
  product: p,
  recent,
}: {
  product: Product;
  recent: string[];
}) {
  const { products, categories } = useShop(),
    [index, pick] = useState(0),
    [zoom, set] = useState(false),
    move = (d: number) =>
      pick((n) => (n + p.images.length + d) % p.images.length);
  const swipe = useSwipe(move),
    cat = categories.find((c) => c.id === p.category);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key === "Escape") set(false);
      if (e.key === "ArrowLeft") move(-1);
      if (e.key === "ArrowRight") move(1);
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, []);
  const arrows = p.images.length > 1 && (
    <>
      <button
        className="prev"
        aria-label="Попереднє фото"
        onClick={() => move(-1)}
      >
        <ChevronLeft />
      </button>
      <button
        className="next"
        aria-label="Наступне фото"
        onClick={() => move(1)}
      >
        <ChevronRight />
      </button>
    </>
  );
  return (
    <div className="section">
      <div className="wrap">
        <div className="crumbs">
          <Link href="/">Головна</Link> /{" "}
          <Link href={"/catalog?category=" + p.category}>{cat?.name}</Link> /{" "}
          {p.name}
        </div>
        <div className="detail">
          <div>
            <div className="gallery" {...swipe}>
              <img
                src={p.images[index]}
                alt={p.name}
                onClick={() => set(true)}
              />
              <button
                className="zoom"
                aria-label="Збільшити фото"
                onClick={() => set(true)}
              >
                <ZoomIn />
              </button>
              <Badge p={p} />
              {arrows}
            </div>
            <div className="thumbs">
              {p.images.map((url, i) => (
                <button
                  aria-label={"Фото " + (i + 1)}
                  className={i === index ? "chosen" : ""}
                  onClick={() => pick(i)}
                  key={i}
                >
                  <img src={url} alt="" />
                </button>
              ))}
            </div>
          </div>
          <Options product={p} />
        </div>
      </div>
      {zoom && (
        <div role="dialog" className="zoomed" {...swipe}>
          <button aria-label="Закрити" onClick={() => set(false)}>
            <X />
          </button>
          <img alt={p.name} src={p.images[index]} onClick={() => set(false)} />
          {arrows}
        </div>
      )}
      <Shelf
        name="Схожі товари"
        products={products
          .filter((x) => x.id !== p.id && x.category === p.category)
          .slice(0, 4)}
      />
      <Shelf
        name="Нещодавно переглянуті"
        products={recent
          .flatMap((id) => products.filter((x) => x.id === id && id !== p.id))
          .slice(0, 4)}
      />
    </div>
  );
}
