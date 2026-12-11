import { useState } from "react";
import { Sparkles } from "lucide-react";
import "./BankImport.css";
import { CategoryInput } from "./CategoryInput";
import { useAllCategories } from "../hooks/useAllCategories";
import { formatBRL } from "../utils/formatBRL";
import { buildFeedback, suggestionLabel } from "../utils/categorySuggestions";
import { buildApplyItems, rowsToApply, toReviewRows, type ReviewRow } from "../utils/uncategorized";
import {
  applyCategories,
  getUncategorizedSuggestions,
  sendSuggestionFeedback,
} from "../services/categorySuggestionApi";

interface Props {
  onApplied: () => void;
}

type Status = "idle" | "loading" | "ready" | "applying";

export function UncategorizedReview({ onApplied }: Props) {
  const knownCategories = useAllCategories();
  const [status, setStatus] = useState<Status>("idle");
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  async function load() {
    setStatus("loading");
    setMessage(null);
    try {
      const groups = await getUncategorizedSuggestions();
      setRows(toReviewRows(groups));
      if (groups.length === 0) setMessage("Nenhum gasto sem categoria. Tudo em ordem!");
      setStatus("ready");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Erro ao buscar os gastos.");
      setStatus("idle");
    }
  }

  function update(index: number, changes: Partial<ReviewRow>) {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...changes } : r)));
  }

  async function apply() {
    const items = buildApplyItems(rows);
    if (items.length === 0) return;
    setStatus("applying");
    try {
      const updated = await applyCategories(items);
      sendSuggestionFeedback(buildFeedback(rowsToApply(rows)));
      setRows([]);
      setMessage(`${updated} gasto(s) atualizado(s).`);
      onApplied();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Erro ao aplicar.");
    } finally {
      setStatus("ready");
    }
  }

  const selected = rowsToApply(rows);

  return (
    <div className="bank-import">
      <h2>Gastos sem categoria</h2>
      <p className="bank-import__upload-subtitle">
        Sugere categoria para os gastos marcados como "Não Sei" ou "Não Categorizado", pelo seu histórico ou pela IA.
        Nada muda até você clicar em aplicar.
      </p>

      {rows.length === 0 && (
        <button type="button" className="bank-import__sample" onClick={load} disabled={status === "loading"}>
          <Sparkles size={16} /> {status === "loading" ? "Buscando e sugerindo…" : "Buscar gastos sem categoria"}
        </button>
      )}

      {message && <p className="bank-import__suggesting">{message}</p>}

      {rows.length > 0 && (
        <div className="bank-import__table-wrapper">
          <table className="bank-import__table">
            <thead>
              <tr>
                <th></th>
                <th>Descrição</th>
                <th>Vezes</th>
                <th>Total</th>
                <th>Categoria</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={row.description}>
                  <td>
                    <input
                      type="checkbox"
                      checked={row.include}
                      onChange={(e) => update(i, { include: e.target.checked })}
                      aria-label={`Aplicar em ${row.description}`}
                    />
                  </td>
                  <td>{row.description}</td>
                  <td>{row.count}</td>
                  <td className="bank-import__amount">{formatBRL(row.total)}</td>
                  <td>
                    <CategoryInput
                      className="bank-import__category-input"
                      value={row.category}
                      onChange={(category) => update(i, { category })}
                      categories={knownCategories}
                    />
                    {row.suggestion && row.category !== row.suggestion.category && (
                      <button
                        type="button"
                        className="bank-import__suggestion"
                        onClick={() => update(i, { category: row.suggestion!.category })}
                      >
                        Usar “{row.suggestion.category}”
                        <span className="bank-import__suggestion-source">{suggestionLabel(row.suggestion)}</span>
                      </button>
                    )}
                    {row.suggestion?.source === "ia" && row.category === row.suggestion.category && (
                      <span className="bank-import__ai-tag" title={`Sugerida ${suggestionLabel(row.suggestion)}`}>
                        <Sparkles size={12} /> IA
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="bank-import__footer">
            <span>
              {selected.length} de {rows.length} descrições com categoria ·{" "}
              {selected.reduce((s, r) => s + r.count, 0)} gasto(s)
            </span>
            <button
              className="bank-import__confirm"
              onClick={apply}
              disabled={status === "applying" || selected.length === 0}
            >
              {status === "applying" ? "Aplicando…" : "Aplicar categorias"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
