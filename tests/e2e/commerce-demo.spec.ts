import { test, expect, type Page } from "@playwright/test";

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("demo-"), "Use the isolated demo config.");
  void page;
});

async function seedCart(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("moema_cookie_consent", "accepted");
    if (!sessionStorage.getItem("demo-test-seeded")) {
      localStorage.setItem("cart", JSON.stringify({ version: 1, items: [{
        id: "11111111-1111-4111-8111-111111111111", name: "MOEMA Classic Bag", price: 250000,
        image: "/bag-1.jpg", color: "Black", quantity: 2, slug: "moema-classic-bag",
      }] }));
      sessionStorage.setItem("demo-test-seeded", "true");
    }
  });
}

test("Midtrans payment screen trusts server status and removes manual payment controls", async ({ page }, testInfo) => {
  await seedCart(page);
  const id = "11111111-1111-4111-8111-111111111111";
  let status = "pending";
  await page.route(`**/api/payments/${id}`, route => route.fulfill({ json: {
    orderId: id, amount: 500000, status, gatewayStatus: status === "paid" ? "settlement" : "pending",
    redirectUrl: "https://app.sandbox.midtrans.com/snap/v2/test-token", createdAt: new Date().toISOString(),
    details: { customerName: "Pembeli", address: "Jl. Mawar, Surabaya", shippingFee: 0, items: [{ productId: id, name: "MOEMA Classic Bag", color: "Black", quantity: 2, price: 250000 }] },
  } }));
  await page.goto(`/payment/${id}?transaction_status=settlement`);
  await expect(page.getByRole("heading", { name: "Menunggu pembayaran" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Bayar dengan Midtrans" })).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Confirm Payment|Cancel Payment|Payment Expired/ })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("midtrans-pending.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  status = "paid";
  await page.getByRole("button", { name: "Periksa status pembayaran" }).click();
  await expect(page.getByRole("heading", { name: "Pembayaran berhasil" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Bayar dengan Midtrans" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Pembayaran berhasil" })).toBeVisible();
});

test("payment access failures show a retry without fabricated bank details", async ({ page }) => {
  await seedCart(page);
  await page.route("**/api/payments/*", route => route.fulfill({ status: 403, json: { error: "Anda tidak memiliki akses ke pesanan ini." } }));
  await page.goto("/payment/11111111-1111-4111-8111-111111111111");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Anda tidak memiliki akses");
  await expect(page.getByRole("button", { name: "Coba lagi" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Bayar dengan Midtrans" })).toHaveCount(0);
});

test("corrupt session and invalid login destination recover safely", async ({ page }) => {
  await seedCart(page);
  await page.goto("/login?next=https://example.com");
  await page.evaluate(() => sessionStorage.setItem("moema-commerce-demo-v1", "invalid-json"));
  await page.reload();
  await page.getByRole("button", { name: "Lanjut sebagai Tamu" }).click();
  await expect(page).toHaveURL("/checkout");
});
