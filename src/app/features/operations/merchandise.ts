import { Component, DestroyRef, computed, inject, signal } from "@angular/core";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { Data } from "../../core/data";
import { Icon } from "../../shared/icon";
import { today } from "../../../../shared/models";
import {
  consolidateMerchandise,
  formatMerchandiseQuantity,
  merchandiseSearchKey,
  type MerchandiseProduct,
} from "../../../../shared/merchandise";

@Component({
  selector: "app-merchandise",
  imports: [ReactiveFormsModule, RouterLink, Icon],
  templateUrl: "./merchandise.html",
  styleUrl: "./merchandise.scss",
})
export class Merchandise {
  private readonly data = inject(Data);
  private readonly destroy = inject(DestroyRef);
  readonly date = new FormControl(today(), { nonNullable: true });
  readonly search = signal("");
  readonly products = signal<MerchandiseProduct[]>([]);
  readonly orderCount = signal(0);
  readonly busy = signal(true);
  readonly error = signal("");
  readonly updatedAt = signal("");
  private request = 0;
  readonly formatQuantity = formatMerchandiseQuantity;
  readonly filtered = computed(() => {
    const query = merchandiseSearchKey(this.search());
    return this.products().filter(p => merchandiseSearchKey(p.name).includes(query));
  });

  constructor() {
    this.destroy.onDestroy(() => this.request++);
    void this.load();
  }

  async load() {
    const request = ++this.request;
    const date = this.date.value;
    this.busy.set(true);
    this.error.set("");
    this.products.set([]);
    this.orderCount.set(0);
    this.updatedAt.set("");
    if (!date) {
      this.busy.set(false);
      return;
    }
    try {
      const orders = await this.data.merchandiseOrders(date);
      if (request !== this.request) return;
      const products = consolidateMerchandise(orders);
      this.products.set(products);
      this.orderCount.set(new Set(orders.filter(o => o.status === "open").map(o => o.id)).size);
      this.updatedAt.set(new Intl.DateTimeFormat("pt-BR", {
        hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo",
      }).format(new Date()));
    } catch (error) {
      if (request === this.request) {
        this.error.set(error instanceof Error ? error.message : "Não foi possível consultar as mercadorias.");
      }
    } finally {
      if (request === this.request) this.busy.set(false);
    }
  }
}
