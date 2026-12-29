import { uploads } from "@/lib/photos";
import { live,query } from "@/lib/db";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ key: string }> },
) {
  const {key}=await params;
 const image=live?(/^[a-f0-9]{64}\.webp$/.test(key) && (await query("select content from store_photos where path=$1",[key]))[0]?.content):uploads.get(key);
  return !image
    ? new Response(null, { status: 404 })
    : new Response(new Uint8Array(image), {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": live?"public,max-age=31536000,immutable":"private,max-age=3600",
        },
      });
}
