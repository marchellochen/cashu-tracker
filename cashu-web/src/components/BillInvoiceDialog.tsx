import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { buildInvoice, type InvoiceSource } from "../billInvoice";
import type { PreparedInvoice } from "../billInvoiceRender";
import UiIcon from "./UiIcon";
import "../billInvoice.css";

interface Props {
  source: InvoiceSource;
  onClose: () => void;
}

function downloadFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Allow the browser to finish handing the file to its download manager.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export default function BillInvoiceDialog({ source, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const errorElement = useRef<HTMLParagraphElement>(null);
  const exportController = useRef<AbortController | null>(null);
  const [prepared, setPrepared] = useState<PreparedInvoice | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(true);
  const [exporting, setExporting] = useState<"png" | "pdf" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [enlarged, setEnlarged] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element?.showModal();
    return () => {
      exportController.current?.abort();
      element?.close();
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let url: string | null = null;
    setPreparing(true);
    setPrepared(null);
    setPreviewUrl(null);
    setError(null);
    setStatus("");
    async function prepare() {
      try {
        const model = buildInvoice(source);
        const { prepareInvoice } = await import("../billInvoiceRender");
        if (controller.signal.aborted) return;
        const result = await prepareInvoice(model, { signal: controller.signal });
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(result.preview);
        setPrepared(result);
        setPreviewUrl(url);
      } catch (reason) {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : "The invoice could not be prepared. Please try again.");
        }
      } finally {
        if (!controller.signal.aborted) setPreparing(false);
      }
    }
    void prepare();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [source, retry]);

  useEffect(() => { if (error) errorElement.current?.focus(); }, [error]);

  async function exportInvoice(format: "png" | "pdf") {
    if (!prepared || exporting) return;
    exportController.current?.abort();
    const controller = new AbortController();
    exportController.current = controller;
    setExporting(format);
    setError(null);
    setStatus("");
    try {
      const renderer = await import("../billInvoiceRender");
      if (controller.signal.aborted) return;
      const blob = await (format === "png" ? renderer.renderInvoicePng : renderer.renderInvoicePdf)(
        prepared, { signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      downloadFile(blob, `${prepared.model.filename}.${format}`);
      setStatus(`${format.toUpperCase()} download started. It’s ready to share.`);
    } catch (reason) {
      if (!controller.signal.aborted) {
        setError(reason instanceof Error ? reason.message : "The file could not be created. Please try again.");
      }
    } finally {
      if (!controller.signal.aborted) {
        setExporting(null);
        exportController.current = null;
      }
    }
  }

  return createPortal(
    <dialog
      ref={dialog}
      className="bill-invoice-dialog"
      aria-labelledby="invoice-dialog-title"
      aria-describedby="invoice-dialog-description"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
    >
      <header className="invoice-dialog-header">
        <div>
          <h2 id="invoice-dialog-title">Print invoice</h2>
          <p id="invoice-dialog-description">A little receipt, ready to send.</p>
        </div>
        <button type="button" className="invoice-close" aria-label="Close invoice" onClick={onClose} autoFocus>
          <UiIcon name="close" size={20} />
        </button>
      </header>

      <div className="invoice-dialog-body" aria-busy={preparing}>
        {preparing && (
          <div className="invoice-loading" role="status">
            <UiIcon name="receipt" size={30} />
            <p>Preparing your invoice…</p>
          </div>
        )}
        {prepared && previewUrl && (
          <>
            <div className="invoice-preview-toolbar">
              <span>{prepared.previewIsFirstPage ? `Preview · Page 1 of ${prepared.pageCount}` : "YOUR RECEIPT"}</span>
              <button type="button" onClick={() => setEnlarged(!enlarged)} aria-pressed={enlarged}>
                <UiIcon name={enlarged ? "close" : "plus"} size={14} />
                {enlarged ? "Fit width" : "Enlarge"}
              </button>
            </div>
            <div className={`invoice-preview-frame${enlarged ? " is-enlarged" : ""}`}>
              <img className="invoice-preview-image" src={previewUrl} alt="" aria-hidden="true" />
            </div>
            <div className="invoice-accessible-text"><pre>{prepared.model.accessibleText}</pre></div>
            {!prepared.pngAvailable && (
              <p className="invoice-long-note">This is a long bill. Download the PDF to include every item at a readable size.</p>
            )}
          </>
        )}
        {error && (
          <div className="invoice-error">
            <p ref={errorElement} role="alert" tabIndex={-1}>{error}</p>
            {!prepared && <button type="button" onClick={() => setRetry((value) => value + 1)}>Try again</button>}
          </div>
        )}
      </div>

      <footer className="invoice-dialog-footer">
        <p className="invoice-file-hint" role="status">
          {exporting ? `Preparing your ${exporting.toUpperCase()}…` : status || "PNG for the group chat · PDF for sharing or printing"}
        </p>
        <div className="invoice-download-actions">
          <button type="button" className="invoice-download is-primary"
            disabled={!prepared?.pngAvailable || !!exporting} onClick={() => void exportInvoice("png")}>
            <UiIcon name="download" />Download PNG
          </button>
          <button type="button" className="invoice-download"
            disabled={!prepared || !!exporting} onClick={() => void exportInvoice("pdf")}>
            <UiIcon name="printer" />Download PDF
          </button>
        </div>
      </footer>
    </dialog>, document.body,
  );
}
