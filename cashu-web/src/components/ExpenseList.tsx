import { formatCurrency, formatDate } from "../format";
import type { Expense } from "../types";

interface ExpenseListProps {
  expenses: Expense[];

  onDelete: (id: number) => void;
}

export default function ExpenseList({ expenses, onDelete }: ExpenseListProps) {
  if (expenses.length === 0) {
    return <p className="hint">No expenses for this selection yet.</p>;
  }

  return (
    <ul className="list">
      {expenses.map((expense) => (
        <li key={expense.id} className="list-item expense-row">
          <span
            className="dot"
            style={{ backgroundColor: expense.categoryColor }}
          />

          <div className="list-main">
            <div className="list-line">
              <strong>{expense.categoryName}</strong>

              <span className="leader" aria-hidden="true" />

              <span className="amount">{formatCurrency(expense.amount)}</span>
            </div>

            <span className="hint">
              {formatDate(expense.date)}
              {expense.note ? ` · ${expense.note}` : ""}
            </span>
          </div>

          <button
            type="button"
            className="link-button"
            onClick={() => onDelete(expense.id)}
          >
            Delete
          </button>
        </li>
      ))}
    </ul>
  );
}
