import { applySuggestion, type RowSuggestion, type SuggestionSource } from "./categorySuggestions";

export interface UncategorizedGroup {
  description: string;
  count: number;
  total: number;
  lastDate: string;
  expenseIds: number[];
  suggestedCategory: string | null;
  confidence?: number | null;
  source?: SuggestionSource | null;
  autoApply?: boolean;
}

export interface ReviewRow {
  description: string;
  count: number;
  total: number;
  expenseIds: number[];
  category: string;
  include: boolean;
  suggestion?: RowSuggestion;
}

export function toReviewRows(groups: UncategorizedGroup[]): ReviewRow[] {
  return groups.map((g) => {
    const { category, suggestion } = applySuggestion(g.description, [g]);
    return {
      description: g.description,
      count: g.count,
      total: g.total,
      expenseIds: g.expenseIds,
      category,
      include: true,
      suggestion,
    };
  });
}

export function rowsToApply(rows: ReviewRow[]): ReviewRow[] {
  return rows.filter((r) => r.include && r.category.trim() !== "");
}

export function buildApplyItems(rows: ReviewRow[]): { expenseIds: number[]; category: string }[] {
  return rowsToApply(rows).map((r) => ({ expenseIds: r.expenseIds, category: r.category.trim() }));
}
