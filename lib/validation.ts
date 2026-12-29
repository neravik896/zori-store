import { z } from "zod";
export const lineSchema = z.object({
  id: z.string().min(1).max(200),
  qty: z.int().min(1).max(99),
});
export const basketSchema = z.object({
  cart: z
    .array(lineSchema)
    .min(1)
    .max(80)
    .refine((a) => new Set(a.map((l) => l.id)).size === a.length),
  code: z.string().trim().max(32).toUpperCase().default(""),
});
const value = z.string().trim().min(1).max(120);
export const customerSchema = z.object({
  first: value,
  last: value,
  phone: z
    .string()
    .transform((t) => t.replace(/[\s()-]/g, ""))
    .pipe(z.string().regex(/^(?:\+?38)?0\d{9}$/)),
  telegram: z
    .string()
    .trim()
    .regex(/^@?[a-zA-Z0-9_]{3,32}$|^$/),
  region: value,
  city: value,
  delivery: z.enum(["Відділення", "Поштомат"]),
  branch: value,
  comment: z.string().max(500),
});
export const orderSchema = basketSchema.extend({
  customer: customerSchema,
  method: z.enum(["cod", "advance", "online"]),
  total: z.int().positive(),
  request: z.uuid(),
  website: z.literal(""),
});
const image = z
  .string()
  .max(1400)
  .refine(
    (s) =>
      s.startsWith("/media/") ||
      s.startsWith("https://") ||
      s.startsWith("/api/images/"),
  );
const link = z.url({ protocol: /^https$/ }).max(500);
export const settingSchema = z
  .object({
    name: value,
    logo: image.or(z.literal("")),
    announcement: z.string().max(160),
    channel: link,
    manager: link,
    social: link.or(z.literal("")),
    contact: z.string().max(500),
    delivery: z.string().max(6000),
    returns: z.string().max(6000),
    privacy: z.string().max(12000),
    benefits: z.array(value).length(3),
    cod: z.boolean(),
    advance: z.boolean(),
    online: z.boolean(),
    deposit: z.int().nonnegative().max(1000000),
    auto: z.boolean(),
    rules: z.string().max(4000),
    banners: z
      .array(
        z.object({
          title: value.max(20),
          label: value.max(70),
          image,
          url: z
            .string()
            .regex(/^\/(?:catalog|product|new|sale)[\p{L}\w?&=.%/-]*$/u),
        }),
      )
      .min(1)
      .max(8),
  })
  .refine((s) => !s.advance || s.deposit > 0);
export const categorySchema = z.object({
  id: value,
  name: value,
  image: image.or(z.literal("")),
});
export const productSchema = z
  .object({
    id: value,
    slug: z
      .string()
      .regex(/^[a-z0-9-]+$/)
      .max(120),
    name: value,
    brand: z.string().max(100),
    sku: z.string().max(100),
    category: value,
    description: z.string().max(8000),
    chart: z.string().max(6000),
    price: z.int().min(0).max(1000000),
    old: z.int().min(0).max(1000000),
    status: z.enum(["sold", "active", "draft", "hidden"]),
    sales: z.int().default(0),
    fresh: z.boolean(),
    sync: z.boolean(),
    version: z.int().optional(),
    images: z.array(image).max(20),
    variants: z
      .array(
        z.object({
          id: z.string(),
          size: value,
          color: z.string().max(60),
          stock: z.int().min(0).max(1000000).nullable(),
        }),
      )
      .max(200),
  })
  .refine(
    (p) =>
      p.status !== "active" ||
      (p.price > 0 && p.images.length > 0 && p.variants.length > 0),
  )
  .refine((p) => !p.old || p.old > p.price)
  .refine(
    (p) =>
      new Set(p.variants.map((v) => v.size + "|" + v.color)).size ===
      p.variants.length,
  );
export const promoSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,32}$/),
  percent: z.int().min(1).max(99),
  expires: z.iso.date().nullable(),
  max_uses: z.int().positive().nullable(),
});
