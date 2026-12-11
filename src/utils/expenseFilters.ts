import type { ExpenseFilters } from "../services/expenseApi";

export function withPeriod(filters: ExpenseFilters, from: string | undefined, to: string | undefined): ExpenseFilters {
  if (!from && !to) return { ...filters, from: undefined, to: undefined };
  return { ...filters, from, to, month: undefined, year: undefined, week: undefined };
}

export function withMonthOrWeek(filters: ExpenseFilters, changes: Pick<ExpenseFilters, "month" | "week">): ExpenseFilters {
  const next = { ...filters, ...changes, from: undefined, to: undefined };
  if (next.month && !next.year) next.year = new Date().getFullYear();
  return next;
}

export function hasActiveFilters(filters: ExpenseFilters): boolean {
  return Boolean(
    filters.month || filters.week || filters.category || filters.paidBy ||
    filters.paid !== undefined || filters.from || filters.to
  );
}
