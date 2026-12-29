import {
  type Product,
  type Category,
  defaultCategories,
  unique,
  slugify,
} from "./model";
const groups: Record<string, RegExp> = {
  tracksuits:
    /спорт(?:ивн\p{L}*)?\s*(?:костюм|комплект)|tracksuit|essentials fog set|tech fleece/iu,
  tees: /футболк|(?<![a-z])(?:t[\s-]?shirts?|tees?)\b|тішк|тишк/i,
  hoodies: /худ[іиi]|hood(?:ie|y)|\bzip(?:-?up)?\b|кенгуру|з[іи]пк/i,
  sweatshirts: /св[іи]тшот|sweatshirt/i,
  tops: /кофт|ол[іи]мп[іи]йк|кардиган|светр|свитер|лонгсл[іи]в|sweater|longsleeve/i,
  puffers: /пухов|пухан|puffer|down[\s-]jacket/i,
  jackets: /куртк|бомбер|анорак|в[еі]тр[іо]вк|jacket|shell/i,
  jeans: /джинс|jeans/i,
  pants: /штан|брюк|карго|джог[еє]р|pants/i,
  shorts: /шорт|shorts/i,
  shoes:
    /крос[іо]в|кед[иы]|черевик|ботин|взуття|обувь|sneaker|slippers|slides|dior b30|nike mind|balenciaga track|shoes|air max|jordan \d/i,
  accessories:
    /ремін|\b(?:belt|wallet|cap|glasses)\b|годинник|часы|casio|аксесуар|аксессуар|кепк|шапк|рюкзак|сумк|ремен|шкарпет|носки|панам|рукавич|перчатк|браслет/i,
};
// A title can mention another item ("Пуховик під худі"). Match the
// first garment in the title, not the first category in the admin list.
function categoryIn(text: string, categories: Category[], prefixOnly = false) {
  const value = text.trim().toLowerCase();
  const exact = categories.find((c) =>
    [c.id, c.name].some((label) => label && label.toLowerCase() === value),
  );
  if (exact) return exact.id;
  let best: string | undefined;
  let first = prefixOnly ? 1 : Infinity;
  for (const [id, pattern] of Object.entries(groups)) {
    const index = value.search(pattern);
    if (index >= 0 && index < first && categories.some((c) => c.id === id)) {
      best = id;
      first = index;
    }
  }
  for (const c of categories) {
    const index = value.indexOf(c.name.toLowerCase());
    if (c.name && index >= 0 && index < first) {
      best = c.id;
      first = index;
    }
  }
  return best;
}
const brands = [
  "Burberry", "Polo", "Broken Planet", "Corteiz", "Valentino", "Armani", "Gucci", "Versace", "Chrome Hearts", "Gallery Dept", "Purple Brand", "Peace in War", "Bape", "Amiri", "Essentials", "Dior",
  "Casio",
  "Nike",
  "Adidas",
  "New Balance",
  "Stone Island",
  "The North Face",
  "C.P. Company",
  "Puma",
  "Reebok",
  "Asics",
  "Jordan",
  "Carhartt",
  "Zara",
  "Tommy Hilfiger",
  "Levi’s",
  "ZORI",
  "Vans",
  "Converse",
  "Supreme",
  "Stüssy",
  "Balenciaga",
  "Moncler",
  "Lacoste",
];
const sizeScale = [
  "XXS",
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "3XL",
  "4XL",
  "5XL",
];
const labeled = /^(?:розм[іi]р[иів]*|размер[ыаов]*|sizes?)\s*[:—–-]?\s*/iu;
function sizesIn(line: string) {
  const v = line
    .replace(labeled, "")
    .toUpperCase()
    .replace(/[.]+$/, "").trim().replace(/(\d{2}),(5)(?=\D|$)/g,"$1.$2").replace(/2XL/g, "XXL")
    .replace(/XXXL/g, "3XL");
  if (/^СТАНДАРТ(?:НИЙ|НЫЙ|НА|НАЯ)?$|ONE\s*SIZE|УН[ІИ]ВЕРСАЛЬН|БЕЗРОЗМ[ІI]Р/.test(v)) return ["One Size"];
  const range = v.match(/^([A-Z0-9]+)\s*[-–—]\s*([A-Z0-9]+)$/);
  if (range) {
    const [, a, b] = range,
      i = sizeScale.indexOf(a),
      j = sizeScale.indexOf(b);
    if (i >= 0 && j >= i) return sizeScale.slice(i, j + 1);
    if (/^\d\d$/.test(a) && +b >= +a && +b <= +a + 20)
      return Array.from({ length: +b - +a + 1 }, (_, n) => String(+a + n));
  }
  const parts = v.split(/[,/;\s|•]+/).filter(Boolean);
  return parts.every((x) => sizeScale.includes(x) || /^\d{2,3}(?:\.5)?$/.test(x))
    ? unique(parts)
    : [];
}
function clean(s: string) {
  return s
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200d]/gu, " ")
    .replace(/\s+/g, " ")
    .replace(/^[^\p{L}\d]+/u, "")
    .trim();
}
const price =
  /(?:^|[^\d.,])(\d{1,3}(?:[ \u00a0]\d{3})+|\d{1,7})(?=\s*(?:грн|грив|uah|₴))/gi;
