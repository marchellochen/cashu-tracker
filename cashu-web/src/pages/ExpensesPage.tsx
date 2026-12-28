import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { deleteExpense, getCategories, getExpenses } from "../api";
import ExpenseForm from "../components/ExpenseForm";
import ExpenseList from "../components/ExpenseList";
import UiIcon from "../components/UiIcon";
import WorkspaceDialog from "../components/WorkspaceDialog";
import { currentMonth, formatCurrency } from "../format";
import type { Category, Expense, ExpenseFilters } from "../types";
import { useDebouncedValue } from "../useDebouncedValue";

type Period = "month" | "range" | "all";

function parseAmount(text: string): number | undefined {
  if (text.trim() === "") return undefined;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}

export default function ExpensesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [period, setPeriod] = useState<Period>("month");
  const [month, setMonth] = useState(currentMonth());
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [search, setSearch] = useState("");
  const [minAmountText, setMinAmountText] = useState("");
  const [maxAmountText, setMaxAmountText] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search);
  const debouncedMin = useDebouncedValue(minAmountText);
  const debouncedMax = useDebouncedValue(maxAmountText);

  useEffect(() => {
    getCategories().then(setCategories).catch((err: Error) => setError(err.message));
  }, []);

  const filters = useMemo<ExpenseFilters>(() => ({
    month: period === "month" ? month : undefined,
    from: period === "range" && from ? from : undefined,
    to: period === "range" && to ? to : undefined,
    categoryId: categoryFilter ? Number(categoryFilter) : undefined,
    minAmount: parseAmount(debouncedMin),
    maxAmount: parseAmount(debouncedMax),
    search: debouncedSearch.trim() || undefined,
  }), [period, month, from, to, categoryFilter, debouncedMin, debouncedMax, debouncedSearch]);

  const problem = useMemo(() => {
    if (filters.from && filters.to && filters.from > filters.to) return "The start date cannot be after the end date.";
    if (filters.minAmount !== undefined && filters.maxAmount !== undefined && filters.minAmount > filters.maxAmount) {
      return "The minimum amount cannot be above the maximum.";
    }
    return null;
  }, [filters]);

  const latestRequest = useRef(0);
  const loadExpenses = useCallback(async () => {
    const requestId = ++latestRequest.current;
    if (problem) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await getExpenses(filters);
      if (requestId === latestRequest.current) {
        setExpenses(data);
        setError(null);
      }
    } catch (err) {
      if (requestId === latestRequest.current) setError(err instanceof Error ? err.message : "Could not load expenses.");
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [filters, problem]);

  useEffect(() => { void loadExpenses(); }, [loadExpenses]);

  async function handleDelete(id: number) {
    if (!window.confirm("Delete this expense? This cannot be undone.")) return;
    try {
      await deleteExpense(id);
      await loadExpenses();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the expense.");
    }
  }

  const total = useMemo(() => expenses.reduce((sum, expense) => sum + expense.amount, 0), [expenses]);
  const advancedCount = Number(categoryFilter !== "") + Number(minAmountText !== "") + Number(maxAmountText !== "");
  const hasActiveFilters = period !== "month" || month !== currentMonth() || categoryFilter !== "" ||
    search !== "" || minAmountText !== "" || maxAmountText !== "";

  function clearFilters() {
    setPeriod("month"); setMonth(currentMonth()); setFrom(""); setTo("");
    setCategoryFilter(""); setSearch(""); setMinAmountText(""); setMaxAmountText("");
  }

  const periodLabel = period === "all" ? "All time" : period === "range" ? "Selected dates" :
    new Date(`${month}-01T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });

  return (
    <div className="cashu-workspace expenses-workspace">
      <header className="workspace-page-header">
        <div>
          <h1>Expenses<span className="workspace-title-period"></span></h1>
        </div>
        <button className="workspace-button workspace-button-primary workspace-new-button" onClick={() => setComposerOpen(true)}>
          <UiIcon name="plus" /> Add expense
        </button>
      </header>

      <div className="expense-stats" aria-live="polite">
        <div className="expense-stat-feature">
          <div className="expense-feature-top"><span>YOUR SPENDING</span><UiIcon name="wallet" size={21} /></div>
          <strong>{formatCurrency(total)}</strong>
          <span className="expense-feature-bottom"><span className="expense-feature-dot" /> {periodLabel}</span>
        </div>
        <div className="expense-stat-compact">
          <span className="expense-stat-label"><UiIcon name="receipt" size={16} /> Transactions</span>
          <strong>{expenses.length}</strong>
          <span className="expense-stat-caption">In this selection</span>
        </div>
        <div className="expense-stat-compact">
          <span className="expense-stat-label"><UiIcon name="layers" size={16} /> Average expense</span>
          <strong>{formatCurrency(expenses.length ? total / expenses.length : 0)}</strong>
          <span className="expense-stat-caption">Per transaction</span>
        </div>
      </div>

      <section className="workspace-panel expense-ledger-panel" aria-labelledby="expense-activity-title">
        <div className="ledger-heading">
          <div><h2 id="expense-activity-title">Your activity</h2></div>
          <span className="workspace-count">{expenses.length} {expenses.length === 1 ? "entry" : "entries"}</span>
        </div>

        <div className="ledger-controls">
          <div className="ledger-period-tabs" role="group" aria-label="Time period">
            <button className={period === "month" ? "is-active" : ""} type="button" aria-pressed={period === "month"} onClick={() => setPeriod("month")}>Monthly</button>
            <button className={period === "all" ? "is-active" : ""} type="button" aria-pressed={period === "all"} onClick={() => setPeriod("all")}>All time</button>
            <button className={period === "range" ? "is-active" : ""} type="button" aria-pressed={period === "range"} onClick={() => setPeriod("range")}>Custom</button>
          </div>
          <div className="ledger-control-actions">
            <label className="ledger-search" aria-label="Search expense notes">
              <UiIcon name="search" size={18} />
              <input type="search" placeholder="Search expenses..." value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
            <button className={`workspace-button workspace-filter-button ${showFilters ? "is-selected" : ""}`}
              type="button" aria-expanded={showFilters} aria-controls="expense-advanced-filters" onClick={() => setShowFilters(!showFilters)}>
              <UiIcon name="filter" /> Filters {advancedCount > 0 && <span className="workspace-button-count">{advancedCount}</span>}
            </button>
          </div>
        </div>

        {(period === "month" || period === "range") && (
          <div className="ledger-date-controls">
            {period === "month" ? (
              <label><UiIcon name="calendar" size={16} /> Showing month
                <input aria-label="Choose month" type="month" value={month} onChange={(event) => setMonth(event.target.value || currentMonth())} />
              </label>
            ) : (
              <div className="ledger-date-range">
                <label>From <input type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} /></label>
                <label>To <input type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} /></label>
              </div>
            )}
          </div>
        )}

        {showFilters && (
          <div className="ledger-advanced" id="expense-advanced-filters">
            <label>Category
              <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                <option value="">All categories</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>
            <label>Minimum (IDR)
              <input type="number" min="0" step="any" inputMode="numeric" placeholder="No minimum" value={minAmountText} onChange={(event) => setMinAmountText(event.target.value)} />
            </label>
            <label>Maximum (IDR)
              <input type="number" min="0" step="any" inputMode="numeric" placeholder="No maximum" value={maxAmountText} onChange={(event) => setMaxAmountText(event.target.value)} />
            </label>
          </div>
        )}

        {hasActiveFilters && <div className="ledger-active-filter-note"><span>Showing filtered activity</span><button type="button" className="workspace-text-button" onClick={clearFilters}>Reset all filters</button></div>}
        {problem && <p className="workspace-alert error" role="alert">{problem}</p>}
        {error && <p className="workspace-alert error" role="alert">{error}</p>}
        {!problem && (loading ? <div className="ledger-loading">Loading your expenses...</div> :
          <ExpenseList expenses={expenses} onDelete={(id) => void handleDelete(id)} />)}
      </section>

      {composerOpen && (
        <WorkspaceDialog title="New expense" eyebrow="QUICK ENTRY" description="A few details, and you're done." onClose={() => setComposerOpen(false)}>
          <ExpenseForm categories={categories} onCreated={() => { setComposerOpen(false); void loadExpenses(); }} onCancel={() => setComposerOpen(false)} />
        </WorkspaceDialog>
      )}
    </div>
  );
}
