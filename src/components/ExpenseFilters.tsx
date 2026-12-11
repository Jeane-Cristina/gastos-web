import type { ExpenseFilters } from "../services/expenseApi";
import { withPeriod, withMonthOrWeek, hasActiveFilters } from "../utils/expenseFilters";
import "./ExpenseFilters.css";

interface Props {
    filters: ExpenseFilters;
    onChange: (filters: ExpenseFilters) => void;
    availableCategories: string[];
    availablePayers: string[];
}

const MONTHS = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
];

export function ExpenseFiltersBar({ filters, onChange, availableCategories, availablePayers }: Props) {
    const periodInvalid = Boolean(filters.from && filters.to && filters.from > filters.to);

    return (
        <div className="filters">
            <label className="filters__date">
                De
                <input
                    type="date"
                    value={filters.from ?? ""}
                    max={filters.to || undefined}
                    onChange={(e) => onChange(withPeriod(filters, e.target.value || undefined, filters.to))}
                    aria-label="Data inicial do período"
                />
            </label>
            <label className="filters__date">
                Até
                <input
                    type="date"
                    value={filters.to ?? ""}
                    min={filters.from || undefined}
                    onChange={(e) => onChange(withPeriod(filters, filters.from, e.target.value || undefined))}
                    aria-label="Data final do período"
                />
            </label>
            {periodInvalid && <span className="filters__error">A data inicial é depois da final.</span>}

            <select
                value={filters.month ?? ""}
                onChange={(e) => onChange(withMonthOrWeek(filters, { month: e.target.value ? Number(e.target.value) : undefined }))}
            >
                <option value="">Todos os meses</option>
                {MONTHS.map((name, index) => (
                    <option key={name} value={index + 1}>{name}</option>
                ))}
            </select>

            <select
                value={filters.category ?? ""}
                onChange={(e) => onChange({ ...filters, category: e.target.value || undefined })}
            >
                <option value="">Todas as categorias</option>
                {availableCategories.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                ))}
            </select>

            <select
                value={filters.week ?? ""}
                onChange={(e) => onChange(withMonthOrWeek(filters, { week: e.target.value ? Number(e.target.value) : undefined }))}
                >
                <option value="">Todas as semanas</option>
                <option value="1">Semana 1 (dias 1-7)</option>
                <option value="2">Semana 2 (dias 8-14)</option>
                <option value="3">Semana 3 (dias 15-21)</option>
                <option value="4">Semana 4 (dias 22+)</option>
            </select>

            <select
                value={filters.paidBy ?? ""}
                onChange={(e) => onChange({ ...filters, paidBy: e.target.value || undefined })}
            >
                <option value="">Todas as pessoas</option>
                {availablePayers.map((payer) => (
                    <option key={payer} value={payer}>{payer}</option>
                ))}
            </select>

            <select
                value={filters.paid === undefined ? "" : String(filters.paid)}
                onChange={(e) => onChange({ ...filters, paid: e.target.value === "" ? undefined : e.target.value === "true" })}
            >
                <option value="">Pago ou não pago</option>
                <option value="true">Pago</option>
                <option value="false">Não pago</option>
            </select>

            {hasActiveFilters(filters) && (
                <button type="button" onClick={() => onChange({})}>Limpar filtros</button>
            )}
        </div>
    );
}