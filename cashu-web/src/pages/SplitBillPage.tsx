import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { createBill, deleteBill, getBills, previewBill } from "../api";
import { buildInput, emptyDraft, type Draft } from "../billDraft";
import BillBuilder from "../components/BillBuilder";
import SplitResult from "../components/SplitResult";
import { formatCurrency, formatDate } from "../format";
import type { BillInput, BillSplit, BillSummary } from "../types";

export default function SplitBillPage() {
  const navigate = useNavigate();

  const [draft, setDraft] = useState<Draft>(emptyDraft);

  const [split, setSplit] = useState<BillSplit | null>(null);

  const [previewMessage, setPreviewMessage] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const [bills, setBills] = useState<BillSummary[]>([]);

  const [billsLoading, setBillsLoading] = useState(true);

  const [billsError, setBillsError] = useState<string | null>(null);

  // What the draft would send to the API, or what is still missing from it
  const built = useMemo(() => buildInput(draft), [draft]);

  // A string, so the preview only runs again when the bill itself changes
  // (not when only the title or date does)
  const inputKey = built.input ? JSON.stringify(built.input) : null;

  useEffect(() => {
    if (inputKey === null) {
      setSplit(null);

      return;
    }

    let cancelled = false;

    // Wait for a pause in typing, so the API is not called on every keystroke
    const timer = window.setTimeout(() => {
      previewBill(JSON.parse(inputKey) as BillInput)
        .then((data) => {
          if (!cancelled) {
            setSplit(data);

            setPreviewMessage(null);
          }
        })
        .catch((err: Error) => {
          if (!cancelled) {
            setSplit(null);

            setPreviewMessage(err.message);
          }
        });
    }, 300);

    return () => {
      cancelled = true;

      window.clearTimeout(timer);
    };
  }, [inputKey]);

  const loadBills = useCallback(async () => {
    try {
      setBills(await getBills());

      setBillsError(null);
    } catch (err) {
      setBillsError(err instanceof Error ? err.message : "Could not load your bills.");
    } finally {
      setBillsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBills();
  }, [loadBills]);

  async function handleSave() {
    setError(null);

    if (!built.input) {
      setError(built.message);

      return;
    }

    const title = draft.title.trim();

    if (title === "") {
      setError("Give the bill a title.");

      return;
    }

    setSaving(true);

    try {
      const created = await createBill({ ...built.input, title, date: draft.date });

      navigate(`/split/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the bill.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    try {
      await deleteBill(id);

      await loadBills();
    } catch (err) {
      setBillsError(err instanceof Error ? err.message : "Could not delete the bill.");
    }
  }

  const emptyMessage = built.input === null ? built.message : (previewMessage ?? undefined);

  return (
    <div className="split">
      <BillBuilder
        draft={draft}
        onChange={setDraft}
        onSubmit={() => void handleSave()}
        saving={saving}
        error={error}
      />

      <div className="stack">
        <SplitResult
          split={split}
          title={draft.title.trim() || undefined}
          emptyMessage={emptyMessage}
        />

        <section className="card">
          <h2>Saved bills</h2>

          {billsError && <p className="error">{billsError}</p>}

          {billsLoading && <p className="hint">Loading...</p>}

          {!billsLoading && bills.length === 0 && (
            <p className="hint">No saved bills yet. Fill in the form and save your first one.</p>
          )}

          <ul className="list">
            {bills.map((bill) => (
              <li key={bill.id} className="list-item expense-row">
                <div className="list-main">
                  <div className="list-line">
                    <strong>
                      <Link to={`/split/${bill.id}`}>{bill.title}</Link>
                    </strong>

                    <span className="leader" aria-hidden="true" />

                    <span className="amount">{formatCurrency(bill.total)}</span>
                  </div>

                  <span className="hint">
                    {formatDate(bill.date)} · {bill.peopleCount} people
                  </span>
                </div>

                <button
                  type="button"
                  className="link-button"
                  onClick={() => void handleDelete(bill.id)}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
