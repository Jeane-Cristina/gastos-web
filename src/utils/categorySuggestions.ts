/**
 * Sugestões de categoria na importação do extrato.
 *
 * O back devolve, para cada descrição, de onde veio a sugestão:
 * - "historico": a mesma loja já foi categorizada antes (pode preencher sozinho);
 * - "ia": a IA sugeriu, com uma confiança de 0 a 1 (preenche sozinho só se autoApply);
 * - "historico_parecido": plano B quando a IA não está disponível (só sugere).
 */

export type SuggestionSource = "historico" | "ia" | "historico_parecido";

export interface CategorySuggestion {
  description: string;
  suggestedCategory: string | null;
  confidence?: number | null;
  source?: SuggestionSource | null;
  autoApply?: boolean;
}

/** A sugestão guardada na linha da importação (para mostrar e para o feedback). */
export interface RowSuggestion {
  /** descrição como estava quando a sugestão foi feita (o usuário pode editar depois) */
  description: string;
  category: string;
  confidence: number | null;
  source: SuggestionSource;
}

export interface FeedbackItem {
  description: string;
  suggestedCategory: string;
  chosenCategory: string;
  confidence: number | null;
  source: SuggestionSource;
}

/**
 * Decide a categoria inicial da linha e guarda a sugestão.
 * Se a sugestão não for de preenchimento automático, a categoria fica em branco
 * e a sugestão aparece como um botão para o usuário aceitar.
 */
export function applySuggestion(
  description: string,
  suggestions: CategorySuggestion[]
): { category: string; suggestion?: RowSuggestion } {
  const s = suggestions.find((x) => x.description === description);
  if (!s?.suggestedCategory || !s.source) return { category: "" };

  const suggestion: RowSuggestion = {
    description,
    category: s.suggestedCategory,
    confidence: s.confidence ?? null,
    source: s.source,
  };
  return { category: s.autoApply ? s.suggestedCategory : "", suggestion };
}

/** Texto curto que explica a sugestão para o usuário. */
export function suggestionLabel(s: RowSuggestion): string {
  if (s.source === "historico") return "pelo seu histórico";
  if (s.source === "historico_parecido") return "por um gasto parecido";
  return s.confidence != null ? `pela IA, ${Math.round(s.confidence * 100)}% de certeza` : "pela IA";
}

/**
 * Monta o feedback (sugerido x escolhido) das linhas importadas que tinham sugestão.
 * Linhas sem categoria vão como "Não categorizado", igual ao que é gravado.
 */
export function buildFeedback(
  rows: { category: string; suggestion?: RowSuggestion }[],
  fallbackCategory = "Não categorizado"
): FeedbackItem[] {
  return rows
    .filter((r): r is { category: string; suggestion: RowSuggestion } => !!r.suggestion)
    .map((r) => ({
      description: r.suggestion.description,
      suggestedCategory: r.suggestion.category,
      chosenCategory: r.category.trim() || fallbackCategory,
      confidence: r.suggestion.confidence,
      source: r.suggestion.source,
    }));
}
