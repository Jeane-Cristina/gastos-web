export interface ExistingExpense {
  description: string;
  amount: number;
  date: string;
}

export interface ImportCandidate {
  description: string;
  amount: number;
  date: string;
}

export interface IgnoredLine {
  description: string;
  amount: number;
  reason: "credito" | "invalido";
}

function centavos(valor: number): number {
  return Math.round(valor * 100);
}

function chave(description: string, amount: number, date: string): string {
  return `${description.trim().toLowerCase()}|${centavos(amount)}|${date.slice(0, 10)}`;
}

export function markDuplicates<T extends ImportCandidate>(
  rows: T[],
  existing: ExistingExpense[],
  normalize: (description: string) => string = (d) => d
): boolean[] {
  const disponiveis = new Map<string, number>();
  for (const e of existing) {
    const k = chave(normalize(e.description), e.amount, e.date);
    disponiveis.set(k, (disponiveis.get(k) ?? 0) + 1);
  }

  return rows.map((r) => {
    const k = chave(r.description, r.amount, r.date);
    const restantes = disponiveis.get(k) ?? 0;
    if (restantes === 0) return false;
    disponiveis.set(k, restantes - 1);
    return true;
  });
}

export interface ImportSummary {
  expenses: { count: number; total: number };
  credits: { count: number; total: number };
  invalid: number;
  duplicates: { count: number; total: number };
  selected: { count: number; total: number };
  net: number;
}

export function summarizeImport(
  rows: { amount: number; include?: boolean; possibleDuplicate?: boolean }[],
  ignored: IgnoredLine[]
): ImportSummary {
  const soma = (xs: { amount: number }[]) => centavos(xs.reduce((s, x) => s + x.amount, 0)) / 100;
  const credits = ignored.filter((i) => i.reason === "credito");
  const duplicates = rows.filter((r) => r.possibleDuplicate);
  const selected = rows.filter((r) => r.include ?? true);

  return {
    expenses: { count: rows.length, total: soma(rows) },
    credits: { count: credits.length, total: soma(credits) },
    invalid: ignored.filter((i) => i.reason === "invalido").length,
    duplicates: { count: duplicates.length, total: soma(duplicates) },
    selected: { count: selected.length, total: soma(selected) },
    net: centavos(soma(rows) + soma(credits)) / 100,
  };
}
