import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from "react";

import { createCategory, deleteCategory, getCategories, setCategoryBudget } from "../api";
import UiIcon from "../components/UiIcon";
import WorkspaceDialog from "../components/WorkspaceDialog";
import { formatCurrency } from "../format";
import type { Category } from "../types";

const DEFAULT_COLOR = "#2f4a3a";
const PRESET_COLORS = ["#2f4a3a", "#bc7660", "#bf9355", "#718a8b", "#807085", "#81916a"];

function parseBudget(text: string): number | null | undefined {
  if (text.trim() === "") return null;
  const value = Number(text);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [budget, setBudget] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [budgetDraft, setBudgetDraft] = useState("");
  const [budgetSaving, setBudgetSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setCategories(await getCategories());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load categories.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const monthlyBudget = parseBudget(budget);
    if (monthlyBudget === undefined) { setError("Enter a budget greater than zero, or leave it empty."); return; }
    setSaving(true);
    try {
      await createCategory({ name: name.trim(), color, monthlyBudget });
      setName(""); setBudget(""); setColor(DEFAULT_COLOR);
      setCreateOpen(false);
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
  function stopEditing() { setEditingId(null); setBudgetDraft(""); }

  async function saveBudget(category: Category, monthlyBudget: number | null) {
    setError(null);
    setBudgetSaving(true);
    try {
      await setCategoryBudget(category.id, monthlyBudget);
      stopEditing();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not update the budget for "${category.name}".`);
    } finally { setBudgetSaving(false); }
  }

  function handleBudgetSubmit(event: FormEvent, category: Category) {
    event.preventDefault();
    const monthlyBudget = parseBudget(budgetDraft);
    if (monthlyBudget === undefined || monthlyBudget === null) {
      setError("Enter a budget greater than zero, or use Remove budget.");
      return;
    }
    void saveBudget(category, monthlyBudget);
  }

  async function handleDelete(category: Category) {
    if (!window.confirm(`Delete "${category.name}"? This cannot be undone.`)) return;
    setError(null);
    try {
      await deleteCategory(category.id);
      if (editingId === category.id) stopEditing();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not delete "${category.name}".`);
    }
  }

  const budgeted = categories.filter((category) => category.monthlyBudget !== null);
  const totalBudget = budgeted.reduce((sum, category) => sum + (category.monthlyBudget ?? 0), 0);

  return (
    <div className="cashu-workspace categories-workspace">
      <header className="workspace-page-header">
        <div>
          <h1>Categories<span className="workspace-title-period"></span></h1>
        </div>
        <button type="button" className="workspace-button workspace-button-primary" onClick={() => { setError(null); setCreateOpen(true); }}>
          <UiIcon name="plus" /> New category
        </button>
      </header>

      <div className="category-summary-row">
        <div><span className="category-summary-icon"><UiIcon name="layers" size={20} /></span><span>YOUR COLLECTION</span><strong>{categories.length} categories</strong></div>
        <div><span className="category-summary-icon"><UiIcon name="wallet" size={20} /></span><span>BUDGETS SET</span><strong>{budgeted.length} of {categories.length}</strong></div>
        <div><span className="category-summary-icon"><UiIcon name="tag" size={20} /></span><span>MONTHLY ALLOCATION</span><strong>{formatCurrency(totalBudget)}</strong></div>
      </div>

      <section className="workspace-panel category-panel">
        <div className="ledger-heading"><div><h2>Add your own budget</h2></div>
          <span className="workspace-count">{categories.length} total</span>
        </div>
        {error && <p role="alert" className="workspace-alert error">{error}</p>}
        {loading && <div className="ledger-loading">Loading categories...</div>}
        {!loading && categories.length === 0 && (
          <div className="workspace-empty"><span className="workspace-empty-icon"><UiIcon name="tag" size={28} /></span>
            <h3>Let's start organizing</h3><p>Create a category for things like food, transport, or subscriptions.</p>
            <button className="workspace-button workspace-button-primary" type="button" onClick={() => setCreateOpen(true)}>Add a category <UiIcon name="arrow-right" /></button>
          </div>
        )}
        {!loading && categories.length > 0 && (
          <div className="category-tile-grid">
            {categories.map((category) => (
              <article key={category.id} className={`category-tile ${editingId === category.id ? "is-editing" : ""}`}
                style={{ "--tile-color": category.color } as CSSProperties}>
                <div className="category-tile-top">
                  <span className="category-swatch" aria-hidden="true" />
                  <div className="category-tile-actions">
                    <button type="button" className="workspace-icon-button" title={`Edit budget for ${category.name}`}
                      aria-label={`Edit budget for ${category.name}`} onClick={() => editingId === category.id ? stopEditing() : startEditing(category)}>
                      <UiIcon name="pencil" size={16} />
                    </button>
                    <button type="button" className="workspace-icon-button" title={`Delete ${category.name}`} aria-label={`Delete ${category.name}`}
                      onClick={() => void handleDelete(category)}><UiIcon name="trash" size={16} /></button>
                  </div>
                </div>
                <h3>{category.name}</h3>
                {editingId === category.id ? (
                  <form className="category-budget-editor" onSubmit={(event) => handleBudgetSubmit(event, category)}>
                    <label>Monthly budget (IDR)
                      <input type="number" min="0" step="any" inputMode="numeric" autoFocus
                        placeholder="Enter an amount" aria-label={`Monthly budget for ${category.name}`}
                        value={budgetDraft} onChange={(event) => setBudgetDraft(event.target.value)} />
                    </label>
                    <div className="category-editor-actions">
                      <button type="submit" disabled={budgetSaving} className="workspace-button workspace-button-primary">{budgetSaving ? "Saving..." : "Save"}</button>
                      <button type="button" disabled={budgetSaving} className="workspace-button workspace-button-quiet" onClick={stopEditing}>Cancel</button>
                    </div>
                    {category.monthlyBudget !== null && <button type="button" className="workspace-text-button category-remove-budget" disabled={budgetSaving}
                      onClick={() => void saveBudget(category, null)}>Remove budget</button>}
                  </form>
                ) : (
                  <>
                    <div className="category-budget-display"><span>MONTHLY BUDGET</span>
                      <strong>{category.monthlyBudget === null ? "No limit set" : formatCurrency(category.monthlyBudget)}</strong>
                    </div>
                    <button className="category-tile-bottom" type="button" onClick={() => startEditing(category)}>
                      {category.monthlyBudget === null ? "Set a budget" : "Adjust budget"} <UiIcon name="arrow-right" size={15} />
                    </button>
                  </>
                )}
              </article>
            ))}
            <button type="button" className="category-add-tile" onClick={() => { setError(null); setCreateOpen(true); }}>
              <span><UiIcon name="plus" size={24} /></span><strong>Create category</strong><small>Make room for something new</small>
            </button>
          </div>
        )}
      </section>

      {createOpen && (
        <WorkspaceDialog title="Create category" eyebrow="A NEW LITTLE BUCKET" description="Keep your expenses neatly organized." variant="modal"
          onClose={() => setCreateOpen(false)}>
          <form onSubmit={handleSubmit} className="category-create-form">
            <label>Category name
              <input autoFocus required type="text" maxLength={50} placeholder="e.g. Food & drinks" value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <div className="category-color-picker">
              <span className="category-form-label">Choose a color</span>
              <div className="category-color-options">
                {PRESET_COLORS.map((preset) => (
                  <button key={preset} type="button" className={`category-color-option ${color.toLowerCase() === preset ? "is-picked" : ""}`}
                    style={{ "--preset-color": preset } as CSSProperties} aria-label={`Use color ${preset}`} aria-pressed={color.toLowerCase() === preset}
                    onClick={() => setColor(preset)}>{color.toLowerCase() === preset && <UiIcon name="check" size={17} />}</button>
                ))}
                <label className="category-custom-color" title="Pick a custom color">
                  <span>+</span><input type="color" value={color} aria-label="Custom category color" onChange={(event) => setColor(event.target.value)} />
                </label>
              </div>
            </div>
            <label>Monthly budget <span className="workspace-optional">optional</span>
              <input type="number" min="0" step="any" inputMode="numeric" placeholder="Leave blank for no limit" value={budget}
                onChange={(event) => setBudget(event.target.value)} />
            </label>
            {error && <p className="error" role="alert">{error}</p>}
            <footer className="workspace-form-footer">
              <button type="button" className="workspace-button workspace-button-quiet" onClick={() => setCreateOpen(false)}>Cancel</button>
              <button type="submit" className="workspace-button workspace-button-primary" disabled={saving}>
                {saving ? "Saving..." : <><UiIcon name="check" /> Create category</>}
              </button>
            </footer>
          </form>
        </WorkspaceDialog>
      )}
    </div>
  );
}
