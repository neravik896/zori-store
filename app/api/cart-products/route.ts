import { products, query } from "@/lib/db";
import { origin, rate, respond, fail } from "@/lib/security";
import { basketSchema } from "@/lib/validation";
export async function POST(req: Request) {
  try {
    origin(req);
    await rate(req, "cart-products", 90);
    const { cart } = basketSchema.parse(await req.json());
    return respond(
      await products(
        query,
        false,
        "",
        "cart",
        cart.map((l) => l.id),
      ),
    );
  } catch (e) {
    return fail(e);
  }
}
