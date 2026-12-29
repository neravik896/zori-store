import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createHmac, createHash } from "node:crypto";
import { z } from "zod";
import { live, query, Issue, site } from "./db";

import { equal } from "./orders";
import { cloud, preview } from "./runtime";
const windows = new Map<string, { end: number; n: number }>();
const key = "zori-session";
function sessionToken(exp: number) {
  const secret = live ? process.env.ZORI_SESSION_SECRET : process.env.DEMO_ADMIN_PASSWORD;
  if (!secret || secret.length < (live ? 32 : 12) || (cloud && !live)) return "";
  return (
    exp +
    "." +
    createHmac("sha256", secret)
      .update("zori:" + exp)
      .digest("hex")
  );
}
export async function allowed(token?: string) {
  if (!token) return false;
  const exp = Number(token.split(".")[0]);
  return exp > Date.now() && equal(token,sessionToken(exp));
}
export async function auth() {
  if (!(await allowed((await cookies()).get(key)?.value)))
    throw new Issue("Увійдіть як адміністратор", 401);
}
export async function login(input: unknown) {
  const { email, password } = z
    .object({
      email: z.string().max(300),
      password: z.string().min(1).max(256),
    })
    .parse(input);
  let token = "";
  if (live) {
    const digest = createHash("sha256").update(password.trim()).digest("hex");
    const rows=await query("delete from zori_login where channel=$1 and digest=$2 and expires>now() returning channel",[process.env.TELEGRAM_CHANNEL_ID || "",digest]);
    if(rows.length) token=sessionToken(Date.now()+3600000);
  } else if(equal(password,process.env.DEMO_ADMIN_PASSWORD||""))
    token=sessionToken(Date.now()+3600000);
  if (!(await allowed(token)))
    throw new Issue("Невірні дані або бракує прав доступу", 401);
  (await cookies()).set(key, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: live,
    path: "/",
    maxAge: 3600,
  });
}
export async function logout() {
  (await cookies()).delete(key);
}
export async function rate(req: Request, name: string, limit = 45) {
  const ip = req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";
  const bucket = createHash("sha256")
    .update(name + ":" + ip)
    .digest("hex");
  if (preview) {
    const now = Date.now();
    let window = windows.get(bucket);
    if (!window || window.end <= now) {
      if (windows.size >= 2048) windows.delete(windows.keys().next().value!);
      window = { end: now + 60000, n: 0 };
      windows.set(bucket, window);
    }
    if (++window.n > limit)
      throw new Issue("Забагато запитів. Зачекайте хвилину.", 429);
    return;
  }
  const [v] = await query(
    `insert into request_limits values($1,1,now()+interval '1 minute')
 on conflict(bucket) do update set counter=case when request_limits.expires<now() then 1 else request_limits.counter+1 end,
 expires=case when request_limits.expires<now() then now()+interval '1 minute' else request_limits.expires end returning counter`,
    [bucket],
  );
  if (v.counter > limit)
    throw new Issue("Забагато запитів. Зачекайте хвилину.", 429);
  if (Math.random() < 0.02)
    await query(
      "delete from request_limits where expires<now()-interval '1 day'",
    );
}
export function origin(req: Request) {
  const from = req.headers.get("origin");
  if (
    live
      ? from !== site
      : from && new URL(from).host !== req.headers.get("host")
  )
    throw new Issue("Недійсне джерело запиту", 403);
}
export function respond(data: unknown, status = 200) {
  return NextResponse.json(data ?? { ok: true }, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
export function fail(e: unknown) {
  if (e instanceof Issue) return respond({ error: e.message }, e.status);
  if (e instanceof z.ZodError || e instanceof SyntaxError)
    return respond(
      { error: "Перевірте поля форми, телефон і формат даних." },
      400,
    );
  if ((e as any)?.code === "23505")
    return respond({ error: "Такий запис уже існує" }, 409);
  if ((e as any)?.code === "23503")
    return respond({ error: "Запис використовується в інших розділах" }, 409);
  console.error("Store operation failed:", (e as any)?.code || "unexpected");
  return respond({ error: "Не вдалося виконати дію. Спробуйте ще раз." }, 500);
}
