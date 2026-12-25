import { Link } from "react-router-dom";

import { formatCurrency } from "../format";
import type { CategoryBudget } from "../types";

interface BudgetCardProps {
  budgets: CategoryBudget[];
}

// "62% used · Rp 380.000 left", with the status spelled out so it never relies on colour alone
function describe(item: CategoryBudget): string {
  const used = `${item.percentUsed}% used`;

  if (item.status === "Over") {
    return `${used} · ${formatCurrency(-item.remaining)} over budget`;
  }

  if (item.status === "Near") {
    return `${used} · ${formatCurrency(item.remaining)} left · near the limit`;
  }

  return `${used} · ${formatCurrency(item.remaining)} left`;
}

export default function BudgetCard({ budgets }: BudgetCardProps) {
  if (budgets.length === 0) {
    return (
      <section className="card">
        <h2>Budgets</h2>

        <p className="hint">
          No budgets yet. Set a monthly limit for a category on the{" "}
          <Link to="/categories">Categories page</Link> and your progress will show up here.
        </p>
      </section>
    );
  }

  const overCount = budgets.filter((item) => item.status === "Over").length;

  const nearCount = budgets.filter((item) => item.status === "Near").length;

  const alerts: string[] = [];

  if (overCount > 0) {
    alerts.push(`${overCount} over budget`);
  }

  if (nearCount > 0) {
    alerts.push(`${nearCount} near the limit`);
  }

  return (
    <section className="card">
      <div className="card-header budget-header">
        <h2>Budgets</h2>

        {alerts.length > 0 && (
          <p
            className={`budget-alert ${overCount > 0 ? "is-over" : "is-near"}`}
            role="status"
          >
            {alerts.join(" · ")}
          </p>
        )}
      </div>

      <ul className="rank budget-list">
        {budgets.map((item) => {
          const fill = Math.min(item.percentUsed, 100);

          const status = item.status.toLowerCase();

          return (
            <li key={item.categoryId}>
              <div className="rank-row">
                <span className="dot" style={{ backgroundColor: item.categoryColor }} />

                <span className="rank-name">{item.categoryName}</span>

                <span className="amount">
                  {formatCurrency(item.spent)} / {formatCurrency(item.budget)}
                </span>
              </div>

              <div
                className="budget-track"
                role="progressbar"
                aria-label={`${item.categoryName} budget used`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={fill}
              >
                <div className={`budget-fill is-${status}`} style={{ width: `${fill}%` }} />
              </div>

              <p className={`budget-note is-${status}`}>{describe(item)}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
