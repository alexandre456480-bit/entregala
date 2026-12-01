import { test, expect } from "@playwright/test";
import { fixtures, login, noOverflow, oid } from "./app.fixture";
import { today } from "../../shared/models";

test("admin abre Mercadorias, expande produto e vê totais por unidade sem misturar pedidos cancelados", async ({ page }) => {
  await fixtures(page, "admin");
  const order = (id: string, quantity: number, unit: string, status = "open", name = "Pepino") => ({
    id, status, order_items: [{ product_id: name, name, quantity, unit }],
  });
  const rows = [order(oid, 6, "kg"), order("b", 1, "cx"), order("c", 12, "kg"),
    order("d", 8, "kg"), order("e", 5, "un"), order("cancelled", 99, "kg", "cancelled"),
    order("alface", 2, "un", "open", "Alface")];
  await page.route("**/rest/v1/orders?**", async route => {
    const url = new URL(route.request().url());
    if (!url.searchParams.get("select")?.startsWith("id,status,order_items")) return route.fallback();
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(
      url.searchParams.get("delivery_date") === "eq." + today() ? rows : [],
    ) });
  });
  await login(page);
  await page.goto("/admin/mercadorias");
  const section = page.getByRole("region", { name: "Mercadorias do dia" });
  await expect(section.locator(".merch-product-name strong")).toHaveText(["Alface", "Pepino"]);
  const product = section.locator("details").filter({ has: page.getByText("Pepino", { exact: true }) });
  await expect(product).not.toHaveAttribute("open", "");
  await product.locator("summary").click();
  await expect(product.locator(".merch-entry")).toHaveText(["6 kg", "1 cx", "12 kg", "8 kg", "5 un"]);
  await expect(product.locator(".merch-total-quantity")).toHaveText(["26 kg", "1 cx", "5 un"]);
  await expect(product.getByRole("link", { name: "Abrir pedido de Pepino: 6 kg" })).toHaveAttribute("href", "/admin/pedidos/" + oid);
  await product.locator("summary").click();
  await expect(product.locator(".merch-line")).toBeHidden();
  await section.getByLabel("Buscar produto").fill("ALFACE");
  await expect(section.locator(".merch-product-name strong")).toHaveText(["Alface"]);
  await section.getByLabel("Buscar produto").clear();
  await noOverflow(page);
  await section.getByLabel("Data da entrega").fill("2025-01-01");
  await expect(section.getByText("Nenhuma mercadoria nos pedidos desta data.")).toBeVisible();
});
