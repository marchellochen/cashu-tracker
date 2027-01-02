import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { deleteBill, getBill } from "../api";
import SplitResult from "../components/SplitResult";
import { formatCurrency, formatDate } from "../format";
import type { BillDetail } from "../types";

export default function BillDetailPage() {
  const { id } = useParams();

  const navigate = useNavigate();

  const [loadedBill, setBill] = useState<BillDetail | null>(null);
  const bill = loadedBill?.id === Number(id) ? loadedBill : null;

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    getBill(Number(id))
      .then((data) => {
        if (!cancelled) {
          setBill(data);

          setError(null);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setError(err.message);
        }
      });

    // Ignore the answer if another bill was opened before it arrived
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleDelete() {
    if (!bill) {
      return;
    }

    try {
      await deleteBill(bill.id);

      navigate("/split");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the bill.");
    }
  }

  return (
    <div className="dash">
      <div className="page-head">
        <div>
          <h2 className="page-title">{bill ? bill.title : "Split bill"}</h2>

          {bill && <p className="hint">{formatDate(bill.date)}</p>}
        </div>

        <div className="page-actions">
          <Link to="/split">All bills</Link>

          {bill && (
            <button type="button" className="link-button remove" onClick={() => void handleDelete()}>
              Delete
            </button>
          )}
        </div>
      </div>

      {error && <p className="error">{error}</p>}

      {!bill && !error && <p className="hint">Loading...</p>}

      {bill && (
        <>
          <div className="stat-row">
            <div className="stat stat-lead">
              <span className="stat-label">Bill total</span>

              <strong className="stat-figure">{formatCurrency(bill.split.total)}</strong>
            </div>

            <div className="stat">
              <span className="stat-label">Extra charges</span>

              <strong className="stat-figure">{formatCurrency(bill.split.chargesTotal)}</strong>
            </div>

            <div className="stat">
              <span className="stat-label">People</span>

              <strong className="stat-figure">{bill.split.people.length}</strong>
            </div>
          </div>

          <SplitResult key={bill.id} split={bill.split} title={bill.title} date={bill.date} billId={bill.id} showTotal={false} />
        </>
      )}
    </div>
  );
}
