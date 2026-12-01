export const MAX_AI_MESSAGE = 6000;
export const MAX_AI_ITEMS = 100;
export interface AiOrderRow {
  source: string;
  product_id: string | null;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
  notes: string;
  issue: string;
}
export interface AiOrderDraft {
  items: AiOrderRow[];
  notes: string;
  warnings: string[];
}
