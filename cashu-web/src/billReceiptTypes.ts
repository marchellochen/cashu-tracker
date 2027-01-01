/** OCR data stays separate from the bill until the user reviews and imports it. */
export interface ReceiptBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface ReceiptWord {
  text: string;
  confidence: number;
  bbox: ReceiptBox;
}

export interface ReceiptOcrData {
  text: string;
  confidence: number;
  words: ReceiptWord[];
}

export interface ScannedBillItem {
  key: string;
  name: string;
  quantity: number;
  /** Total for this entire receipt row, never the unit price. */
  lineTotal: number | null;
  unitPrice: number | null;
  confidence: number;
  sourceText: string;
  needsReview: boolean;
}

export interface ScannedBillCharge {
  key: string;
  label: string;
  amount: number | null;
  confidence: number;
  sourceText: string;
  needsReview: boolean;
}

export interface ParsedBillReceipt {
  merchant: string | null;
  date: string | null;
  items: ScannedBillItem[];
  charges: ScannedBillCharge[];
  subtotal: number | null;
  total: number | null;
  warnings: string[];
  unparsedLines: string[];
  rawText: string;
  confidence: number;
}

/** Crop is normalized to the rotated image, with values between 0 and 1. */
export interface ReceiptCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ReceiptScanOptions {
  signal?: AbortSignal;
  rotation?: number;
  crop?: ReceiptCrop;
  onProgress?: (progress: number, message: string) => void;
}

export interface BillReceiptScan {
  receipt: ParsedBillReceipt;
  preview: Blob;
  passCount: number;
}
