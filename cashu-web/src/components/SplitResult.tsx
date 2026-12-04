import { useState } from "react";

import { formatCurrency } from "../format";
import { personColor } from "../personColors";
import type { BillSplit } from "../types";

interface SplitResultProps {
  split: BillSplit | null;

  // Shown in the copied summary
  title?: string;

  // Shown while there is no split to display yet
  emptyMessage?: string;

  // The bill total and its breakdown. Turn off where the page already shows them.
  showTotal?: boolean;
}

// A plain-text version of the split that can be pasted into a group chat
function summaryText(split: BillSplit, title?: string): string {
  const lines = [title ? `${title}` : "Split bill", `Total ${formatCurrency(split.total)}`, ""];

  for (const person of split.people) {
    const note = person.isPayer
      ? " (paid the bill)"
      : split.payerName
        ? ` (owes ${split.payerName})`
        : "";

    lines.push(`${person.name}: ${formatCurrency(person.total)}${note}`);
  }

  return lines.join("\n");
}

export default function SplitResult({
  split,
  title,
  emptyMessage,
  showTotal = true,
}: SplitResultProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (!split) {
      return;
    }

    try {
      await navigator.clipboard.writeText(summaryText(split, title));

      setCopied(true);

      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // The browser blocked clipboard access, so there is nothing useful to show
    }
  }

  return (
    <section className="card">
      <div className="card-header">
        <h2>Split</h2>

        {split && (
          <button type="button" className="link-button" onClick={() => void handleCopy()}>
            {copied ? "Copied" : "Copy summary"}
          </button>
        )}
      </div>

      {!split && (
        <p className="hint">
          {emptyMessage ?? "Add people and items and the split appears here."}
        </p>
      )}

      {split && (
        <>
          {showTotal && (
            <p className="total">
              <span className="total-label">Bill total:</span>{" "}
              <span className="total-figure">{formatCurrency(split.total)}</span>
            </p>
          )}

          {showTotal && split.chargesTotal > 0 && (
            <p className="hint bill-note">
              {formatCurrency(split.subtotal)} ordered plus {formatCurrency(split.chargesTotal)} in
              extra charges
            </p>
          )}

          <ul className="list">
            {split.people.map((person, index) => (
              <li key={`${person.name}-${index}`} className="list-item expense-row">
                <span className="dot" style={{ backgroundColor: personColor(index) }} />

                <div className="list-main">
                  <div className="list-line">
                    <strong>{person.name}</strong>

                    {person.isPayer && <span className="tag">Paid</span>}

                    <span className="leader" aria-hidden="true" />

                    <span className="amount">{formatCurrency(person.total)}</span>
                  </div>

                  {person.owesPayer > 0 && split.payerName && (
                    <span className="hint">
                      Owes {split.payerName} {formatCurrency(person.owesPayer)}
                    </span>
                  )}

                  <details className="breakdown">
                    <summary>Breakdown</summary>

                    <ul className="breakdown-list">
                      {person.items.map((item, itemIndex) => (
                        <li key={`item-${itemIndex}`}>
                          <span>
                            {item.name}
                            {item.sharedBy > 1 ? ` ÷${item.sharedBy}` : ""}
                          </span>

                          <span className="leader" aria-hidden="true" />

                          <span className="amount">{formatCurrency(item.amount)}</span>
                        </li>
                      ))}

                      {person.charges.map((charge, chargeIndex) => (
                        <li key={`charge-${chargeIndex}`}>
                          <span>{charge.label}</span>

                          <span className="leader" aria-hidden="true" />

                          <span className="amount">{formatCurrency(charge.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
