import { test } from "node:test";
import assert from "node:assert/strict";
import { consolidateMerchandise, formatMerchandiseQuantity, merchandiseSearchKey, type MerchandiseOrder } from "../shared/merchandise";

const order = (id: string, quantity: number, unit: string, overrides: Partial<NonNullable<MerchandiseOrder["order_items"]>[number]> = {}, status: MerchandiseOrder["status"] = "open"): MerchandiseOrder => ({
  id, status, order_items: [{ product_id: "pepino", name: "Pepino", quantity, unit, ...overrides }],
});

test("mercadorias preserva quantidades por pedido e soma apenas unidades iguais", () => {
  const rows = [
    order("a", 6, "kg"), order("b", 1, "cx"), order("c", 12, "kg"),
    order("d", 8, "kg"), order("e", 5, "un"),
    order("cancelado", 50, "kg", {}, "cancelled"),
    order("alface", 2, "un", { product_id: "alface", name: "Alface" }),
  ];
  const groups = consolidateMerchandise(rows);
  assert.deepEqual(groups.map(g => g.name), ["Alface", "Pepino"]);
  const pepino = groups[1];
  assert.equal(pepino.orderCount, 5);
  assert.deepEqual(pepino.entries.map(e => formatMerchandiseQuantity(e.quantity, e.unit)), ["6 kg", "1 cx", "12 kg", "8 kg", "5 un"]);
  assert.deepEqual(pepino.totals.map(e => formatMerchandiseQuantity(e.quantity, e.unit)), ["26 kg", "1 cx", "5 un"]);
});

test("agrupa linhas do mesmo pedido por unidade, sem erro de ponto flutuante", () => {
  const first = order("a", 0.1, "kg");
  first.order_items!.push({ ...first.order_items![0], quantity: 0.2, unit: " KG " });
  first.order_items!.push({ ...first.order_items![0], quantity: 1, unit: "cx" });
  const result = consolidateMerchandise([first, order("b", 0.005, "kg"), first])[0];
  assert.equal(result.orderCount, 2);
  assert.deepEqual(result.entries.map(e => e.quantity), [0.3, 1, 0.005]);
  assert.deepEqual(result.totals.map(e => e.quantity), [0.305, 1]);
  assert.equal(formatMerchandiseQuantity(0.305, "kg"), "0,305 kg");
});

test("usa identidade de catálogo, agrupa históricos por nome e respeita unidades customizadas", () => {
  const groups = consolidateMerchandise([
    order("a", 1, "saco", { product_id: "1", name: "Pepino" }),
    order("b", 2, "saco", { product_id: "2", name: "Pepino" }),
    order("c", 3, "maço", { product_id: null, name: "Hortelã" }),
    order("d", 2, "MAÇO", { product_id: null, name: " hortelã " }),
  ]);
  assert.equal(groups.length, 3);
  assert.equal(groups[0].name, "Hortelã");
  assert.equal(groups[0].totals[0].quantity, 5);
  assert.equal(merchandiseSearchKey("Hortelã"), "hortela");
  assert.deepEqual(consolidateMerchandise([]), []);
  assert.throws(() => consolidateMerchandise([order("bad", NaN, "kg")]), /inválida/);
});
