import { demoProducts } from "./demo";
import { defaultCategories, defaults, linesFor, available } from "./model";
import { orderSchema } from "./validation";
import { createHash } from "node:crypto";
import { Issue } from "./db";

export function previewStore() {
  return {
    products: demoProducts,
    categories: defaultCategories,
    settings: defaults,
    demo: true,
  };
}
export function previewSearch(term: string) {
  const needle = term.trim().toLowerCase();
  return demoProducts.filter((p) =>
    [
      p.name,
      p.sku,
      p.brand,
      p.description,
      defaultCategories.find((c) => c.id === p.category)?.name,
    ]
      .join(" ")
      .toLowerCase()
      .includes(needle),
  );
}
export function previewDiscount(code: string) {
  if (!code) return 0;
  if (code !== "DROP10") throw new Issue("Промокод недійсний");
  return 10;
}
// Only on hosted demo. No writes, customer persistence or external side effects.
export function previewOrder(input: unknown) {
  const { cart, method, code, total, request } = orderSchema.parse(input);
  const items = linesFor(cart, demoProducts);
  if (
    method !== "cod" ||
    items.length !== cart.length ||
    items.some(({ p, v, qty }) => !available(p, v) || qty > (v.stock ?? 99))
  )
    throw new Issue("Перевірте кошик");
  const sum = items.reduce((n, l) => n + l.p.price * l.qty, 0);
  if (total !== sum - Math.floor((sum * previewDiscount(code)) / 100))
    throw new Issue("Перевірте суму");
  return {
    number: createHash("sha256").update(request).digest().readUInt32BE(),
    method,
    deposit: 0,
    total,
  };
}
