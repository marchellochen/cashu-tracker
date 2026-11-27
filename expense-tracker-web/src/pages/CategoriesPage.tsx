import { useCallback, useEffect, useState, type FormEvent } from "react";

import { createCategory, deleteCategory, getCategories } from "../api";
import type { Category } from "../types";

// The picker starts on the app's forest green so a new category looks at home next to the UI
const DEFAULT_COLOR = "#2f4a3a";

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");

  const [color, setColor] = useState(DEFAULT_COLOR);

  const [saving, setSaving] = useState(false);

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

    setSaving(true);

    try {
      await createCategory({ name: name.trim(), color });

      setName("");

      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the category.");
    } finally {
      setSaving(false);
    }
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

        <form onSubmit={handleSubmit} className="form form-inline">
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
            <li key={category.id} className="list-item">
              <span className="dot" style={{ backgroundColor: category.color }} />

              <div className="list-main">
                <strong>{category.name}</strong>
              </div>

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
