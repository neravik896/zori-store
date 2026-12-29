import { test, expect } from "@playwright/test";
import { resolve } from "node:path";
for (const width of [1440, 390])
  test(
    "Storefront, browsing and checkout form at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto("/", { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator("header .logo")).toHaveAccessibleName(
        "ZORI STORE",
      );
      await expect(page.locator("h1")).toBeVisible();
      await expect(page.locator(".category")).toHaveCount(13);
      await expect(page.locator(".shelf .card").first()).toBeVisible();
      await expect(
        page.locator('footer a[href="https://t.me/Zoristoreua"]'),
      ).toBeVisible();
      await page.evaluate(async () => {
        for (const element of document.images) element.loading = "eager";
        await Promise.all(
          [...document.images].map((el) => el.decode().catch(() => null)),
        );
      });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      expect(
        await page.evaluate(() =>
          [...document.images]
            .filter((im) => !im.naturalWidth)
            .map((im) => im.src),
        ),
      ).toEqual([]);
      if (process.env.ZORI_SHOTS)
        await page.screenshot({
          path: resolve(process.env.ZORI_SHOTS, "ZORI-" + width + ".png"),
          fullPage: true,
        });
      await page
        .locator('header button[aria-label="Пошук"]:visible')
        .first()
        .click();
      await page.getByRole("searchbox").fill("Armani");
      await page.getByRole("searchbox").press("Enter");
      await expect(page.locator(".cardInfo")).toHaveCount(1);
      await page.locator(".cardInfo").first().click();
      await expect(page.locator(".options h1")).toContainText(/Armani/i);
      await page
        .locator('.options button[aria-label="Додати в обране"]')
        .click();
      await expect(
        page.locator('.options button[aria-label="Видалити з обраного"]'),
      ).toBeVisible();
      await page.locator(".options .chip").first().click();
      await page.getByRole("button", { name: "Додати в кошик" }).click();
      await page.getByRole("link", { name: "Оформити замовлення" }).click();
      await expect(page.locator("#order")).toBeVisible();
      await expect(page.locator('input[name="phone"]')).toBeVisible();
      await expect(page.locator('input[name="branch"]')).toBeVisible();
      await expect(
        page.locator("#order input[type=radio]").first(),
      ).toBeChecked();
      await expect(
        page.getByRole("radio", { name: /Післяплата/ }),
      ).toBeChecked();
      const advance = page.getByRole("radio", { name: /Передоплата.*150/ });
      await advance.check();
      await expect(advance).toBeChecked();
      await expect(
        page.getByRole("radio", { name: /Післяплата/ }),
      ).not.toBeChecked();
      await expect(
        page.getByRole("radio", { name: /онлайн-оплата/ }),
      ).toHaveCount(0);
      expect(errors).toEqual([]);
    },
  );
test("Public access boundaries", async ({ request }) => {
  expect((await request.get("/api/admin")).status()).toBe(401);
  expect((await request.post("/api/telegram", { data: {} })).status()).toBe(
    403,
  );
  expect((await request.post("/api/worker", { data: {} })).status()).toBe(403);
  expect((await request.get("/api/health")).ok()).toBeTruthy();
});
