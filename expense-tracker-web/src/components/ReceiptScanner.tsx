import { useEffect, useRef, useState } from "react";
import { createWorker } from "tesseract.js";

import { preprocessImage } from "../imagePreprocess";
import { parseReceipt, type ParsedReceipt } from "../receiptParser";

interface ReceiptScannerProps {
  onScanned: (result: ParsedReceipt) => void;
}

export default function ReceiptScanner({ onScanned }: ReceiptScannerProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [progress, setProgress] = useState(0);

  const [status, setStatus] = useState("");

  const [scanning, setScanning] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const [rawText, setRawText] = useState("");

  const inputRef = useRef<HTMLInputElement>(null);

  // Free the preview image URL when it changes or the component goes away
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  async function handleFile(file: File) {
    setError(null);

    setRawText("");

    setProgress(0);

    setScanning(true);

    setStatus("Preparing image...");

    setPreviewUrl(URL.createObjectURL(file));

    // The worker downloads its language data the first time, so it needs internet
    const worker = await createWorker("eng", 1, {
      logger: (message) => {
        setStatus(message.status);

        if (message.status === "recognizing text") {
          setProgress(Math.round(message.progress * 100));
        }
      },
    }).catch(() => null);

    if (!worker) {
      setError(
        "Could not start the text scanner. Check your internet connection (it downloads language data on first use) and try again.",
      );

      setScanning(false);

      return;
    }

    try {
      const prepared = await preprocessImage(file);

      const result = await worker.recognize(prepared);

      const text = result.data.text;

      setRawText(text);

      const parsed = parseReceipt(text);

      if (parsed.amount === null && parsed.date === null) {
        setError(
          "The scan finished but no total or date was found. Try a clearer, well-lit photo, or fill the form in by hand.",
        );
      }

      onScanned(parsed);
    } catch {
      setError("Scanning failed. Try a different image.");
    } finally {
      await worker.terminate();

      setScanning(false);

      setStatus("");

      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  }

  return (
    <div className="scanner">
      <label className="scanner-button">
        {scanning ? "Scanning..." : "Scan a receipt"}

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          capture="environment"
          disabled={scanning}
          className="visually-hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];

            if (file) {
              void handleFile(file);
            }
          }}
        />
      </label>

      <p className="hint">
        Upload a photo of a receipt. The total, date and store name are read
        in your browser and filled into the form for you to check.
      </p>

      {previewUrl && <img className="scanner-preview" src={previewUrl} alt="Receipt preview" />}

      {scanning && (
        <div className="progress">
          <div className="progress-bar" style={{ width: `${progress}%` }} />

          <span>
            {status} {progress > 0 ? `${progress}%` : ""}
          </span>
        </div>
      )}

      {error && <p className="error">{error}</p>}

      {rawText && (
        <details>
          <summary>Show the text that was read</summary>

          <pre className="raw-text">{rawText}</pre>
        </details>
      )}
    </div>
  );
}
