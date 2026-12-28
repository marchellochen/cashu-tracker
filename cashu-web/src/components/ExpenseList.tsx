import type { CSSProperties } from "react";
import { formatCurrency, formatDate, todayString } from "../format";
import type { Expense } from "../types";
import UiIcon from "./UiIcon";

interface ExpenseListProps {
  expenses: Expense[];
  onDelete: (id: number) => void;
}

function groupLabel(date: string): string {
  if (date.slice(0, 10) === todayString()) return "Today";
  return formatDate(date);
}

export default function ExpenseList({ expenses, onDelete }: ExpenseListProps) {
  if (expenses.length === 0) {
    return (
      <div className="workspace-empty">
        <span className="workspace-empty-icon"><UiIcon name="receipt" size={28} /></span>
        <h3>Nothing here yet</h3>
        <p>No expenses match this selection. Try changing the filters or add a new expense.</p>
      </div>
    );
  }

  const groups = new Map<string, Expense[]>();
  for (const expense of [...expenses].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)) {
    const key = expense.date.slice(0, 10);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(expense);
  }

  return (
    <div className="ledger-groups">
      {Array.from(groups, ([date, entries]) => (
        <section key={date} className="ledger-group">
          <div className="ledger-date-label"><span>{groupLabel(date)}</span><span>{entries.length} {entries.length === 1 ? "entry" : "entries"}</span></div>
          <ul className="ledger-list">
            {entries.map((expense) => (
              <li key={expense.id} className="ledger-entry">
                <span className="ledger-category-mark" style={{ "--category-color": expense.categoryColor } as CSSProperties} aria-hidden="true">
                  <span />
                </span>
                <div className="ledger-entry-info">
                  <strong>{expense.categoryName}</strong>
                  <span>{expense.note || "No note added"}</span>
                </div>
                <span className="ledger-amount">− {formatCurrency(expense.amount)}</span>
                <button className="workspace-icon-button ledger-delete" type="button"
                  title={`Delete ${expense.categoryName} expense`} aria-label={`Delete ${expense.categoryName} expense`}
                  onClick={() => onDelete(expense.id)}><UiIcon name="trash" size={16} /></button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
