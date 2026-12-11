import { describe, it, expect } from "vitest";
import { markDuplicates, summarizeImport } from "./importReconciliation";

describe("markDuplicates", () => {
  it("dia seguinte com o mesmo valor NÃO é duplicata (o bug do fuso)", () => {
    const existentes = [{ description: "Autobrasil", amount: 12, date: "2026-11-12T00:00:00" }];
    const arquivo = [{ description: "Autobrasil", amount: 12, date: "2026-11-13" }];
    expect(markDuplicates(arquivo, existentes)).toEqual([false]);
  });

  it("mesmo dia, mesma loja e mesmo valor é duplicata", () => {
    const existentes = [{ description: "Autobrasil", amount: 12, date: "2026-11-12T00:00:00" }];
    const arquivo = [{ description: "autobrasil", amount: 12.0, date: "2026-11-12" }];
    expect(markDuplicates(arquivo, existentes)).toEqual([true]);
  });

  it("cada gasto existente cobre só uma linha do arquivo", () => {
    const existentes = [{ description: "Supermercados Brasil", amount: 38.95, date: "2026-11-12" }];
    const arquivo = [
      { description: "Supermercados Brasil", amount: 38.95, date: "2026-11-12" },
      { description: "Supermercados Brasil", amount: 38.95, date: "2026-11-12" },
    ];
    expect(markDuplicates(arquivo, existentes)).toEqual([true, false]);
  });

  it("valor diferente em centavos não é duplicata", () => {
    const existentes = [{ description: "Subway", amount: 29.9, date: "2026-11-12" }];
    expect(markDuplicates([{ description: "Subway", amount: 29.99, date: "2026-11-12" }], existentes)).toEqual([false]);
  });

  it("limpa a descrição do gasto existente do mesmo jeito que a do arquivo", () => {
    const existentes = [{ description: "Mp *Enio", amount: 10, date: "2026-11-12" }];
    const limpar = (d: string) => d.replace(/^mp\s*\*/i, "");
    expect(markDuplicates([{ description: "Enio", amount: 10, date: "2026-11-12" }], existentes, limpar)).toEqual([true]);
  });
});

describe("summarizeImport", () => {
  it("separa gastos, créditos, duplicatas e o que será importado", () => {
    const linhas = [
      { amount: 100, include: true },
      { amount: 50.5, include: false, possibleDuplicate: true },
      { amount: 10.1, include: true },
    ];
    const ignoradas = [
      { description: "Estorno", amount: -30, reason: "credito" as const },
      { description: "???", amount: 0, reason: "invalido" as const },
    ];
    expect(summarizeImport(linhas, ignoradas)).toEqual({
      expenses: { count: 3, total: 160.6 },
      credits: { count: 1, total: -30 },
      invalid: 1,
      duplicates: { count: 1, total: 50.5 },
      selected: { count: 2, total: 110.1 },
      net: 130.6,
    });
  });
});
