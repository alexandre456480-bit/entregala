import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeDraft } from "../server/services/ai-order";
const products = [{ id: "p1", name: "Pepino" }, { id: "p2", name: "Tomate" }];
const units = [{ abbreviation: "KG", name: "Quilo" }, { abbreviation: "CX", name: "Caixa" }];
const row = { source: "6kg pepino", product: 0, quantity: 6, unit: 0, unit_price: null, notes: "", issue: "" };
test("preserva linhas e unidades separadas sem agregação", () => {
  const result = normalizeDraft({ items: [row, {...row, source: "meia caixa pepino", quantity: .5, unit: 1}], notes: "", warnings: [] }, products, units);
  assert.deepEqual(result.items.map(i => [i.product_id,i.quantity,i.unit]), [["p1",6,"KG"],["p1",.5,"CX"]]);
});
test("índices inexistentes, quantidade inválida e unidade ausente viram pendências", () => {
  const result = normalizeDraft({ items: [{...row, product: 999, quantity: -2, unit: null, unit_price: 1.123}], notes: "", warnings: [] }, products, units);
  assert.equal(result.items[0].product_id,null);
  assert.equal(result.items[0].unit,null);
  assert.equal(result.items[0].quantity,null);
  assert.equal(result.items[0].unit_price,null);
  assert.match(result.items[0].issue,/Confirme a quantidade/);
});
test("rejeita contrato malformado, campos extras e mais de 100 itens", () => {
  assert.throws(() => normalizeDraft({ items: [{...row, product: "p1"}], notes: "", warnings: [] }, products, units));
  assert.throws(() => normalizeDraft({ items: [{...row, status:"open"}], notes: "", warnings: [] }, products, units));
  assert.throws(() => normalizeDraft({ items: Array(101).fill(row), notes: "", warnings: [] }, products, units));
});
