import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import { createExpense } from "../api";
import { todayString } from "../format";
import type { ParsedReceipt } from "../receiptParser";
import type { Category } from "../types";
import ReceiptScanner from "./ReceiptScanner";
import UiIcon from "./UiIcon";

interface ExpenseFormProps {
  categories: Category[];
  onCreated: () => void;
  onCancel: () => void;
}

export default function ExpenseForm({ categories, onCreated, onCancel }: ExpenseFormProps) {
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayString());
  const [note, setNote] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleScanned(result: ParsedReceipt) {
    if (result.amount !== null) setAmount(String(result.amount));
    if (result.date !== null) setDate(result.date);
    if (result.merchant !== null) setNote(result.merchant);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    if (!categoryId) {
      setError("Choose a category.");
      return;
    }
    setSaving(true);
    try {
      await createExpense({
        amount: parsedAmount, date,
        note: note.trim() === "" ? null : note.trim(),
        categoryId: Number(categoryId),
      });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the expense.");
    } finally {
      setSaving(false);
    }
  }

  if (categories.length === 0) {
    return (
      <div className="workspace-empty workspace-empty-dialog">
        <UiIcon name="tag" size={30} />
        <h3>Start with a category</h3>
        <p>You'll need at least one category before recording an expense.</p>
        <Link className="workspace-button workspace-button-primary" to="/categories">Go to categories</Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="expense-composer">
      <label className="expense-amount-label">
        How much did you spend?
        <div className="expense-amount-field">
          <span>Rp</span>
          <input type="number" min="0" step="any" inputMode="decimal" autoFocus
            placeholder="0" value={amount} onChange={(event) => setAmount(event.target.value)} required />
        </div>
      </label>

      <div className="workspace-field-grid">
        <label>Category
          <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} required>
            <option value="">Select category</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
        <label>Date
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
        </label>
      </div>

      <label>Note <span className="workspace-optional">optional</span>
        <input type="text" maxLength={200} placeholder="What was it for?" value={note}
          onChange={(event) => setNote(event.target.value)} />
      </label>

      <details className="expense-scan-disclosure">
        <summary><UiIcon name="receipt" /> Scan a receipt instead <span>Optional</span></summary>
        <div className="expense-scan-inner">
          <p className="hint">Upload a photo to fill in the amount, date, and merchant automatically.</p>
          <ReceiptScanner onScanned={handleScanned} />
        </div>
      </details>

      {error && <p className="error" role="alert">{error}</p>}
      <footer className="workspace-form-footer">
        <button type="button" className="workspace-button workspace-button-quiet" onClick={onCancel}>Cancel</button>
        <button type="submit" className="workspace-button workspace-button-primary" disabled={saving}>
          {saving ? "Saving..." : <><UiIcon name="check" /> Save expense</>}
        </button>
      </footer>
    </form>
  );
}
