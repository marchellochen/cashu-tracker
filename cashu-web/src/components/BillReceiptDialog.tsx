import { useEffect, useRef, useState, type DragEvent } from "react";
import { createPortal } from "react-dom";
import { MAX_CHARGES, MAX_ITEMS, type Draft } from "../billDraft";
import {
  hasReceiptDraftContent, importBillReceipt, receiptWholeAmount,
  type ReceiptImport,
} from "../billReceiptImport";
import type { ParsedBillReceipt, ReceiptCrop } from "../billReceiptTypes";
import { formatCurrency } from "../format";
import UiIcon from "./UiIcon";
import "../billReceipt.css";

interface Props {
  draft: Draft;
  onImport: (draft: Draft, itemCount: number) => void;
  onClose: () => void;
}
interface ItemRow {
  key: string; name: string; quantity: string; total: string;
  source: string; needsReview: boolean;
}
interface FeeRow { key: string; label: string; amount: string; source: string; }
const emptyMargins = { top: 0, right: 0, bottom: 0, left: 0 };

function useImageUrl(blob: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) { setUrl(null); return; }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

export default function BillReceiptDialog({ draft, onImport, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const previewController = useRef<AbortController | null>(null);
  const scanController = useRef<AbortController | null>(null);
  const rowNumber = useRef(0);
  const errorBox = useRef<HTMLParagraphElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [rotation, setRotation] = useState(0);
  const [margins, setMargins] = useState(emptyMargins);
  const [preview, setPreview] = useState<Blob | null>(null);
  const [processed, setProcessed] = useState<Blob | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressText, setProgressText] = useState("Preparing receipt…");
  const [receipt, setReceipt] = useState<ParsedBillReceipt | null>(null);
  const [items, setItems] = useState<ItemRow[]>([]);
  const [fees, setFees] = useState<FeeRow[]>([]);
  const [printedTotal, setPrintedTotal] = useState("");
  const [separateQuantities, setSeparateQuantities] = useState(true);
  const [useReceiptDate, setUseReceiptDate] = useState(false);
  const [mode, setMode] = useState<ReceiptImport["mode"]>("append");
  const [replaceConfirmed, setReplaceConfirmed] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [acceptDifference, setAcceptDifference] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [dragging, setDragging] = useState(false);
  const imageUrl = useImageUrl(receipt ? processed : preview);
  const hasExisting = hasReceiptDraftContent(draft);

  useEffect(() => {
    const element = dialog.current;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element?.showModal();
    return () => {
      previewController.current?.abort();
      previewController.current = null;
      scanController.current?.abort();
      scanController.current = null;
      element?.close();
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  async function loadPreview(next: File, angle: number) {
    previewController.current?.abort();
    const controller = new AbortController();
    previewController.current = controller;
    setPreparing(true);
    setPreview(null);
    try {
      const { createReceiptPreview } = await import("../billReceiptImage");
      const blob = await createReceiptPreview(next, angle, controller.signal);
      if (previewController.current === controller && !controller.signal.aborted) setPreview(blob);
    } catch (reason: unknown) {
      if (previewController.current === controller && !controller.signal.aborted) setError(reason instanceof Error ? reason.message : "This image could not be opened. Try a JPG, PNG, or WebP photo.");
    } finally {
      if (previewController.current === controller && !controller.signal.aborted) setPreparing(false);
    }
  }

  useEffect(() => { if (error) errorBox.current?.focus(); }, [error]);
  useEffect(() => { if (receipt) reviewHeading.current?.focus(); }, [receipt]);

  function resetReview() {
    setReviewed(false);
    setAcceptDifference(false);
    setError(null);
  }
  function selectFile(next: File | undefined) {
    if (!next) return;
    previewController.current?.abort();
    previewController.current = null;
    scanController.current?.abort();
    scanController.current = null;
    setScanning(false);
    setReceipt(null);
    setProcessed(null);
    setPreview(null);
    setPreparing(true);
    setRotation(0);
    setMargins(emptyMargins);
    setZoomed(false);
    setFile(next);
    resetReview();
    void loadPreview(next, 0);
  }
  function rotateImage() {
    if (!file) return;
    previewController.current?.abort();
    previewController.current = null;
    setPreview(null);
    setPreparing(true);
    const nextRotation = (rotation + 90) % 360;
    setRotation(nextRotation);
    setMargins(emptyMargins);
    setError(null);
    void loadPreview(file, nextRotation);
  }
  function dropFile(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (scanning) return;
    if (event.dataTransfer.files.length > 1) { setError("Choose one receipt image at a time."); return; }
    selectFile(event.dataTransfer.files[0]);
  }
  function cancelScan() {
    scanController.current?.abort();
    scanController.current = null;
    setScanning(false);
    setProgress(0);
  }
  async function readReceipt() {
    if (!file || scanning) return;
    // The thumbnail is optional; a slow browser preview must not block OCR.
    // The scan pipeline independently validates and prepares the original file.
    if (preparing) {
      previewController.current?.abort();
      previewController.current = null;
      setPreparing(false);
    }
    const controller = new AbortController();
    scanController.current = controller;
    setScanning(true);
    setError(null);
    setProgress(0);
    setProgressText("Preparing receipt…");
    const crop: ReceiptCrop = {
      x: margins.left / 100, y: margins.top / 100,
      width: 1 - (margins.left + margins.right) / 100,
      height: 1 - (margins.top + margins.bottom) / 100,
    };
    try {
      const { scanBillReceipt } = await import("../billReceiptOcr");
      if (controller.signal.aborted) return;
      const result = await scanBillReceipt(file, {
        signal: controller.signal, rotation, crop,
        onProgress: (value, message) => {
          if (scanController.current !== controller) return;
          setProgress(Math.max(0, Math.min(1, value)));
          setProgressText(message);
        },
      });
      if (scanController.current !== controller) return;
      setItems(result.receipt.items.map((item) => ({
        key: item.key, name: item.name, quantity: String(item.quantity),
        total: item.lineTotal === null ? "" : String(item.lineTotal),
        source: item.sourceText, needsReview: item.needsReview,
      })));
      setFees(result.receipt.charges.map((charge) => ({
        key: charge.key, label: charge.label,
        amount: charge.amount === null ? "" : String(charge.amount), source: charge.sourceText,
      })));
      setPrintedTotal(result.receipt.total === null ? "" : String(result.receipt.total));
      setProcessed(result.preview);
      setReceipt(result.receipt);
      setUseReceiptDate(false);
      setZoomed(false);
      resetReview();
    } catch (reason) {
      if (scanController.current === controller && !controller.signal.aborted) {
        setError(reason instanceof Error ? reason.message : "The scan failed. Check your connection or try a clearer photo.");
      }
    } finally {
      if (scanController.current === controller) {
        scanController.current = null;
        setScanning(false);
      }
    }
  }
  function updateItem(key: string, change: Partial<ItemRow>) {
    setItems((current) => current.map((item) => item.key === key ? { ...item, ...change } : item));
    resetReview();
  }
  function updateFee(key: string, change: Partial<FeeRow>) {
    setFees((current) => current.map((fee) => fee.key === key ? { ...fee, ...change } : fee));
    resetReview();
  }
  const itemSum = items.reduce((sum, item) => sum + (receiptWholeAmount(item.total) ?? 0), 0);
  const feeSum = fees.reduce((sum, fee) => sum + (receiptWholeAmount(fee.amount) ?? 0), 0);
  const importTotal = itemSum + feeSum;
  const totalOnReceipt = receiptWholeAmount(printedTotal);
  const missingAmounts = items.some((item) => receiptWholeAmount(item.total) === null)
    || fees.some((fee) => receiptWholeAmount(fee.amount) === null);
  const difference = totalOnReceipt === null ? null : importTotal - totalOnReceipt;
  const hasDifference = difference !== null && difference !== 0;
  const portionCount = items.reduce((sum, item) => sum + (separateQuantities ? Number(item.quantity) || 0 : 1), 0);

  function importReceipt() {
    if (!receipt) return;
    try {
      if (printedTotal.trim() && totalOnReceipt === null) throw new Error("Check the printed total, or leave it empty if it is unreadable.");
      if (!reviewed) throw new Error("Check the scanned items and amounts, then tick the review checkbox.");
      if (hasDifference && !acceptDifference) throw new Error("The amounts differ from the printed total. Correct them or confirm using the edited amounts.");
      const result = importBillReceipt(draft, {
        items: items.map((item) => ({ name: item.name, quantity: Number(item.quantity), lineTotal: receiptWholeAmount(item.total) ?? 0 })),
        charges: fees.map((fee) => ({ label: fee.label, amount: receiptWholeAmount(fee.amount) ?? 0 })),
        merchant: receipt.merchant, date: receipt.date, useReceiptDate,
        separateQuantities, mode, replaceConfirmed,
      });
      onImport(result.draft, result.itemCount);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Check your items before importing.");
    }
  }

  return createPortal(
    <dialog ref={dialog} className={`bill-receipt-dialog ${receipt ? "is-reviewing" : ""}`}
      aria-labelledby="receipt-dialog-title" aria-describedby="receipt-dialog-description"
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <header className="receipt-dialog-header">
        <div className="receipt-header-icon" aria-hidden="true"><UiIcon name="receipt" size={24} /></div>
        <div>
          <h2 id="receipt-dialog-title">{receipt ? "Check your receipt" : "Upload a receipt"}</h2>
          <p id="receipt-dialog-description">{receipt ? "Check each row, then choose who had what." : "Turn a receipt photo into items for your split."}</p>
        </div>
        <button type="button" className="receipt-icon-button" onClick={onClose} aria-label="Close receipt scanner"><UiIcon name="close" size={22} /></button>
      </header>

      <div className="receipt-dialog-body">
        {error && <p ref={errorBox} tabIndex={-1} className="receipt-notice is-error" role="alert">{error}</p>}
        <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden
          onChange={(event) => { selectFile(event.target.files?.[0]); event.target.value = ""; }} />
        <input ref={cameraInput} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden
          onChange={(event) => { selectFile(event.target.files?.[0]); event.target.value = ""; }} />

        {!receipt && (
          <div className="receipt-upload-layout">
            <div className={`receipt-drop-area ${dragging ? "is-dragging" : ""} ${file ? "has-image" : ""}`}
              onDragOver={(event) => { event.preventDefault(); if (!scanning) setDragging(true); }}
              onDragLeave={() => setDragging(false)} onDrop={dropFile}>
              {imageUrl ? (
                <div className="receipt-crop-stage">
                  <img src={imageUrl} alt="Receipt preview. Use rotation and crop controls if needed." />
                  <div className="receipt-crop-outline" aria-hidden="true" style={{
                    top: `${margins.top}%`, right: `${margins.right}%`,
                    bottom: `${margins.bottom}%`, left: `${margins.left}%`,
                  }} />
                </div>
              ) : (
                <div className="receipt-upload-prompt">
                  <span className="receipt-upload-symbol"><UiIcon name="receipt" size={35} /></span>
                  <h3>{scanning ? "Reading your receipt…" : preparing ? "Opening your image…" : "Start with a clear photo"}</h3>
                  <p>Keep the receipt flat, upright, and well lit.</p>
                  <button type="button" className="receipt-button is-primary" autoFocus disabled={preparing || scanning} onClick={() => fileInput.current?.click()}>Choose image <UiIcon name="plus" size={17} /></button>
                  <button type="button" className="receipt-button receipt-camera-button" disabled={preparing || scanning} onClick={() => cameraInput.current?.click()}>Take a photo</button>
                  <span className="receipt-file-hint">or drop a JPG, PNG, or WebP here · up to 12 MB</span>
                </div>
              )}
            </div>

            {file && <div className="receipt-image-controls">
              <div className="receipt-file-row"><strong title={file.name}>{file.name}</strong>
                <button type="button" className="receipt-text-button" disabled={scanning || preparing} onClick={() => fileInput.current?.click()}>Change image</button>
              </div>
              <div className="receipt-image-actions">
                <button type="button" className="receipt-button" disabled={scanning || preparing} onClick={rotateImage}>Rotate 90°</button>
                <span className="receipt-muted">Make sure the text reads upright.</span>
              </div>
              <details className="receipt-crop-controls">
                <summary>Crop the background <span>Optional</span></summary>
                <p>Move the edges inward. Keep every item, price, and total inside the frame.</p>
                <div className="receipt-crop-sliders">{(["top", "right", "bottom", "left"] as const).map((edge) => (
                  <label key={edge}><span>{edge} <output>{margins[edge]}%</output></span>
                    <input type="range" min="0" max="40" step="1" value={margins[edge]} disabled={scanning || preparing}
                      onChange={(event) => setMargins((current) => ({ ...current, [edge]: Number(event.target.value) }))} />
                  </label>
                ))}</div>
                <button className="receipt-text-button" type="button" disabled={scanning || preparing} onClick={() => setMargins(emptyMargins)}>Reset crop</button>
              </details>
            </div>}
            <p className="receipt-privacy">The image is read in your browser. The first scan downloads the OCR engine and language files, so it can take longer.</p>
            {scanning && <div className="receipt-progress" role="status" aria-live="polite">
              <div><span>{progressText}</span><strong>{Math.round(progress * 100)}%</strong></div>
              <progress max="1" value={progress} aria-label="Receipt reading progress" />
              <button className="receipt-text-button" type="button" onClick={cancelScan}>Cancel scan</button>
            </div>}
          </div>
        )}

        {receipt && <div className="receipt-review-layout">
          <aside className="receipt-photo-panel" aria-label="Scanned receipt image">
            <div className="receipt-section-heading"><h3>Receipt</h3><button type="button" className="receipt-text-button" onClick={() => setZoomed((value) => !value)}>{zoomed ? "Fit image" : "Enlarge"}</button></div>
            <div className={`receipt-photo-scroll ${zoomed ? "is-zoomed" : ""}`} tabIndex={0} aria-label="Scroll to inspect the receipt">
              {imageUrl && <img src={imageUrl} alt="Prepared receipt image for checking the detected items and amounts" />}
            </div>
            <button type="button" className="receipt-button receipt-rescan" onClick={() => { setReceipt(null); resetReview(); setZoomed(false); }}>Adjust image & scan again</button>
            <details className="receipt-source-text"><summary>View detected text</summary><pre>{receipt.rawText || "No text was detected."}</pre></details>
          </aside>

          <section className="receipt-edit-panel" aria-labelledby="receipt-items-heading">
            <div className="receipt-section-heading"><h3 ref={reviewHeading} tabIndex={-1} id="receipt-items-heading">Items <span>{items.length}</span></h3><span className="receipt-muted">All amounts in IDR</span></div>
            <p className="receipt-field-help">Line total means the amount for all units in that row.</p>
            {items.length === 0 && <p className="receipt-notice">No item rows were recognized. Try cropping or rotating the image, or add the missing items below.</p>}
            <div className="receipt-item-rows">
              {items.map((item, index) => <article className={`receipt-item-row ${item.needsReview ? "needs-review" : ""}`} key={item.key}>
                <div className="receipt-row-heading"><span>Item {index + 1}</span>{item.needsReview && <span className="receipt-review-badge">Check scan</span>}
                  <button type="button" className="receipt-icon-button" aria-label={`Remove scanned item ${index + 1}`} onClick={() => { setItems((current) => current.filter((row) => row.key !== item.key)); resetReview(); }}><UiIcon name="trash" size={17} /></button>
                </div>
                <div className="receipt-item-fields">
                  <label className="receipt-name-field">Item name<input type="text" maxLength={100} aria-label={`Scanned item ${index + 1} name`} value={item.name} onChange={(event) => updateItem(item.key, { name: event.target.value })} /></label>
                  <label>Qty<input type="number" inputMode="numeric" min="1" max={MAX_ITEMS} step="1" aria-label={`Scanned item ${index + 1} quantity`} value={item.quantity} onChange={(event) => updateItem(item.key, { quantity: event.target.value })} /></label>
                  <label>Line total<input type="number" inputMode="numeric" min="1" max="1000000000" step="1" aria-label={`Scanned item ${index + 1} line total`} placeholder="Check amount" value={item.total} onChange={(event) => updateItem(item.key, { total: event.target.value })} /></label>
                </div>
                {item.source && <details className="receipt-row-source"><summary>Text on receipt</summary><p>{item.source}</p></details>}
              </article>)}
            </div>
            <button type="button" className="receipt-button receipt-add-row" disabled={items.length >= MAX_ITEMS} onClick={() => {
              rowNumber.current += 1;
              setItems((current) => [...current, { key: `manual-${rowNumber.current}`, name: "", quantity: "1", total: "", source: "", needsReview: true }]); resetReview();
            }}><UiIcon name="plus" size={17} /> Add missing item</button>

            <details className="receipt-fees" open={fees.length > 0 ? true : undefined}>
              <summary>Tax, service & other fees <span>{fees.length}</span></summary>
              <p>Only additional charges belong here. Fees already included in item prices should be removed.</p>
              {fees.map((fee, index) => <div className="receipt-fee-row" key={fee.key}>
                <label>Fee name<input type="text" maxLength={50} aria-label={`Scanned fee ${index + 1} name`} value={fee.label} onChange={(event) => updateFee(fee.key, { label: event.target.value })} /></label>
                <label>Amount<input type="number" min="1" max="1000000000" step="1" inputMode="numeric" aria-label={`Scanned fee ${index + 1} amount`} value={fee.amount} placeholder="Check amount" onChange={(event) => updateFee(fee.key, { amount: event.target.value })} /></label>
                <button type="button" className="receipt-icon-button" aria-label={`Remove scanned fee ${index + 1}`} onClick={() => { setFees((current) => current.filter((row) => row.key !== fee.key)); resetReview(); }}><UiIcon name="trash" size={17} /></button>
                {fee.source && <span className="receipt-fee-source">{fee.source}</span>}
              </div>)}
              <button type="button" className="receipt-text-button" disabled={fees.length >= MAX_CHARGES} onClick={() => {
                rowNumber.current += 1; setFees((current) => [...current, { key: `fee-manual-${rowNumber.current}`, label: "", amount: "", source: "" }]); resetReview();
              }}>+ Add a fee</button>
              {fees.length > 0 && <p className="receipt-muted">Imported fees are split by each person’s order. You can change this in Review.</p>}
            </details>

            {(receipt.warnings.length > 0 || receipt.unparsedLines.length > 0) && <details className="receipt-scan-notes" open={receipt.warnings.length > 0 ? true : undefined}>
              <summary>Scan notes <span>{receipt.warnings.length + receipt.unparsedLines.length}</span></summary>
              {receipt.warnings.length > 0 && <ul>{receipt.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>}
              {receipt.unparsedLines.length > 0 && <><p>These lines were not imported. Check whether any contain missing items or discounts.</p><pre>{receipt.unparsedLines.join("\n")}</pre></>}
            </details>}

            <div className="receipt-total-card">
              <div><span>Items</span><strong>{formatCurrency(itemSum)}</strong></div>
              {fees.length > 0 && <div><span>Extra fees</span><strong>{formatCurrency(feeSum)}</strong></div>}
              <div className="receipt-import-total"><span>Amount to import</span><strong>{formatCurrency(importTotal)}</strong></div>
              <label className="receipt-printed-total">Printed receipt total<input type="number" min="1" max="1000000000" step="1" inputMode="numeric" value={printedTotal} placeholder="Optional — check receipt" onChange={(event) => { setPrintedTotal(event.target.value); resetReview(); }} /></label>
              <p className={`receipt-reconciliation ${!missingAmounts && difference === 0 ? "is-matched" : ""}`} role="status">
                {missingAmounts ? "Some amounts still need checking." : totalOnReceipt === null ? "No printed total to compare. Check the image before importing." : difference === 0 ? "Matches the printed total." : `${formatCurrency(Math.abs(difference ?? 0))} ${(difference ?? 0) > 0 ? "above" : "below"} the printed total. Check missing items, fees, or discounts.`}
              </p>
            </div>
            <div className="receipt-import-options">
              {items.some((item) => Number(item.quantity) > 1) && <label className="receipt-checkbox"><input type="checkbox" checked={separateQuantities} onChange={(event) => { setSeparateQuantities(event.target.checked); resetReview(); }} /><span>Separate quantities into individual items<small>For example, 2 coffees become 2 items you can assign separately. The total stays the same.</small></span></label>}
              {receipt.date && <label className="receipt-checkbox"><input type="checkbox" checked={useReceiptDate} onChange={(event) => setUseReceiptDate(event.target.checked)} /><span>Use receipt date: {receipt.date}</span></label>}
              {hasExisting && <div className="receipt-existing-options">
                <label>Add these to your bill<select value={mode} onChange={(event) => { setMode(event.target.value as ReceiptImport["mode"]); setReplaceConfirmed(false); }}><option value="append">Keep current items and add scanned items</option><option value="replace">Replace current items and extra fees</option></select></label>
                {mode === "replace" && <label className="receipt-checkbox"><input type="checkbox" checked={replaceConfirmed} onChange={(event) => setReplaceConfirmed(event.target.checked)} /><span>Replace my current items, their assignments, and extra fees.</span></label>}
              </div>}
              {hasDifference && <label className="receipt-checkbox receipt-difference-confirm"><input type="checkbox" checked={acceptDifference} onChange={(event) => setAcceptDifference(event.target.checked)} /><span>Use my edited amounts even though they differ from the printed total.</span></label>}
              <label className="receipt-checkbox receipt-review-confirm"><input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} /><span>I checked the item names, quantities, and amounts against the receipt.</span></label>
            </div>
          </section>
        </div>}
      </div>

      <footer className="receipt-dialog-footer">
        <button type="button" className="receipt-button" onClick={onClose}>Cancel</button>
        {receipt ? <button type="button" className="receipt-button is-primary" disabled={items.length === 0 || !reviewed || (hasDifference && !acceptDifference) || (hasExisting && mode === "replace" && !replaceConfirmed)} onClick={importReceipt}>Use {Number.isFinite(portionCount) && portionCount > 0 ? portionCount : items.length} {portionCount === 1 ? "item" : "items"} <UiIcon name="arrow-right" size={18} /></button>
          : <button type="button" className="receipt-button is-primary" disabled={!file || scanning} onClick={() => void readReceipt()}>{scanning ? "Reading receipt…" : "Read receipt"} <UiIcon name="arrow-right" size={18} /></button>}
      </footer>
    </dialog>, document.body,
  );
}
