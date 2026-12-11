import type { CategorySuggestion, FeedbackItem } from "../utils/categorySuggestions";
import type { UncategorizedGroup } from "../utils/uncategorized";

const API = import.meta.env.VITE_API_URL;

function headers(): HeadersInit {
  const token = localStorage.getItem("token");
  return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

export async function suggestCategories(descriptions: string[]): Promise<CategorySuggestion[]> {
  const res = await fetch(`${API}/expenses/suggest-categories`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ descriptions }),
  });
  if (!res.ok) return [];
  return res.json();
}

export async function suggestCategory(description: string): Promise<CategorySuggestion | null> {
  const [first] = await suggestCategories([description]);
  return first ?? null;
}

export function sendSuggestionFeedback(items: FeedbackItem[]): void {
  if (items.length === 0) return;
  fetch(`${API}/ia/categorizacao/feedback`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ items }),
  }).catch(() => {});
}

export async function getUncategorizedSuggestions(): Promise<UncategorizedGroup[]> {
  const res = await fetch(`${API}/expenses/uncategorized/suggest`, { method: "POST", headers: headers() });
  if (!res.ok) throw new Error("Não foi possível buscar os gastos sem categoria.");
  return res.json();
}

export async function applyCategories(items: { expenseIds: number[]; category: string }[]): Promise<number> {
  const res = await fetch(`${API}/expenses/uncategorized/apply`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ items }),
  });
  if (!res.ok) throw new Error("Não foi possível aplicar as categorias.");
  const data = await res.json();
  return data.updated;
}
