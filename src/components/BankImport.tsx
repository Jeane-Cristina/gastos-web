import { useState } from "react";
import Papa from "papaparse";
import { Upload, FileText, X, Download, Sparkles } from "lucide-react";
import "./BankImport.css";
import { CategoryInput } from "./CategoryInput";
import { useAllCategories } from "../hooks/useAllCategories";
import { formatBRL } from "../utils/formatBRL";
import { parseMoney } from "../utils/parseMoney";
import { cleanImportDescription, parseImportDate, buildSampleCsv } from "../utils/importHelpers";
import {
  applySuggestion,
  buildFeedback,
  suggestionLabel,
  type CategorySuggestion,
  type RowSuggestion,
} from "../utils/categorySuggestions";
import {
  markDuplicates,
  summarizeImport,
  type ExistingExpense,
  type IgnoredLine,
} from "../utils/importReconciliation";

interface ParsedRow {
  description: string;
  amount: number;
  date: string;
  category: string;
  paidBy: string;
  paid?: boolean;
  possibleDuplicate?: boolean;
  include?: boolean;
  /** sugestão de categoria (histórico ou IA), guardada para mostrar e para o feedback */
  suggestion?: RowSuggestion;
}

interface Props {
  onImportSuccess: () => void;
}

// Cada campo aceita nomes de coluna de diferentes formatos de planilha.
// Colunas do arquivo que não estiverem em nenhuma dessas listas são ignoradas.
const DESCRIPTION_ALIASES = ["title", "despesa", "descricao", "description"];
const AMOUNT_ALIASES = ["amount", "valor"];
const DATE_ALIASES = ["date", "data"];
const CATEGORY_ALIASES = ["category", "categoria"];
const PAID_BY_ALIASES = ["paidby", "paid by", "pago por", "quem pago", "responsavel"];
const PAID_STATUS_ALIASES = ["pago", "paid", "status"];
const TRUE_STATUS_VALUES = ["sim", "yes", "true", "1", "pago", "paid"];
const FALSE_STATUS_VALUES = ["nao", "no", "false", "0", "nao pago", "unpaid", "pendente"];