const priceLabel =
  /(?:ц[іе]на|варт[іi]сть|стоимость|price|зараз|сейчас|стара|було|было)\s*[:=—–-]?\s*(\d{1,3}(?:[ \u00a0]\d{3})+|\d{1,7})(?!\d|[.,]\d)/gi;
const oldLabel = /стар(?:ая|а|у)|було|было|old\s*price/i;
const gone =
  /нема(?:є)? у наявност|знято з продажу|не в наявност|(?:товар|модель) відсутн(?:ій|я|є|і)|out of stock|\bsold\b|продан[оаиі]?|розпродано|закінчил|нема(?:є)?\s*(?:в\s*)?наявност|нет\s*(?:в\s*)?наличи|закончился/i;
export const soldOut=(text:string)=>gone.test(text);
export type Parsed = { product: Product; ignore: boolean; reason: string };
export function recognize(
  text: string,
  images: string[],
  key: string,
  categories: Category[] = defaultCategories,
  rules = "",
  previous?: Pick<Product, "name" | "category">,
  currentPost = true,
): Parsed {
  text=text.replace(/([0-9])\uFE0F?\u20E3/g,"$1")
    .replace(/(?:ціна|цена|price)\s*:?\s*(\d{2,6})\s*(?:грн|₴)?\s*(?:🔜|➡️?|→|->)\s*(\d{2,6})/gi,"Було $1 грн\nЗараз $2")
    .replace(/(розм[іi]р[иів]*\s*:?[^\n]*?)\(?\b(X{0,2}[SL]|M|\d{2})\s*(?:продано|sold)\)?/gi,"$1 ")
    .replace(/(розм[іi]р[иів]*\s*:?[^\n]*?)\s*\((маломір[^)]+)\)/gi,"$1\n$2")
    .replace(/(?:🕊️?|🔥|💥|✔️?|✅|📏|🔍|⭐️?)/g," ");
  const lines = text
    .normalize("NFKC")
    .replace(/(\d[\d .]*)(?:грн|₴|uah)?\s*(?:→|➡️?|->|=>)\s*(\d[\d .]*)\s*(?:грн|₴|uah)/gi,"\nБуло $1 грн\nЗараз $2 грн")
    .replace(/(\d{1,7})(?:[.,]00)(?=\s*(?:грн|₴|uah))/gi,"$1")
    .replace(/(?:\s*[|•]\s*|\s+(?=(?:📏|💸|💰|📐|🎨)))(?=(?:[📏💸💰📐🎨]\s*)?(?:ц[іе]на|колір|размер|розмір|size|price|в наявності))/giu,"\n")
    .replace(/(\d+)\s*грн?\.?(?=\s|$)/gi,"$1 грн")
    .replace(/(?<![\d.])(\d{1,3})\.(\d{3})(?=\s*(?:грн|грив|uah|₴))/gi,"$1$2")
    .split(/\r?\n/)
    .map(clean)
    .filter(Boolean);
  const excluded =
    lines.some(s=>/розіграш|розыгрыш|giveaway|^реклам|конкурс|переможц|графік роботи|збір коштів|^звіт|^відправк|^наші відгуки|^розклад|^новини|^інформаці|^увага|^опитування|^привіт/i.test(s)) ||
    /^(дроп вже|на 15 пост|всім привіт|нагадую|даже роналду|відгук|отзыв|вітаємо|поздравля|з новим роком|реклама|конкурс|розіграш|графік роботи|важлива інформація|підсумки дня|відправки за)/i.test(
      lines[0] || "",
    );
  let uncertainSizes=false;
  const stockNotice=/(?:^|[^\p{L}])(?:[ув] наявності|в наличии|в наявности|є в наявності|є на складі|на складі|in stock|наявність\s*[:—-]?\s*(?:є|так)|доступн[аіоеий]+(?: до замовлення)?)(?:[^\p{L}]|$)/iu.test(text);
  const uncertainStock=/передзамов|під замов|под заказ|предзаказ|очікує|скоро|уточн(?:іть|ити|яйте)|уточнюйте|pre.?order|\?\s*$/im.test(text);
  let name = "",
    categoryLabel = "",
    brand = "",
    sku = "",
    colors: string[] = [],
    sizes: string[] = [],
    old = 0,
    qty: number | null = null;
  const desc: string[] = [],
    prices: number[] = [];
  const quantities: Record<string, number> = {};
  for (let line of lines) {
    if (
      /^(дроп вже|на 15 пост|всім привіт|нагадую|даже роналду|відгуки|адмін|админ|для (?:замовлення|заказа)|замовити|заказать|пиши|звертай|підписуй|менеджер|наш (?:канал|сайт)|доставка|оплата|https?:|t\.me\/)/i.test(
        line,
      )
    )
      continue;
    line = line.replace(/(?:https?:\/\/|t\.me\/|@)\S+/gi, "").trim();
    if (!line) continue;
    if(/^(?:(?:є )?[ув] наявності|в наличии|in stock|наявність|на складі)\s*[:—-]?\s*$/i.test(line))continue;
    line=line.replace(/^(?:[ув] наявності|в наличии|in stock)\s*[:—-]?\s*/i,"").trim();
    if(!line || /^(?:ц[іе]на|price)\s*:?$|^delivery|^\d+(?:[.,]\d+)?\s*€/i.test(line))continue;
    const categoryField = line.match(
      /^(?:категор[іи]я|category)(?:\s*[:=—–-]\s*|\s+)(.+)$/i,
    );
    if (categoryField) {
      categoryLabel = categoryField[1];
      continue;
    }
    const nums = unique(
      [...line.matchAll(price), ...line.matchAll(priceLabel)].map((m) =>
        Number(m[1].replace(/\s/g, "")),
      ),
    );
    if (nums.length) {
      if (oldLabel.test(line)) {
        old = nums[0];
        prices.push(...nums.slice(1));
      } else prices.push(...nums);
      const head = line
        .split(/ц[іе]на|вартість|стоимость|price|\d[\d ]*(?:грн|₴|uah)/i)[0]
        .replace(/[\s|,—:-]+$/g, "");
      if (
        !name &&
        head.length > 3 &&
        !oldLabel.test(line) &&
        !labeled.test(head) &&
        !gone.test(head)
      )
        name = head;
      if (!labeled.test(line)) continue;
      line = line.split(/ц[іе]на|вартість|price/i)[0].trim();
    }
    const field = line.match(
      /^(бренд|brand|арт(?:икул)?\.?|код|sku|кол[іи]р[и]?|цвет[а]?|colou?rs?|к[іi]льк[іi]сть|количество|залишок|назва|название)(?:\s*[:№#—–-]\s*|\s+)(.+)$/i,
    );
    if (field) {
      const [, k, v] = field;
      if (/бренд|brand/i.test(k)) brand = v;
      else if (/арт|код|sku/i.test(k)) sku = v;
      else if (/наз/i.test(k)) name = v;
      else if (/к[іi]ль|колич|залиш/i.test(k))
        qty = /^\d+\s*(шт\.?)?$/i.test(v) ? parseInt(v) : null;
      else colors = v.split(/\s*[,/;]\s*/).filter(Boolean);
      continue;
    }
    const q = line.match(
      /^(XXS|XS|S|M|L|XL|XXL|[2-5]XL|\d{2})\s*[:хx×]\s*(\d{1,5})\s*(?:шт\.?)?$/i,
    );
    if (q) {
      quantities[q[1].toUpperCase()] = +q[2];
      sizes.push(q[1].toUpperCase());
      continue;
    }
    const found = sizesIn(line);
    if (found.length) {
      sizes.push(...found);
      continue;
    }
    if (labeled.test(line)) {
      if(line.replace(labeled,"").trim()) uncertainSizes=true;
      desc.push(line);
      continue;
    }
    if (
      /^(в наявност|є в наявност|в наличи|наявність|наличие|доступн|in stock|sold|продан|немає в|нет в|категор[іи]я)/i.test(
        line,
      )
    )
      continue;
    if (!name) name = line.replace(/\s*\bSOLD\b.*/i, "").trim();
    else desc.push(line);
  }
  sizes = unique(sizes);
  const values = unique(prices),
    cost = values.length === 1 ? values[0] : 0;
  const hay = (name + " " + lines.join(" ")).toLowerCase();
  const custom = rules
    .split("\n")
    .map((s) => s.split("=").map((s) => s.trim()))
    .find(
      ([k, v]) =>
        k &&
        hay.includes(k.toLowerCase()) &&
        categories.some((c) => c.id === v),
    );
  const existing = previous && previous.category !== "other" &&
    categories.some((c) => c.id === previous.category)
    ? previous.category
    : undefined;
  // Preserve photo-reviewed categories on price/stock edits. A category
  // field or a new descriptive title can still reclassify an item.
  const hints = new Set(desc.map((line) => categoryIn(line, categories, true)));
  hints.delete(undefined);
  const category =
    categoryIn(categoryLabel, categories) ||
    custom?.[1] ||
    (previous?.name === name && existing) ||
    categoryIn(name, categories) ||
    existing ||
    (hints.size === 1 && [...hints][0]) ||
    (categories.some((c) => c.id === "other") ? "other" : undefined);
  brand = brand || brands.find((b) => name.toLowerCase().includes(b.toLowerCase())) || "";
  if (!colors.length)
    colors = [
      name.match(
        /(?:чорний|ч[её]рный|б[іе]лий|белый|сірий|серый|синій|синий|білий|червоний|хакі|black|white|red|blue|grey|gray)/i,
      )?.[0] || "",
    ];
  colors = unique(colors);
  const ignore =
    excluded || (!lines.length && !previous) ||
    (!cost &&
      !sizes.length &&
      !brand &&
      (!category || category === "other") &&
      !gone.test(text) &&
      !!lines.length &&
      !values.length);
  const units=Object.values(quantities);
  const allCounted=sizes.length>0 && sizes.every(v=>quantities[v]!==undefined);
  const unavailable=gone.test(text)||qty===0||(allCounted&&units.every(n=>n===0));
  const reason = [
    !unavailable && (uncertainStock || !(currentPost || stockNotice || (qty!==null && qty>0) || allCounted)) && "наявність",
    (uncertainSizes || sizes.length>20) && "неоднозначні розміри",
    colors.length>10 && "кольори",
    qty!==null && qty>0 && (colors.length>1||sizes.length>1) && !allCounted && "залишки за варіантами",
    !name && "назва",
    !category && "категорія",
    (!cost || (old > 0 && old <= cost) || cost > 1000000) && "ціна",
    !sizes.length && "розміри",
    !images.length && "фото",
    colors.length > 1 &&
      sizes.length > 1 &&
      "відповідність кольорів і розмірів",
  ]
    .filter(Boolean)
    .join(", ");
  const id = "tg-" + key.replace(/[^a-z0-9-]/gi, "-").toLowerCase();
  const product: Product = {
    id,
    slug: slugify(name).slice(0, Math.max(1,119-id.length)) + "-" + id,
    name: name.slice(0, 120) || "Публікація " + key,
    category: category || categories[0]?.id || "other",
    brand: brand.slice(0, 100),
    sku: sku.slice(0, 100),
    description: unique(desc).join("\n"),
    chart: "",
    price: cost,
    old: old > cost ? old : 0,
    images,
    source: key,
    status: unavailable ? "sold" : reason ? "draft" : "active",
    fresh: true,
    sync: true,
    sales: 0,
    variants: colors.slice(0, 10).flatMap((color) =>
      sizes.slice(0, 20).map((size) => ({
        id: "",
        color,
        size,
        stock:
          colors.length === 1
            ? (quantities[size] ?? (sizes.length === 1 ? qty : null))
            : null,
      })),
    ),
  };
  return { product, ignore, reason };
}
export type ExportGroup = {
  key: string;
  text: string;
  album: string;
  entries: { id: number; date: number; path: string; caption: string }[];
  guessed: boolean;
};
export function groupExport(data: any, channel: string) {
  const list: ExportGroup[] = [];
  for (const m of data.messages || []) {
    if (m.type !== "message" || !m.photo || !Number.isSafeInteger(m.id))
      continue;
    const caption = (
      Array.isArray(m.text)
        ? m.text
            .map((v: any) => (typeof v === "string" ? v : v.text || ""))
            .join("")
        : String(m.text || "")
    ).trim();
    const date = Number(m.date_unixtime) || Date.parse(m.date) / 1000;
    const album = String(m.media_group_id || m.grouped_id || "");
    const prev = list.at(-1),
      last = prev?.entries.at(-1);
    const guess =
      !album &&
      prev &&
      !prev.album &&
      last &&
      !caption &&
      m.id === last.id + 1 &&
      Math.abs(date - last.date) <= 2 &&
      prev.entries.length < 10;
    const entry = { id: m.id, date, path: String(m.photo), caption };
    if (prev && ((album && album === prev.album) || guess)) {
      prev.entries.push(entry);
      if (caption) prev.text += "\n" + caption;
      if (guess) prev.guessed = true;
    } else
      list.push({
        key: channel + ":" + (album ? "a" + album : "m" + m.id),
        text: caption,
        entries: [entry],
        album,
        guessed: false,
      });
  }
  return list;
}
