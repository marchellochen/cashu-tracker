import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import { createExpense } from "../api";
import { todayString } from "../format";
import type { ParsedReceipt } from "../receiptParser";
import type { Category } from "../types";
import ReceiptScanner from "./ReceiptScanner";

interface ExpenseFormProps {
  categories: Category[];

  onCreated: () => void;
}

export default function ExpenseForm({ categories, onCreated }: ExpenseFormProps) {
  const [amount, setAmount] = useState("");

  const [date, setDate] = useState(todayString());

  const [note, setNote] = useState("");

  const [categoryId, setCategoryId] = useState<string>("");

  const [saving, setSaving] = useState(false);

  const [error, setError] = useState<string | null>(null);

  function handleScanned(result: ParsedReceipt) {
    if (result.amount !== null) {
      setAmount(String(result.amount));
    }

    if (result.date !== null) {
      setDate(result.date);
    }

    if (result.merchant !== null) {
      setNote(result.merchant);
    }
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
        amount: parsedAmount,
        date,
        note: note.trim() === "" ? null : note.trim(),
        categoryId: Number(categoryId),
      });

      setAmount("");

      setNote("");

      setDate(todayString());

      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the expense.");
    } finally {
      setSaving(false);
    }
  }

  if (categories.length === 0) {
    return (
      <section className="card">
        <h2>Add expense</h2>

        <p>
          You need at least one category first.{" "}
          <Link to="/categories">Create a category</Link>
        </p>
      </section>
    );
  }

  return (
    <section className="card">
      <h2>Add expense</h2>

      <ReceiptScanner onScanned={handleScanned} />

      <form onSubmit={handleSubmit} className="form expense-form">
        <label>
          Amount (IDR)
          <input
            type="number"
            min="0"
            step="any"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            required
          />
        </label>

        <label>
          Date
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
          />
        </label>

        <label>
          Category
          <select
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            required
          >
            <option value="">Choose...</option>

            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Note
          <input
            type="text"
            maxLength={200}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>

        {error && <p className="error">{error}</p>}

        <button type="submit" disabled={saving}>
          {saving ? "Saving..." : "Add expense"}
        </button>
      </form>
    </section>
  );
}