function normalizeHeader(header: string): string {
  return header
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function headerMatchesAlias(normalizedHeader: string, alias: string): boolean {
  // Aceita variação simples de plural (despesa/despesas, valor/valores, etc).
  return (
    normalizedHeader === alias ||
    normalizedHeader === `${alias}s` ||
    alias === `${normalizedHeader}s`
  );
}

function findField(fields: string[], aliases: string[]): string | undefined {
  const normalized = fields.map((f) => ({ original: f, normalized: normalizeHeader(f) }));
  for (const alias of aliases) {
    const match = normalized.find((f) => headerMatchesAlias(f.normalized, alias));
    if (match) return match.original;
  }
  return undefined;
}

function parsePaidStatus(raw: string | undefined): boolean | undefined {
  if (!raw) return undefined;
  const normalized = normalizeHeader(raw);
  if (TRUE_STATUS_VALUES.includes(normalized)) return true;
  if (FALSE_STATUS_VALUES.includes(normalized)) return false;
  return undefined;
}

export function BankImport({ onImportSuccess }: Props) {
  const knownCategories = useAllCategories();
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [ignoredLines, setIgnoredLines] = useState<IgnoredLine[]>([]);

  function downloadSample() {
    const blob = new Blob([buildSampleCsv()], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "extrato-exemplo.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function processFile(file: File) {
    setFileName(file.name);

    Papa.parse(file, {
      header: true,
      complete: async (results) => {
        const fields = results.meta.fields ?? [];
        const descriptionField = findField(fields, DESCRIPTION_ALIASES);
        const amountField = findField(fields, AMOUNT_ALIASES);
        const dateField = findField(fields, DATE_ALIASES);
        const categoryField = findField(fields, CATEGORY_ALIASES);
        const paidByField = findField(fields, PAID_BY_ALIASES);
        const paidStatusField = findField(fields, PAID_STATUS_ALIASES);

        if (!descriptionField || !amountField) {
          alert("Não foi possível identificar as colunas de descrição e valor no arquivo.");
          setFileName(null);
          return;
        }

        const allRows = (results.data as any[]).filter(
          (r) => r[descriptionField] && r[amountField]
        );

        const allParsed: ParsedRow[] = allRows.map((r) => ({
          description: cleanImportDescription(String(r[descriptionField])),
          amount: parseMoney(String(r[amountField])),
          date: parseImportDate(dateField ? String(r[dateField] ?? "") : undefined),
          category: categoryField ? String(r[categoryField] ?? "").trim() : "",
          paidBy: paidByField ? String(r[paidByField] ?? "").trim() : "",
          paid: paidStatusField ? parsePaidStatus(String(r[paidStatusField] ?? "")) : undefined,
        }));

        const parsed = allParsed.filter((r) => r.amount > 0 && !isNaN(r.amount));
        setIgnoredLines(
          allParsed
            .filter((r) => !(r.amount > 0))
            .map((r) => ({
              description: r.description,
              amount: isNaN(r.amount) ? 0 : r.amount,
              reason: r.amount < 0 ? "credito" : "invalido",
            }))
        );

        const token = localStorage.getItem("token");

        // Só pede sugestão de categoria para linhas que não vieram com categoria no arquivo.
        const descriptionsNeedingSuggestion = parsed.filter((p) => !p.category).map((p) => p.description);
        let suggestions: CategorySuggestion[] = [];
        if (descriptionsNeedingSuggestion.length > 0) {
          // Com a IA, a sugestão pode levar alguns segundos: avisa na tela.
          setIsSuggesting(true);
          try {
            const suggestRes = await fetch(`${import.meta.env.VITE_API_URL}/expenses/suggest-categories`, {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
              body: JSON.stringify({ descriptions: descriptionsNeedingSuggestion }),
            });
            // Se a sugestão falhar, a importação segue sem ela (categorias em branco).
            if (suggestRes.ok) suggestions = await suggestRes.json();
          } catch (err) {
            console.warn("Não foi possível sugerir categorias.", err);
          } finally {
            setIsSuggesting(false);
          }
        }

        const dates = parsed.map((p) => p.date).sort();
        let existing: ExistingExpense[] = [];
        if (dates.length > 0) {
          const dupRes = await fetch(
            `${import.meta.env.VITE_API_URL}/expenses/check-duplicates?from=${dates[0]}&to=${dates[dates.length - 1]}`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          if (dupRes.ok) existing = await dupRes.json();
        }
        const duplicateFlags = markDuplicates(parsed, existing, cleanImportDescription);

        const withSuggestions = parsed.map((p, index) => {
          const isDuplicate = duplicateFlags[index];
          // Categoria que veio no arquivo vale mais que qualquer sugestão.
          const { category, suggestion } = p.category
            ? { category: p.category, suggestion: undefined }
            : applySuggestion(p.description, suggestions);
          return {
            ...p,
            category,
            suggestion,
            possibleDuplicate: isDuplicate,
            include: !isDuplicate,
          };
        });

        setRows(withSuggestions);
      },
    });
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    processFile(file);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.name.endsWith(".csv")) {
      processFile(file);
    }
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(true);
  }

  function handleDragLeave() {
    setIsDragging(false);
  }

  function clearFile() {
    setFileName(null);
    setRows([]);
    setIgnoredLines([]);
  }

  function updateDescription(index: number, description: string) {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, description } : r)));
  }

  function updateCategory(index: number, category: string) {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, category } : r)));
  }

  function updateDate(index: number, date: string) {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, date } : r)));
  }

  function updatePaidBy(index: number, paidBy: string) {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, paidBy } : r)));
  }

  function updatePaid(index: number, paid: boolean | undefined) {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, paid } : r)));
  }

  function toggleInclude(index: number, include: boolean) {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, include } : r)));
  }

  async function confirmImport() {
    const toImport = rows.filter((r) => r.include ?? true);
    const token = localStorage.getItem("token");

    const res = await fetch(`${import.meta.env.VITE_API_URL}/expenses/bulk-import`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        expenses: toImport.map((r) => ({
          description: r.description,
          amount: r.amount,
          category: r.category || "Não categorizado",
          date: new Date(r.date).toISOString(),
          paidBy: r.paidBy || undefined,
          paid: r.paid,
        })),
      }),
    });

    if (!res.ok) {
      alert("Erro ao importar. Veja o console para detalhes.");
      return;
    }

    // Sugerido x escolhido: mede se as sugestões estão ajudando.
    // Melhor esforço: não espera a resposta nem avisa se falhar.
    const feedback = buildFeedback(toImport);
    if (feedback.length > 0) {
      fetch(`${import.meta.env.VITE_API_URL}/ia/categorizacao/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ items: feedback }),
      }).catch(() => {});
    }

    setRows([]);
    setIgnoredLines([]);
    setFileName(null);
    onImportSuccess();
    alert("Importação concluída!");
  }

  return (
    <div className="bank-import">
      <h2>Importar extrato bancário</h2>

      <details className="bank-import__help" open>
        <summary>Quais arquivos funcionam?</summary>
        <ul>
          <li>
            <strong>Formato:</strong> arquivo <code>.csv</code> (exportado do site ou app do banco), separado por vírgula ou ponto e vírgula.
            Não há conexão direta com bancos.
          </li>
          <li>
            <strong>Colunas obrigatórias:</strong> descrição (<code>Descrição</code>, <code>Título</code>, <code>Despesa</code> ou <code>title</code>) e valor (<code>Valor</code> ou <code>amount</code>).
          </li>
          <li>
            <strong>Opcionais:</strong> <code>Data</code>, <code>Categoria</code>, <code>Pago por</code> e <code>Status</code>.
            Sem data, usamos hoje; sem categoria, sugerimos uma pelo seu histórico ou, se você ativou a IA no chat,
            pela IA (marcada com <Sparkles size={12} /> IA). Sugestões com pouca certeza aparecem como botão para você confirmar.
          </li>
          <li>
            <strong>Valores e datas:</strong> <code>152,40</code> ou <code>152.40</code>; datas <code>dd/mm/aaaa</code> ou <code>aaaa-mm-dd</code>.
            Valores positivos são gastos; negativos (estornos e créditos) são ignorados.
          </li>
          <li>
            Exportações que já usam as colunas <code>date, category, title, amount</code> (como a fatura de cartão do Nubank) costumam funcionar direto.
            Se o seu banco usa outros nomes, renomeie o cabeçalho no arquivo.
          </li>
          <li>
            Prefixos de maquininha como <code>Mp *</code>, <code>Pag*</code> e <code>Ipag*</code> são removidos da descrição, que você pode editar antes de confirmar.
          </li>
        </ul>
        <button type="button" className="bank-import__sample" onClick={downloadSample}>
          <Download size={16} /> Baixar CSV de exemplo
        </button>
      </details>

      <div
        className={`bank-import__upload ${isDragging ? "bank-import__upload--dragging" : ""} ${fileName ? "bank-import__upload--filled" : ""}`}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        {!fileName ? (
          <label className="bank-import__dropzone">
            <Upload size={28} className="bank-import__upload-icon" />
            <span className="bank-import__upload-title">Arraste seu extrato aqui</span>
            <span className="bank-import__upload-subtitle">ou clique para escolher um arquivo CSV</span>
            <input type="file" accept=".csv" onChange={handleFile} className="bank-import__file-input" />
          </label>
        ) : (
          <div className="bank-import__file-selected">
            <FileText size={20} className="bank-import__file-icon" />
            <span className="bank-import__file-name">{fileName}</span>
            <button type="button" className="bank-import__file-remove" onClick={clearFile} aria-label="Remover arquivo">
              <X size={16} />
            </button>
          </div>
        )}
      </div>

      {isSuggesting && (
        <p className="bank-import__suggesting">
          <Sparkles size={16} /> Sugerindo categorias para os gastos novos…
        </p>
      )}

      {rows.length > 0 && (
        <div className="bank-import__table-wrapper">
          <table className="bank-import__table">
            <thead>
              <tr>
                <th></th>
                <th>Descrição</th>
                <th>Valor</th>
                <th>Data</th>
                <th>Categoria</th>
                <th>Pago por</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i} className={row.possibleDuplicate ? "bank-import__row--duplicate" : ""}>
                  <td>
                    <input
                      type="checkbox"
                      checked={row.include ?? true}
                      onChange={(e) => toggleInclude(i, e.target.checked)}
                    />
                  </td>
                  <td>
                    <input
                      className="bank-import__category-input"
                      value={row.description}
                      onChange={(e) => updateDescription(i, e.target.value)}
                      aria-label="Descrição"
                    />
                    {row.possibleDuplicate && (
                      <span
                        className="bank-import__duplicate-tag"
                        title="Já existe no app um gasto com a mesma descrição, valor e data. Ele veio desmarcado; marque a caixa se for uma compra nova."
                      >
                        possível duplicata
                      </span>
                    )}
                  </td>
                  <td className="bank-import__amount">{formatBRL(row.amount)}</td>
                  <td>
                    <input
                      type="date"
                      className="bank-import__date-input"
                      value={row.date}
                      onChange={(e) => updateDate(i, e.target.value)}
                    />
                  </td>
                  <td>
                    <CategoryInput
                      className="bank-import__category-input"
                      value={row.category}
                      onChange={(category) => updateCategory(i, category)}
                      categories={knownCategories}
                    />
                    {row.suggestion && row.category !== row.suggestion.category && (
                      <button
                        type="button"
                        className="bank-import__suggestion"
                        onClick={() => updateCategory(i, row.suggestion!.category)}
                        title={`Sugerida ${suggestionLabel(row.suggestion)}. Clique para usar.`}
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
                  <td>
                    <input
                      className="bank-import__category-input"
                      value={row.paidBy}
                      onChange={(e) => updatePaidBy(i, e.target.value)}
                      placeholder="Pago por"
                    />
                  </td>
                  <td>
                    <select
                      className="bank-import__date-input"
                      value={row.paid === undefined ? "" : String(row.paid)}
                      onChange={(e) => updatePaid(i, e.target.value === "" ? undefined : e.target.value === "true")}
                    >
                      <option value="">-</option>
                      <option value="true">Pago</option>
                      <option value="false">Não pago</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ImportCheck rows={rows} ignored={ignoredLines} />
          <div className="bank-import__footer">
            <span>{rows.filter((r) => r.include ?? true).length} de {rows.length} despesas selecionadas</span>
            <button className="bank-import__confirm" onClick={confirmImport}>
              Confirmar importação
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ImportCheck({ rows, ignored }: { rows: ParsedRow[]; ignored: IgnoredLine[] }) {
  const s = summarizeImport(rows, ignored);
  const credits = ignored.filter((i) => i.reason === "credito");

  return (
    <div className="bank-import__check">
      <strong>Conferência com o extrato</strong>
      <dl>
        <dt>Gastos no arquivo</dt>
        <dd>{s.expenses.count} · {formatBRL(s.expenses.total)}</dd>
        {s.credits.count > 0 && (
          <>
            <dt>Créditos e estornos (não viram gasto)</dt>
            <dd>{s.credits.count} · {formatBRL(s.credits.total)}</dd>
            <dt>Gastos menos créditos</dt>
            <dd>{formatBRL(s.net)}</dd>
          </>
        )}
        {s.duplicates.count > 0 && (
          <>
            <dt>Possíveis duplicatas (vêm desmarcadas)</dt>
            <dd>{s.duplicates.count} · {formatBRL(s.duplicates.total)}</dd>
          </>
        )}
        {s.invalid > 0 && (
          <>
            <dt>Linhas sem valor válido</dt>
            <dd>{s.invalid}</dd>
          </>
        )}
        <dt>Vai ser importado</dt>
        <dd className="bank-import__check-total">{s.selected.count} · {formatBRL(s.selected.total)}</dd>
      </dl>
      {credits.length > 0 && (
        <details>
          <summary>Ver créditos e estornos ignorados</summary>
          <ul>
            {credits.map((c, i) => (
              <li key={i}>{c.description}: {formatBRL(c.amount)}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
