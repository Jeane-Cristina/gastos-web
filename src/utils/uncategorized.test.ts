import { describe, it, expect } from "vitest";
import { toReviewRows, buildApplyItems, type UncategorizedGroup } from "./uncategorized";

const grupos: UncategorizedGroup[] = [
  { description: "Petromix", count: 2, total: 300, lastDate: "2026-11-01", expenseIds: [1, 2], suggestedCategory: "Gasolina", confidence: 0.95, source: "ia", autoApply: true },
  { description: "Dgg", count: 3, total: 30, lastDate: "2026-10-01", expenseIds: [3, 4, 5], suggestedCategory: "Alimentação", confidence: 0.6, source: "ia", autoApply: false },
  { description: "Zp*63", count: 1, total: 10, lastDate: "2026-09-01", expenseIds: [6], suggestedCategory: null, source: null, autoApply: false },
];

describe("toReviewRows", () => {
  it("preenche só as sugestões automáticas e guarda as outras", () => {
    const rows = toReviewRows(grupos);
    expect(rows.map((r) => r.category)).toEqual(["Gasolina", "", ""]);
    expect(rows[1].suggestion?.category).toBe("Alimentação");
    expect(rows[2].suggestion).toBeUndefined();
  });
});

describe("buildApplyItems", () => {
  it("aplica só as linhas marcadas e com categoria", () => {
    const rows = toReviewRows(grupos);
    rows[1].category = "Lazer";
    rows[0].include = false;
    expect(buildApplyItems(rows)).toEqual([{ expenseIds: [3, 4, 5], category: "Lazer" }]);
  });
});
