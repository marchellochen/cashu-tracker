import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { createBill, deleteBill, getBills, previewBill } from "../api";
import { buildInput, emptyDraft, type Draft } from "../billDraft";
import BillBuilder from "../components/BillBuilder";
import SplitResult from "../components/SplitResult";
import UiIcon from "../components/UiIcon";
import { formatCurrency, formatDate } from "../format";
import type { BillInput, BillSplit, BillSummary } from "../types";

type View = "create" | "saved";

export default function SplitBillPage() {
  const navigate = useNavigate();
  const [view, setView] = useState<View>("create");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [calculated, setCalculated] = useState<{ inputKey: string; split: BillSplit } | null>(null);
  const [previewMessage, setPreviewMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bills, setBills] = useState<BillSummary[]>([]);
  const [billsLoading, setBillsLoading] = useState(true);
  const [billsError, setBillsError] = useState<string | null>(null);

  const built = useMemo(() => buildInput(draft), [draft]);
  const inputKey = built.input ? JSON.stringify(built.input) : null;
  // Only export a calculation that still belongs to the current items and people.
  const split = calculated?.inputKey === inputKey ? calculated?.split ?? null : null;

  useEffect(() => {
    // A receipt import or reassignment must never display an older calculation.
    setCalculated(null);
    setPreviewMessage(null);
    if (inputKey === null) {
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      previewBill(JSON.parse(inputKey) as BillInput)
        .then((data) => { if (!cancelled) { setCalculated({ inputKey, split: data }); setPreviewMessage(null); } })
        .catch((err: Error) => { if (!cancelled) { setCalculated(null); setPreviewMessage(err.message); } });
    }, 300);
    return () => { cancelled = true; window.clearTimeout(timer); };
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

  useEffect(() => { void loadBills(); }, [loadBills]);

  async function handleSave() {
    setError(null);
    if (!built.input) { setError(built.message); return; }
    const title = draft.title.trim();
    if (!title) { setError("Give the bill a title."); return; }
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
    if (!window.confirm("Delete this saved bill? This cannot be undone.")) return;
    try {
      await deleteBill(id);
      await loadBills();
    } catch (err) {
      setBillsError(err instanceof Error ? err.message : "Could not delete the bill.");
    }
  }

  const emptyMessage = built.input === null ? built.message : (previewMessage ?? (split === null ? "Calculating your split…" : undefined));

  return (
    <div className="cashu-workspace split-workspace">
      <header className="workspace-page-header">
        <div>
          <h1>Split a bill<span className="workspace-title-period"></span></h1>
        </div>
        <div className="split-header-ornament" aria-hidden="true"><UiIcon name="users" size={27} /></div>
      </header>

      <div className="workspace-view-tabs" role="group" aria-label="Split bill views">
        <button type="button" className={view === "create" ? "is-active" : ""} aria-pressed={view === "create"} onClick={() => setView("create")}>
          <UiIcon name="plus" size={17} /> Create a split
        </button>
        <button type="button" className={view === "saved" ? "is-active" : ""} aria-pressed={view === "saved"} onClick={() => setView("saved")}>
          <UiIcon name="clock" size={17} /> Saved bills <span>{bills.length}</span>
        </button>
      </div>

      <div className="split-creation-grid" hidden={view !== "create"}>
          <BillBuilder draft={draft} onChange={setDraft} onSubmit={() => void handleSave()} saving={saving} error={error} />
          <aside className="split-preview-column" aria-label="Live bill preview">
            <div className="split-preview-heading"><span className="split-preview-live" /> LIVE PREVIEW <span></span></div>
            <SplitResult split={split} title={draft.title.trim() || undefined} date={draft.date} emptyMessage={emptyMessage} />
          </aside>
      </div>
      {view === "saved" && (
        <section className="workspace-panel saved-bills-panel">
          <div className="ledger-heading">
            <div><p className="workspace-eyebrow">PAST SPLITS</p><h2>Your saved bills</h2></div>
            <button type="button" className="workspace-button workspace-button-outline" onClick={() => setView("create")}>
              <UiIcon name="plus" /> New split
            </button>
          </div>
          {billsError && <p className="workspace-alert error" role="alert">{billsError}</p>}
          {billsLoading && <div className="ledger-loading">Loading saved bills...</div>}
          {!billsLoading && bills.length === 0 && (
            <div className="workspace-empty"><span className="workspace-empty-icon"><UiIcon name="receipt" size={28} /></span>
              <h3>No saved bills yet</h3><p>Create your first split to keep track of who owes what.</p>
              <button className="workspace-button workspace-button-primary" onClick={() => setView("create")}>Create a split <UiIcon name="arrow-right" /></button>
            </div>
          )}
          {!billsLoading && bills.length > 0 && (
            <div className="saved-bill-grid">
              {bills.map((bill) => (
                <article key={bill.id} className="saved-bill-tile">
                  <div className="saved-bill-tile-top"><span className="saved-bill-tile-icon"><UiIcon name="receipt" /></span>
                    <button type="button" className="workspace-icon-button" title={`Delete ${bill.title}`} aria-label={`Delete ${bill.title}`}
                      onClick={() => void handleDelete(bill.id)}><UiIcon name="trash" size={16} /></button>
                  </div>
                  <Link className="saved-bill-link" to={`/split/${bill.id}`}><h3>{bill.title}</h3></Link>
                  <strong>{formatCurrency(bill.total)}</strong>
                  <div className="saved-bill-footer"><span><UiIcon name="calendar" size={14} /> {formatDate(bill.date)}</span>
                    <span><UiIcon name="users" size={14} /> {bill.peopleCount}</span>
                    <Link aria-label={`Open ${bill.title}`} to={`/split/${bill.id}`}><UiIcon name="arrow-right" size={17} /></Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
