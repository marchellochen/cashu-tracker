import { useCallback, useEffect, useMemo, useState } from "react";

import { deleteExpense, getCategories, getExpenses } from "../api";
import ExpenseForm from "../components/ExpenseForm";
import ExpenseList from "../components/ExpenseList";
import { currentMonth, formatCurrency } from "../format";
import type { Category, Expense } from "../types";

export default function ExpensesPage() {
  const [categories, setCategories] = useState<Category[]>([]);

  const [expenses, setExpenses] = useState<Expense[]>([]);

  const [month, setMonth] = useState(currentMonth());

  const [categoryFilter, setCategoryFilter] = useState("");

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getCategories()
      .then(setCategories)
      .catch((err: Error) => setError(err.message));
  }, []);

  const loadExpenses = useCallback(async () => {
    try {
      const data = await getExpenses(
        month,
        categoryFilter ? Number(categoryFilter) : undefined,
      );

      setExpenses(data);

      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load expenses.");
    } finally {
      setLoading(false);
    }
  }, [month, categoryFilter]);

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

  return (
    <div className="split">
      <ExpenseForm categories={categories} onCreated={() => void loadExpenses()} />

      <section className="card">
        <h2>Expenses</h2>

        <div className="filters">
          <label>
            Month
            <input
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value || currentMonth())}
            />
          </label>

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
        </div>

        {error && <p className="error">{error}</p>}

        {loading ? (
          <p className="hint">Loading...</p>
        ) : (
          <>
            <p className="total">
              <span className="total-label">Total:</span>{" "}
              <span className="total-figure">{formatCurrency(total)}</span>
            </p>

            <ExpenseList expenses={expenses} onDelete={(id) => void handleDelete(id)} />
          </>
        )}
      </section>
    </div>
  );
}
