import sharp from "sharp";
import { Issue, live,query } from "./db";
import { supabase } from "./supabase";
import { createHash } from "node:crypto";
const memory = globalThis as typeof globalThis & {
  zoriImages?: Map<string, Buffer>;
};
export const uploads = (memory.zoriImages ??= new Map<string, Buffer>());
export async function saveImage(raw: Buffer) {
  if (raw.length > 12_000_000) throw new Issue("Файл завеликий");
  let buffer;
  try {
    const pipeline = sharp(raw, { limitInputPixels: 30000000 });
    if (
      !["jpeg", "png", "webp", "avif", "heif"].includes(
        (await pipeline.metadata()).format || "",
      )
    )
      throw Error();
    buffer = await pipeline
      .rotate()
      .resize({
        width: 2200,
        height: 2200,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 88 })
      .toBuffer();
  } catch {
    throw new Issue("Некоректне зображення");
  }
  const path = createHash("sha256").update(buffer).digest("hex") + ".webp";
  if (!live) {
    uploads.set(path, buffer);
    return "/api/images/" + path;
  }
  if(process.env.PHOTO_STORAGE !== "supabase"){
  await query("insert into store_photos(path,content) values($1,$2) on conflict do nothing",[path,buffer]);
  return "/api/images/"+path;
  }
  const bucket = supabase(true).storage.from("products");
  const { error } = await bucket.upload(path, buffer, {
    contentType: "image/webp",
    cacheControl: "31536000",
    upsert: true,
  });
  if (error) throw new Issue("Помилка Supabase Storage");
  return bucket.getPublicUrl(path).data.publicUrl;
}
