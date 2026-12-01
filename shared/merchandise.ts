import type { Order, OrderItem } from "./models";

export type MerchandiseOrder = Pick<Order, "id" | "status"> & {
  order_items?: Pick<OrderItem, "product_id" | "name" | "quantity" | "unit">[];
};

export interface MerchandiseQuantity {
  key: string;
  unit: string;
  quantity: number;
}
export interface MerchandiseEntry extends MerchandiseQuantity {
  orderId: string;
}
export interface MerchandiseProduct {
  key: string;
  name: string;
  orderCount: number;
  entries: MerchandiseEntry[];
  totals: MerchandiseQuantity[];
}

const identity = (value: string) =>
  value.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
const alphabet = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });
const quantityFormatter = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 3,
});

export function formatMerchandiseQuantity(quantity: number, unit: string) {
  return quantityFormatter.format(quantity) + " " + unit;
}

export function merchandiseSearchKey(value: string) {
  return identity(value).normalize("NFD").replace(/\p{M}/gu, "");
}

/** Original quantities from open orders, grouped by product and then order/unit.
 * Integers in thousandths preserve the order quantity precision without float drift.
 */
export function consolidateMerchandise(orders: readonly MerchandiseOrder[]): MerchandiseProduct[] {
  const groups = new Map<string, {
    name: string;
    orders: Set<string>;
    entries: Map<string, MerchandiseEntry>;
    totals: Map<string, MerchandiseQuantity>;
  }>();
  const seen = new Set<string>();
  for (const order of orders) {
    if (order.status !== "open" || seen.has(order.id)) continue;
    seen.add(order.id);
    for (const item of order.order_items ?? []) {
      const unit = item.unit.trim();
      const unitKey = identity(unit);
      const name = item.name.trim();
      // Catalog identity prevents merging distinct products with equal names.
      // Historical/free-text items without a catalog ID are grouped by their name.
      const key = item.product_id ? "id:" + item.product_id : "name:" + identity(name);
      const milli = Math.round(Number(item.quantity) * 1000);
      if (!name || !unitKey || !Number.isSafeInteger(milli) || milli <= 0) {
        throw new Error("Há um item de pedido com quantidade, produto ou unidade inválida.");
      }
      let group = groups.get(key);
      if (!group) {
        group = { name, orders: new Set(), entries: new Map(), totals: new Map() };
        groups.set(key, group);
      }
      group.orders.add(order.id);
      const entryKey = JSON.stringify([order.id, unitKey]);
      const entry = group.entries.get(entryKey) ?? {
        key: entryKey, orderId: order.id, unit, quantity: 0,
      };
      const total = group.totals.get(unitKey) ?? {
        key: unitKey, unit, quantity: 0,
      };
      entry.quantity += milli;
      total.quantity += milli;
      if (!Number.isSafeInteger(total.quantity)) {
        throw new Error("O total de mercadorias excede a precisão suportada.");
      }
      group.entries.set(entryKey, entry);
      group.totals.set(unitKey, total);
    }
  }
  return [...groups.entries()].map(([key, group]) => ({
    key,
    name: group.name,
    orderCount: group.orders.size,
    entries: [...group.entries.values()].map(e => ({ ...e, quantity: e.quantity / 1000 })),
    totals: [...group.totals.values()].map(t => ({ ...t, quantity: t.quantity / 1000 })),
  })).sort((a, b) => alphabet.compare(a.name, b.name) || a.key.localeCompare(b.key));
}
