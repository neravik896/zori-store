import { z } from "zod";
import { live } from "./db";
export async function nova(input: unknown) {
  const apiKey = process.env.NOVA_POSHTA_API_KEY;
  if (!live || !apiKey) return [];
  const { term, city, type } = z
    .object({
      term: z.string().min(2).max(120),
      city: z.string().max(120).optional(),
      type: z.string().max(20).optional(),
    })
    .parse(input);
  if (type && !city) return [];
  const result = await fetch("https://api.novaposhta.ua/v2.0/json/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(4500),
    body: JSON.stringify({
      apiKey,
      modelName: "Address",
      calledMethod: city ? "getWarehouses" : "getCities",
      methodProperties: {
        FindByString: term,
        Limit: "60",
        ...(city ? { CityName: city } : {}),
      },
    }),
  });
  const { data } = await result.json();
  return Array.isArray(data)
    ? data
        .map((i: { Description: string }) => i.Description)
        .filter(
          (s: string) => !city || /поштомат/i.test(s) === (type === "Поштомат"),
        )
        .slice(0, 15)
    : [];
}
