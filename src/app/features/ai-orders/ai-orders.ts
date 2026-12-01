import { Component, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Router, RouterLink } from "@angular/router";
import { Data } from "../../core/data";
import { Feedback } from "../../core/feedback";
import { Icon } from "../../shared/icon";
import { today, type Establishment, type Product, type MeasurementUnit } from "../../../../shared/models";
import { MAX_AI_MESSAGE, MAX_AI_ITEMS, type AiOrderDraft, type AiOrderRow } from "../../../../shared/ai-order";

@Component({
  selector: "app-ai-orders",
  imports: [FormsModule, RouterLink, Icon],
  templateUrl: "./ai-orders.html",
  styleUrl: "./ai-orders.scss",
})
export class AiOrders {
  private data = inject(Data);
  private feedback = inject(Feedback);
  private router = inject(Router);
  readonly establishments = signal<Establishment[]>([]);
  readonly products = signal<Product[]>([]);
  readonly units = signal<MeasurementUnit[]>([]);
  readonly search = signal("");
  readonly establishment = signal("");
  readonly date = signal(today());
  readonly message = signal("");
  readonly parsedMessage = signal("");
  readonly draft = signal<AiOrderDraft | null>(null);
  readonly busy = signal(true);
  readonly loaded = signal(false);
  readonly interpreting = signal(false);
  readonly saving = signal(false);
  readonly saved = signal(false);
  readonly reviewed = signal(false);
  readonly error = signal("");
  readonly uncertainSave = signal(false);
  readonly maxMessage = MAX_AI_MESSAGE;
  readonly maxItems = MAX_AI_ITEMS;
  readonly filtered = computed(() => {
    const normalize = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
    const query = normalize(this.search().trim());
    return this.establishments().filter(e => e.id === this.establishment() || normalize(e.name + " " + (e.trade_name || "")).includes(query));
  });
  readonly stale = computed(() => !!this.draft() && this.message().trim() !== this.parsedMessage());
  readonly incomplete = computed(() => this.draft()?.items.filter(row => !this.valid(row)).length ?? 0);
  readonly canSave = computed(() => {
    const d = this.draft();
    return this.loaded() && !this.interpreting() && !this.saving() && !this.saved() && !this.uncertainSave() &&
      !!this.establishment() && /^\d{4}-\d{2}-\d{2}$/.test(this.date()) &&
      !!d?.items.length && !this.stale() && this.incomplete() === 0 && this.reviewed();
  });
  constructor() { void this.load(); }
  async load() {
    this.busy.set(true); this.error.set("");
    try {
      const [est, products, units] = await Promise.all([this.data.activeEstablishments(), this.data.products(), this.data.units()]);
      this.establishments.set(est); this.products.set(products.filter(p => p.active)); this.units.set(units);
      this.loaded.set(true);
    } catch (e) { this.error.set((e as Error).message); }
    finally { this.busy.set(false); }
  }
  canLeave() {
    if (this.saving()) return false;
    if (this.saved() || (!this.message().trim() && !this.draft())) return true;
    return this.feedback.confirm("Descartar rascunho?", "O texto e as revisões não foram salvos como pedido.", "Descartar");
  }
  setMessage(value: string) { this.message.set(value); this.reviewed.set(false); }
  setEstablishment(value: string) { this.establishment.set(value); this.reviewed.set(false); }
  setDate(value: string) { this.date.set(value); this.reviewed.set(false); }
  async interpret() {
    if (this.interpreting() || this.saving() || this.uncertainSave() || !this.establishment() || this.message().trim().length < 2) return;
    if (this.draft() && !await this.feedback.confirm("Reinterpretar pedido?", "A nova interpretação substituirá as correções feitas no rascunho.", "Reinterpretar")) return;
    if (this.interpreting()) return;
    this.interpreting.set(true); this.error.set(""); this.reviewed.set(false);
    const message = this.message().trim();
    try {
      const result = await this.data.api<AiOrderDraft>("ai-orders", { establishment_id: this.establishment(), message });
      this.draft.set(result); this.parsedMessage.set(message);
    } catch (e) { this.error.set((e as Error).message); }
    finally { this.interpreting.set(false); }
  }
  valid(row: AiOrderRow) {
    const validNumber = (n: number | null, min: number, max: number, scale: number) =>
      n !== null && Number.isFinite(n) && n >= min && n <= max && Math.abs(n * scale - Math.round(n * scale)) < 0.00001;
    return this.products().some(p => p.id === row.product_id) && this.units().some(u => u.abbreviation === row.unit) &&
      validNumber(row.quantity, 0.001, 999999, 1000) &&
      (row.unit_price === null || validNumber(row.unit_price, 0, 9999999, 100)) && row.notes.length <= 1000;
  }
  update(index: number, patch: Partial<AiOrderRow>) {
    this.reviewed.set(false);
    this.draft.update(d => d ? { ...d, items: d.items.map((row, i) => i === index ? { ...row, ...patch } : row) } : null);
  }
  setNotes(notes: string) {
    this.reviewed.set(false); this.draft.update(d => d ? { ...d, notes } : null);
  }
  add() {
    this.reviewed.set(false);
    this.draft.update(d => d && d.items.length < MAX_AI_ITEMS ? { ...d, items: [...d.items, {
      source: "Adicionado manualmente", product_id: null, quantity: null, unit: null, unit_price: null, notes: "", issue: "",
    }] } : d);
  }
  async remove(index: number) {
    const row = this.draft()?.items[index];
    if (!row || !await this.feedback.confirm("Remover item?", "Este item não fará parte do pedido confirmado.", "Remover")) return;
    this.reviewed.set(false);
    this.draft.update(d => d ? { ...d, items: d.items.filter((_, i) => i !== index) } : null);
  }
  async save() {
    const d = this.draft();
    if (!d || !this.canSave()) return;
    this.saving.set(true); this.error.set("");
    try {
      const id = await this.data.api<string>("orders", {
        id: null, establishment_id: this.establishment(), delivery_date: this.date(),
        notes: d.notes.trim(), status: "open", expected_updated_at: null, route_id: null,
        items: d.items.map(row => ({
          product_id: row.product_id, name: this.products().find(p => p.id === row.product_id)!.name,
          quantity: row.quantity, unit: row.unit, unit_price: row.unit_price, notes: row.notes.trim(),
        })),
      });
      this.saved.set(true);
      this.feedback.toast("Pedido cadastrado com sucesso.");
      await this.router.navigate(["/admin/pedidos", id]);
    } catch {
      // A transport failure can occur after the server commits. Never blindly retry.
      this.uncertainSave.set(true);
      this.error.set("Não foi possível confirmar o salvamento. Confira a lista de pedidos antes de tentar novamente, para evitar duplicidade. Seu rascunho permanece nesta tela.");
    } finally { this.saving.set(false); }
  }
  async allowRetry() {
    if (await this.feedback.confirm("Liberar nova tentativa?", "Confirme que você verificou os pedidos da data e que este pedido ainda não existe.", "Já conferi")) {
      this.uncertainSave.set(false); this.reviewed.set(false); this.error.set("");
    }
  }
}
