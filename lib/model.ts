export const categoryNames = [
  "Худі",
  "Футболки",
  "Пуховики",
  "Джинси",
  "Взуття",
  "Аксесуари",
  "Світшоти",
  "Штани",
  "Кофти",
  "Куртки",
  "Шорти",
  "Спортивні костюми",
  "Інше",
];
export const categoryIds = [
  "hoodies",
  "tees",
  "puffers",
  "jeans",
  "shoes",
  "accessories",
  "sweatshirts",
  "pants",
  "tops",
  "jackets",
  "shorts",
  "tracksuits",
  "other",
];
export type Category = { id: string; name: string; image: string };
export const defaultCategories = categoryNames.map((name, i) => ({
  id: categoryIds[i],
  name,
  image: "/media/" + (i === 12 ? 22 : i + 1) + ".webp",
}));
export type Variant = {
  id: string;
  size: string;
  color: string;
  stock: number | null;
};
export type Product = {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category: string;
  sku: string;
  description: string;
  chart: string;
  price: number;
  old: number;
  images: string[];
  variants: Variant[];
  status: "active" | "draft" | "hidden" | "sold";
  sales: number;
  fresh: boolean;
  sync: boolean;
  source?: string;
  post?: number;
  reviewNote?: string;
  version?: number;
};
export type Line = { id: string; qty: number };
export type Banner = {
  title: string;
  label: string;
  image: string;
  url: string;
};
export const payments = {
  cod: "Післяплата",
  advance: "Передоплата",
  online: "Повна онлайн-оплата",
};
export const states = {
  new: "Нове",
  confirmed: "Підтверджено",
  sent: "Відправлено",
  done: "Виконано",
  cancelled: "Скасовано",
};
export type OrderState = keyof typeof states;
export const defaults = {
  name: "ZORI STORE",
  logo: "/media/mark.webp",
  announcement: "Нові дропи першими в нашому Telegram",
  channel: "https://t.me/+zykXcGXHJBRhYmFk",
  manager: "https://t.me/Zoristoreua",
  social: "",
  contact: "Замовлення та підбір розміру у Telegram — @Zoristoreua",
  delivery:
    "Доставляємо по Україні Новою поштою у відділення й поштомати. Строки, вартість доставки та умови оплати уточнюйте в менеджера.",
  returns: "Щоб уточнити умови обміну або повернення, зверніться до менеджера.",
  privacy:
    "Під час оформлення замовлення магазин отримує ваші контактні дані та адресу відділення для обробки й відправлення замовлення. З питань обробки даних звертайтеся до менеджера.",
  benefits: [
    "Новинки в Telegram",
    "Підбір розміру з менеджером",
    "Оформлення без реєстрації",
  ],
  cod: true,
  advance: false,
  online: false,
  deposit: 0,
  auto: true,
  rules: "",
  banners: [
    {
      title: "Winter Drop",
      label: "Нова колекція  •  FW 26/27",
      image: "/media/winter.webp",
      url: "/catalog",
    },
    {
      title: "Street Core",
      label: "Базові речі  •  ZORI",
      image: "/media/core.webp",
      url: "/catalog?category=hoodies",
    },
    {
      title: "Footwear",
      label: "Вибір сезону  •  Взуття",
      image: "/media/run.webp",
      url: "/catalog?category=shoes",
    },
  ],
};
export type Settings = typeof defaults;
export type Store = {
  revision?: string;
  products: Product[];
  categories: Category[];
  settings: Settings;
  demo: boolean;
};
export const money = (n: number) =>
  new Intl.NumberFormat("uk-UA").format(n) + " ₴";
export function available(p: Product, v: Variant) {
  return p.status === "active" && (v.stock === null || v.stock > 0);
}
export const discount = (p: Product) =>
  p.old > p.price ? Math.round(100 * (1 - p.price / p.old)) : 0;
export const unique = <T>(arr: T[]) => Array.from(new Set(arr));
export function slugify(str: string) {
  const chars = "абвгґдеєжзиіїйклмнопрстуфхцчшщьюяыэёъ";
  const latin =
    "a b v h g d e ye zh z y i yi y k l m n o p r s t u f kh ts ch sh shch - yu ya y e yo -".split(
      " ",
    );
  return (
    [...str.toLowerCase()]
      .map((c) => latin[chars.indexOf(c)] ?? c)
      .join("")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 72) || "item"
  );
}
export function linesFor(cart: Line[], products: Product[]) {
  const index = new Map(
    products.flatMap((p) => p.variants.map((v) => [v.id, { p, v }] as const)),
  );
  return cart.flatMap((l) => {
    const item = index.get(l.id);
    return item ? [{ ...l, ...item }] : [];
  });
}
export const payKeys = Object.keys(payments) as (keyof typeof payments)[];
export type Receipt = {
  number: number;
  total: number;
  method: keyof typeof payments;
  deposit: number;
  transferCard?:string;
  payment?: { data: string; signature: string };
};
export type Order = {
  id: number;
  state: OrderState;
  paid: boolean;
  customer: Record<string, string>;
  method: keyof typeof payments;
  deposit: number;
  ttn: string;
  total: number;
  created: string;
  items: {
    image?:string;
    name: string;
    size: string;
    color: string;
    qty: number;
    price: number;
  }[];
};
export type Promo = {
  code: string;
  percent: number;
  expires: string | null;
  uses: number;
  max_uses: number | null;
};
export type SyncLog = {
  key: string;
  note: string;
  created: string;
  status: string;
};
