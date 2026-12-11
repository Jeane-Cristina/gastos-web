import { useState, useEffect, useRef } from "react";
import { Sparkles } from "lucide-react";
import type { Expense } from "../services/expenseApi";
import "./ExpenseForm.css";
import { CategoryInput } from "./CategoryInput";
import {
    applySuggestion,
    buildFeedback,
    suggestionLabel,
    type CategorySuggestion,
    type RowSuggestion,
} from "../utils/categorySuggestions";

interface Props {
    onAdd: (expense: Expense) => void;
    editingExpense?: Expense | null;
    onCancelEdit?: () => void;
    categories?: string[];
    suggestCategory?: (description: string) => Promise<CategorySuggestion | null>;
    onSuggestionFeedback?: (items: ReturnType<typeof buildFeedback>) => void;
}

export function ExpenseForm({ onAdd, editingExpense, onCancelEdit, categories = [], suggestCategory, onSuggestionFeedback }: Props) {
    const [description, setDescription] = useState("");
    const [amount, setAmount] = useState("");
    const [category, setCategory] = useState("");
    const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
    const [paidBy, setPaidBy] = useState("");
    const [paid, setPaid] = useState("");
    const [suggestion, setSuggestion] = useState<RowSuggestion | undefined>();
    const [isSuggesting, setIsSuggesting] = useState(false);
    const lastSuggested = useRef("");
    const categoryRef = useRef(category);
    categoryRef.current = category;

    useEffect(() => {
        if (editingExpense) {
            setDescription(editingExpense.description);
            setAmount(String(editingExpense.amount));
            setCategory(editingExpense.category);
            setDate(editingExpense.date.split("T")[0]);
            setPaidBy(editingExpense.paidBy ?? "");
            setPaid(editingExpense.paid === undefined ? "" : String(editingExpense.paid));
        }
    }, [editingExpense]);

    async function handleDescriptionBlur() {
        const text = description.trim();
        if (!suggestCategory || editingExpense || category.trim() || text.length < 3) return;
        if (text.toLowerCase() === lastSuggested.current) return;
        lastSuggested.current = text.toLowerCase();

        setIsSuggesting(true);
        try {
            const result = await suggestCategory(text);
            const applied = applySuggestion(text, result ? [{ ...result, description: text }] : []);
            setSuggestion(applied.suggestion);
            if (applied.category && !categoryRef.current.trim()) setCategory(applied.category);
        } catch {
            setSuggestion(undefined);
        } finally {
            setIsSuggesting(false);
        }
    }

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        onAdd({
        description,
        amount: parseFloat(amount),
        category,
        date: new Date(date).toISOString(),
        paidBy: paidBy.trim() || undefined,
        paid: paid === "" ? undefined : paid === "true",
        });
        setDescription("");
        setAmount("");
        setCategory("");
        setPaidBy("");
        setPaid("");

        if (suggestion && onSuggestionFeedback) {
            onSuggestionFeedback(buildFeedback([{ category, suggestion }]));
        }
        setSuggestion(undefined);
        lastSuggested.current = "";
    }

    return (
        <form className="expense-form" onSubmit={handleSubmit}>
            <div className="expense-form__row">
                <input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    onBlur={handleDescriptionBlur}
                    placeholder="Descrição"
                    required
                />
                <input value={date} onChange={(e) => setDate(e.target.value)} type="date" required />
            </div>
            <div className="expense-form__row">
                <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Valor" type="number" step="0.01" required />
                <div className="expense-form__category">
                    <CategoryInput value={category} onChange={setCategory} categories={categories} required />
                    {isSuggesting && <span className="expense-form__hint">Sugerindo categoria…</span>}
                    {suggestion && category !== suggestion.category && (
                        <button
                            type="button"
                            className="expense-form__suggestion"
                            onClick={() => setCategory(suggestion.category)}
                        >
                            Usar “{suggestion.category}” <small>{suggestionLabel(suggestion)}</small>
                        </button>
                    )}
                    {suggestion?.source === "ia" && category === suggestion.category && (
                        <span className="expense-form__hint">
                            <Sparkles size={12} /> sugerida {suggestionLabel(suggestion)}
                        </span>
                    )}
                </div>
            </div>
            <div className="expense-form__row">
                <input value={paidBy} onChange={(e) => setPaidBy(e.target.value)} placeholder="Pago por (opcional)" />
                <select value={paid} onChange={(e) => setPaid(e.target.value)}>
                    <option value="">Status (opcional)</option>
                    <option value="true">Pago</option>
                    <option value="false">Não pago</option>
                </select>
            </div>
            <div className="expense-form__actions">
                <button className="expense-form__submit" type="submit">
                    {editingExpense ? "Salvar edição" : "Adicionar"}
                </button>
                {editingExpense && onCancelEdit && (
                    <button className="expense-form__cancel" type="button" onClick={onCancelEdit}>
                        Cancelar
                    </button>
                )}
            </div>
        </form>
    );
}