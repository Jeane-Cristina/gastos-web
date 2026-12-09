import { describe, it, expect } from "vitest";
import { applySuggestion, buildFeedback, suggestionLabel, type CategorySuggestion } from "./categorySuggestions";

const sugestoes: CategorySuggestion[] = [
  { description: "Havan Goiania", suggestedCategory: "Necessidade Do Mês", confidence: 1, source: "historico", autoApply: true },
  { description: "Petromix", suggestedCategory: "Gasolina", confidence: 0.95, source: "ia", autoApply: true },
  { description: "Big Lar", suggestedCategory: "Presentes", confidence: 0.6, source: "ia", autoApply: false },
  { description: "Duo Gelatto Shopping", suggestedCategory: "Alimentação (Lazer)", source: "historico_parecido", autoApply: false },
  { description: "Dgg", suggestedCategory: null, source: null, autoApply: false },
];

describe("applySuggestion", () => {
  it("preenche sozinho quando a sugestão é automática", () => {
    expect(applySuggestion("Havan Goiania", sugestoes).category).toBe("Necessidade Do Mês");
    expect(applySuggestion("Petromix", sugestoes).category).toBe("Gasolina");
  });

  it("com confiança baixa, deixa em branco mas guarda a sugestão", () => {
    const r = applySuggestion("Big Lar", sugestoes);
    expect(r.category).toBe("");
    expect(r.suggestion).toEqual({ description: "Big Lar", category: "Presentes", confidence: 0.6, source: "ia" });
  });

  it("sem sugestão, fica em branco e sem sugestão guardada", () => {
    expect(applySuggestion("Dgg", sugestoes)).toEqual({ category: "" });
    expect(applySuggestion("Loja que nem veio", sugestoes)).toEqual({ category: "" });
  });

  it("aceita a resposta antiga do back (só descrição e categoria)", () => {
    const r = applySuggestion("X", [{ description: "X", suggestedCategory: "Lazer" }]);
    expect(r).toEqual({ category: "" });
  });
});

describe("suggestionLabel", () => {
  it("explica de onde veio a sugestão", () => {
    expect(suggestionLabel({ description: "a", category: "b", confidence: 0.6, source: "ia" })).toBe("pela IA, 60% de certeza");
    expect(suggestionLabel({ description: "a", category: "b", confidence: 1, source: "historico" })).toBe("pelo seu histórico");
    expect(suggestionLabel({ description: "a", category: "b", confidence: null, source: "historico_parecido" })).toBe("por um gasto parecido");
  });
});

describe("buildFeedback", () => {
  it("manda só as linhas com sugestão, com o que o usuário escolheu", () => {
    const rows = [
      { category: "Gasolina", ...applySuggestion("Petromix", sugestoes) },
      { category: "Lazer", suggestion: applySuggestion("Big Lar", sugestoes).suggestion },
      { category: "", suggestion: applySuggestion("Duo Gelatto Shopping", sugestoes).suggestion },
      { category: "Lazer" },
    ];
    expect(buildFeedback(rows)).toEqual([
      { description: "Petromix", suggestedCategory: "Gasolina", chosenCategory: "Gasolina", confidence: 0.95, source: "ia" },
      { description: "Big Lar", suggestedCategory: "Presentes", chosenCategory: "Lazer", confidence: 0.6, source: "ia" },
      { description: "Duo Gelatto Shopping", suggestedCategory: "Alimentação (Lazer)", chosenCategory: "Não categorizado", confidence: null, source: "historico_parecido" },
    ]);
  });
});
