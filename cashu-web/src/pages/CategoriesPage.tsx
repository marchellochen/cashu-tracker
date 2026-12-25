import { useCallback, useEffect, useState, type FormEvent } from "react";

import {
  createCategory,
  deleteCategory,
  getCategories,
  setCategoryBudget,
} from "../api";
import { formatCurrency } from "../format";
import type { Category } from "../types";

// The picker starts on the app's forest green so a new category looks at home next to the UI
const DEFAULT_COLOR = "#2f4a3a";

// Turns the text of a budget field into a number. Empty text means "no budget" (null),
// and anything that is not a positive number is invalid (undefined).
function parseBudget(text: string): number | null | undefined {
  if (text.trim() === "") {
    return null;
  }

  const value = Number(text);

  return Number.isFinite(value) && value > 0 ? value : undefined;
}

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");

  const [color, setColor] = useState(DEFAULT_COLOR);

  const [budget, setBudget] = useState("");

  const [saving, setSaving] = useState(false);

  // The category whose budget is being edited, and what has been typed so far
  const [editingId, setEditingId] = useState<number | null>(null);

  const [budgetDraft, setBudgetDraft] = useState("");

  const [budgetSaving, setBudgetSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setCategories(await getCategories());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load categories.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    setError(null);

    const monthlyBudget = parseBudget(budget);

    if (monthlyBudget === undefined) {
      setError("Enter a budget greater than zero, or leave it empty.");

      return;
    }

    setSaving(true);

    try {
      await createCategory({ name: name.trim(), color, monthlyBudget });

      setName("");

      setBudget("");

      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the category.");
    } finally {
      setSaving(false);
    }
  }

  function startEditing(category: Category) {
    setError(null);

    setEditingId(category.id);

    setBudgetDraft(category.monthlyBudget === null ? "" : String(category.monthlyBudget));
  }

  function stopEditing() {
    setEditingId(null);

    setBudgetDraft("");
  }

  async function saveBudget(category: Category, monthlyBudget: number | null) {
    setError(null);

    setBudgetSaving(true);

    try {
      await setCategoryBudget(category.id, monthlyBudget);

      stopEditing();

      await load();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Could not update the budget for "${category.name}".`,
      );
    } finally {
      setBudgetSaving(false);
    }
  }

  function handleBudgetSubmit(event: FormEvent, category: Category) {
    event.preventDefault();

    const monthlyBudget = parseBudget(budgetDraft);

    // An empty field here would silently remove the budget, so ask for a number instead
    if (monthlyBudget === undefined || monthlyBudget === null) {
      setError("Enter a budget greater than zero, or use Remove budget.");

      return;
    }

    void saveBudget(category, monthlyBudget);
  }

  async function handleDelete(category: Category) {
    setError(null);

    try {
      await deleteCategory(category.id);

      await load();
    } catch (err) {
      // A 409 from the API means the category still has expenses
      setError(
        err instanceof Error
          ? err.message
          : `Could not delete "${category.name}".`,
      );
    }
  }

  return (
    <div className="split">
      <section className="card">
        <h2>Add category</h2>

        <form onSubmit={handleSubmit} className="form form-inline category-form">
          <label>
            Name
            <input
              type="text"
              maxLength={50}
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </label>

          <label className="budget-field">
            Monthly budget (IDR, optional)
            <input
              type="number"
              min="0"
              step="any"
              inputMode="numeric"
              placeholder="No budget"
              value={budget}
              onChange={(event) => setBudget(event.target.value)}
            />
          </label>

          <label>
            Color
            <input
              type="color"
              value={color}
              onChange={(event) => setColor(event.target.value)}
            />
          </label>

          <button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Add category"}
          </button>
        </form>
      </section>

      <section className="card">
        <h2>Your categories</h2>

        {error && <p className="error">{error}</p>}

        {loading && <p className="hint">Loading...</p>}

        {!loading && categories.length === 0 && (
          <p className="hint">No categories yet. Add your first one above.</p>
        )}

        <ul className="list">
          {categories.map((category) => (
            <li key={category.id} className="list-item category-row">
              <span className="dot" style={{ backgroundColor: category.color }} />

              <div className="list-main">
                <strong>{category.name}</strong>

                {editingId === category.id ? (
                  <form
                    className="budget-edit"
                    onSubmit={(event) => handleBudgetSubmit(event, category)}
                  >
                    <input
                      type="number"
                      min="0"
                      step="any"
                      inputMode="numeric"
                      placeholder="Monthly budget (IDR)"
                      aria-label={`Monthly budget for ${category.name}`}
                      value={budgetDraft}
                      onChange={(event) => setBudgetDraft(event.target.value)}
                      autoFocus
                    />

                    <button type="submit" disabled={budgetSaving}>
                      {budgetSaving ? "Saving..." : "Save"}
                    </button>

                    <button
                      type="button"
                      className="link-button budget-action"
                      onClick={stopEditing}
                      disabled={budgetSaving}
                    >
                      Cancel
                    </button>

                    {category.monthlyBudget !== null && (
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => void saveBudget(category, null)}
                        disabled={budgetSaving}
                      >
                        Remove budget
                      </button>
                    )}
                  </form>
                ) : (
                  <span className="hint">
                    {category.monthlyBudget === null
                      ? "No budget"
                      : `Budget ${formatCurrency(category.monthlyBudget)} per month`}
                  </span>
                )}
              </div>

              {editingId !== category.id && (
                <button
                  type="button"
                  className="link-button budget-action"
                  onClick={() => startEditing(category)}
                >
                  {category.monthlyBudget === null ? "Set budget" : "Edit budget"}
                </button>
              )}

              <button
                type="button"
                className="link-button"
                onClick={() => void handleDelete(category)}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
