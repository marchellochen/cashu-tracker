import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { deleteExpense, getCategories, getExpenses } from "../api";
import ExpenseForm from "../components/ExpenseForm";
import ExpenseList from "../components/ExpenseList";
import { currentMonth, formatCurrency } from "../format";
import type { Category, Expense, ExpenseFilters } from "../types";
import { useDebouncedValue } from "../useDebouncedValue";

type Period = "month" | "range" | "all";

// Turns the text of an amount field into a number, or undefined when it is empty or invalid
function parseAmount(text: string): number | undefined {
  if (text.trim() === "") {
    return undefined;
  }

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

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);

  // Text fields wait until typing pauses before the list is reloaded
  const debouncedSearch = useDebouncedValue(search);

  const debouncedMin = useDebouncedValue(minAmountText);

  const debouncedMax = useDebouncedValue(maxAmountText);

  useEffect(() => {
    getCategories()
      .then(setCategories)
      .catch((err: Error) => setError(err.message));
  }, []);

  const minAmount = parseAmount(debouncedMin);

  const maxAmount = parseAmount(debouncedMax);

  const filters = useMemo<ExpenseFilters>(
    () => ({
      month: period === "month" ? month : undefined,
      from: period === "range" && from ? from : undefined,
      to: period === "range" && to ? to : undefined,
      categoryId: categoryFilter ? Number(categoryFilter) : undefined,
      minAmount,
      maxAmount,
      search: debouncedSearch.trim() || undefined,
    }),
    [period, month, from, to, categoryFilter, minAmount, maxAmount, debouncedSearch],
  );

  // Catch contradictory filters here so the user gets a clear message without a request
  const problem = useMemo(() => {
    if (filters.from && filters.to && filters.from > filters.to) {
      return "The start date cannot be after the end date.";
    }

    if (
      filters.minAmount !== undefined &&
      filters.maxAmount !== undefined &&
      filters.minAmount > filters.maxAmount
    ) {
      return "The minimum amount cannot be above the maximum.";
    }

    return null;
  }, [filters]);

  // Only the newest request may update the list, so a slow answer to an old filter
  // can never overwrite the result of a newer one
  const latestRequest = useRef(0);

  const loadExpenses = useCallback(async () => {
    const requestId = ++latestRequest.current;

    if (problem) {
      setLoading(false);

      return;
    }

    try {
      const data = await getExpenses(filters);

      if (requestId === latestRequest.current) {
        setExpenses(data);

        setError(null);
      }
    } catch (err) {
      if (requestId === latestRequest.current) {
        setError(err instanceof Error ? err.message : "Could not load expenses.");
      }
    } finally {
      if (requestId === latestRequest.current) {
        setLoading(false);
      }
    }
  }, [filters, problem]);

  useEffect(() => {
    void loadExpenses();
  }, [loadExpenses]);

  async function handleDelete(id: number) {
    try {
      await deleteExpense(id);

      await loadExpenses();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the expense.");
    }
  }

  const total = useMemo(
    () => expenses.reduce((sum, expense) => sum + expense.amount, 0),
    [expenses],
  );

  const hasActiveFilters =
    period !== "month" ||
    month !== currentMonth() ||
    categoryFilter !== "" ||
    search !== "" ||
    minAmountText !== "" ||
    maxAmountText !== "";

  function clearFilters() {
    setPeriod("month");

    setMonth(currentMonth());

    setFrom("");

    setTo("");

    setCategoryFilter("");

    setSearch("");

    setMinAmountText("");

    setMaxAmountText("");
  }

  return (
    <div className="split">
      <ExpenseForm categories={categories} onCreated={() => void loadExpenses()} />

      <section className="card">
        <h2>Expenses</h2>

        <div className="filters">
          <label className="filter-search">
            Search notes
            <input
              type="search"
              placeholder="e.g. lunch"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>

          <label>
            Period
            <select
              value={period}
              onChange={(event) => setPeriod(event.target.value as Period)}
            >
              <option value="month">Month</option>

              <option value="range">Date range</option>

              <option value="all">All time</option>
            </select>
          </label>

          {period === "month" && (
            <label>
              Month
              <input
                type="month"
                value={month}
                onChange={(event) => setMonth(event.target.value || currentMonth())}
              />
            </label>
          )}

          {period === "range" && (
            <>
              <label>
                From
                <input
                  type="date"
                  value={from}
                  max={to || undefined}
                  onChange={(event) => setFrom(event.target.value)}
                />
              </label>

              <label>
                To
                <input
                  type="date"
                  value={to}
                  min={from || undefined}
                  onChange={(event) => setTo(event.target.value)}
                />
              </label>
            </>
          )}

          <label>
            Category
            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option value="">All categories</option>

              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Min amount
            <input
              type="number"
              min="0"
              step="any"
              inputMode="numeric"
              placeholder="Any"
              value={minAmountText}
              onChange={(event) => setMinAmountText(event.target.value)}
            />
          </label>

          <label>
            Max amount
            <input
              type="number"
              min="0"
              step="any"
              inputMode="numeric"
              placeholder="Any"
              value={maxAmountText}
              onChange={(event) => setMaxAmountText(event.target.value)}
            />
          </label>
        </div>

        {hasActiveFilters && (
          <p className="filter-actions">
            <button type="button" className="link-button" onClick={clearFilters}>
              Clear filters
            </button>
          </p>
        )}

        {problem && <p className="error">{problem}</p>}

        {error && <p className="error">{error}</p>}

        {!problem && (loading ? (
          <p className="hint">Loading...</p>
        ) : (
          <>
            <p className="total">
              <span className="total-label">Total:</span>{" "}
              <span className="total-figure">{formatCurrency(total)}</span>
            </p>

            <p className="hint filter-count">
              {expenses.length} {expenses.length === 1 ? "expense" : "expenses"}
            </p>

            <ExpenseList expenses={expenses} onDelete={(id) => void handleDelete(id)} />
          </>
        ))}
      </section>
    </div>
  );
}
