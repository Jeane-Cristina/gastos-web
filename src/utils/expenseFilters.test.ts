import { describe, it, expect } from "vitest";
import { withPeriod, withMonthOrWeek, hasActiveFilters } from "./expenseFilters";
import { filtersToParams } from "../services/expenseApi";

describe("filtro de período livre", () => {
  it("escolher uma data do período desliga mês, ano e semana", () => {
    const next = withPeriod({ month: 12, year: 2026, week: 2, category: "Lazer" }, "2026-10-01", undefined);
    expect(next).toEqual({ category: "Lazer", from: "2026-10-01", to: undefined, month: undefined, year: undefined, week: undefined });
  });

  it("limpar as duas datas não mexe nos outros filtros", () => {
    expect(withPeriod({ category: "Lazer", from: "2026-10-01" }, undefined, undefined))
      .toEqual({ category: "Lazer", from: undefined, to: undefined });
  });

  it("escolher um mês desliga o período e volta para o ano atual", () => {
    const next = withMonthOrWeek({ from: "2026-10-01", to: "2026-11-30" }, { month: 3 });
    expect(next.from).toBeUndefined();
    expect(next.to).toBeUndefined();
    expect(next.month).toBe(3);
    expect(next.year).toBe(new Date().getFullYear());
  });

  it("o período entra como filtro ativo (aparece o 'Limpar filtros')", () => {
    expect(hasActiveFilters({ to: "2026-11-30" })).toBe(true);
    expect(hasActiveFilters({ year: 2026 })).toBe(false);
  });

  it("manda from e to na URL", () => {
    expect(filtersToParams({ from: "2026-10-01", to: "2026-11-30", category: "Lazer" }).toString())
      .toBe("category=Lazer&from=2026-10-01&to=2026-11-30");
  });
});
