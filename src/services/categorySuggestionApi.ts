import type { CategorySuggestion, FeedbackItem } from "../utils/categorySuggestions";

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
