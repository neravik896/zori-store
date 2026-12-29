export const titles: Record<string, string> = {
  home: "",
  catalog: "Каталог",
  new: "Новинки",
  sale: "Знижки",
  delivery: "Доставка та оплата",
  contacts: "Контакти",
  privacy: "Політика конфіденційності",
  returns: "Обмін і повернення",
  favorites: "Обране",
  checkout: "Оформлення замовлення",
  success: "Замовлення прийнято",
  popular: "Популярне",
};
export async function api(path: string, body?: unknown) {
  const file = body instanceof FormData;
  const r = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    headers: file ? {} : { "Content-Type": "application/json" },
    body: body ? (file ? body : JSON.stringify(body)) : undefined,
  });
  const d = await r.json().catch(() => ({ error: "Помилка з’єднання" }));
  if (!r.ok || d.error) throw Error(d.error || "Спробуйте ще раз");
  return d;
}
