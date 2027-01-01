import { enhanceBillReceiptImage, prepareBillReceiptImage } from './billReceiptImage';
import { parseBillReceipt } from './billReceiptParser';
import type { ReceiptEngineRequest, ReceiptEngineResponse } from './billReceiptEngine.worker';
import type { BillReceiptScan, ParsedBillReceipt, ReceiptScanOptions } from './billReceiptTypes';

const SCAN_TIMEOUT_MS = 180_000;

function cancelled() {
  return new DOMException('Receipt scan cancelled.', 'AbortError');
}

type EngineReply = Extract<ReceiptEngineResponse, { type: 'ready' | 'result' | 'disposed' }>;

function createReceiptEngine(signal: AbortSignal, onProgress: (progress: number, status: string) => void) {
  const worker = new Worker(new URL('./billReceiptEngine.worker.ts', import.meta.url), { type: 'module' });
  let pending: { resolve: (reply: EngineReply) => void; reject: (error: Error) => void } | undefined;
  let ended = false;
  let failure: Error | undefined;

  const fail = (error: Error) => {
    if (ended) return;
    failure = error;
    pending?.reject(error);
    pending = undefined;
    ended = true;
    worker.terminate();
    signal.removeEventListener('abort', onAbort);
  };
  const onAbort = () => fail(cancelled());
  signal.addEventListener('abort', onAbort, { once: true });
  if (signal.aborted) onAbort();

  worker.onmessage = ({ data }: MessageEvent<ReceiptEngineResponse>) => {
    if (ended) return;
    if (data.type === 'progress') {
      onProgress(Math.max(0, Math.min(1, data.progress || 0)), data.status);
    } else if (data.type === 'error') {
      fail(new Error(data.message));
    } else {
      pending?.resolve(data);
      pending = undefined;
    }
  };
  worker.onerror = event => {
    event.preventDefault();
    fail(new Error(event.message || 'The receipt reader could not start.'));
  };
  worker.onmessageerror = () => fail(new Error('The receipt reader could not return its result.'));

  return {
    request(command: ReceiptEngineRequest): Promise<EngineReply> {
      if (ended) return Promise.reject(failure ?? cancelled());
      if (pending) return Promise.reject(new Error('A receipt scan is already running.'));
      return new Promise((resolve, reject) => {
        pending = { resolve, reject };
        try { worker.postMessage(command); }
        catch (error) { fail(error instanceof Error ? error : new Error(String(error))); }
      });
    },
    async dispose() {
      signal.removeEventListener('abort', onAbort);
      if (!ended) {
        // Give an initialized engine a chance to release WASM resources gracefully.
        const released = this.request({ type: 'dispose' }).catch(() => undefined);
        let timer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([released, new Promise<void>(resolve => { timer = setTimeout(resolve, 250); })]);
        if (timer) clearTimeout(timer);
      }
      ended = true;
      worker.terminate();
      pending?.reject(cancelled());
      pending = undefined;
    },
  };
}

function totalsQuality(receipt: ParsedBillReceipt) {
  const valid = receipt.items.filter(item => item.lineTotal !== null && item.lineTotal > 0);
  const sum = valid.reduce((total, item) => total + (item.lineTotal ?? 0), 0);
  const charges = receipt.charges.reduce((total, charge) => total + (charge.amount ?? 0), 0);
  const differences: number[] = [];
  if (receipt.subtotal !== null) differences.push(Math.abs(sum - receipt.subtotal));
  if (receipt.total !== null) differences.push(Math.abs(sum + charges - receipt.total));
  const difference = differences.length ? Math.max(...differences) : null;
  const missingAmounts = receipt.items.length - valid.length;
  const missingCharges = receipt.charges.filter(charge => charge.amount === null).length;
  // Receipts are whole rupiah. Allow only a tiny amount for explicitly printed rounding.
  const reconciled = difference !== null && difference <= 2 && missingAmounts === 0 && missingCharges === 0;
  return { valid, reconciled, difference, missingAmounts, missingCharges };
}

function qualityScore(receipt: ParsedBillReceipt) {
  const quality = totalsQuality(receipt);
  if (!quality.valid.length) return -100 + receipt.items.length;
  const averageConfidence = quality.valid.reduce((sum, item) => sum + item.confidence, 0) / quality.valid.length;
  const reviewed = receipt.items.filter(item => item.needsReview).length;
  // Reconciled line totals matter more than a larger collection of guessed rows.
  return (quality.reconciled ? 80 : 0)
    + Math.min(quality.valid.length, 30) * 3
    + averageConfidence * 0.2
    + receipt.confidence * 0.1
    - quality.missingAmounts * 8
    - quality.missingCharges * 5
    - reviewed * 1.5
    - (quality.difference !== null && !quality.reconciled ? 12 : 0)
    - receipt.warnings.length;
}

function needsAnotherPass(receipt: ParsedBillReceipt) {
  const quality = totalsQuality(receipt);
  return quality.valid.length === 0
    || quality.missingAmounts > 0
    || quality.missingCharges > 0
    || receipt.confidence < 78
    || receipt.items.some(item => item.confidence < 75)
    || (quality.difference !== null && !quality.reconciled);
}

function sameItemAmounts(first: ParsedBillReceipt, second: ParsedBillReceipt) {
  const amounts = (receipt: ParsedBillReceipt) => receipt.items.map(item => item.lineTotal).sort((a, b) => (a ?? -1) - (b ?? -1));
  const firstAmounts = amounts(first);
  const secondAmounts = amounts(second);
  return firstAmounts.length === secondAmounts.length && firstAmounts.every((value, index) => value === secondAmounts[index]);
}

function readableError(error: unknown, initialized: boolean) {
  const message = error instanceof Error ? error.message : String(error);
  if (!initialized || /fetch|network|importscripts|traineddata|loading.*core|failed to load|worker script/i.test(message)) {
    return new Error('The receipt reader could not download or start its language files. Check your connection, allow cdn.jsdelivr.net, then try again.');
  }
  if (/memory|out of bounds|allocation|wasm/i.test(message)) {
    return new Error('This photo needs more memory than your browser has available. Crop to the receipt or use a smaller image, then try again.');
  }
  return new Error('The receipt could not be read. Try a sharper, upright photo with the full receipt visible.');
}

/** Scan locally; nothing is added to the bill until the caller's review/import step. */
export async function scanBillReceipt(file: File, options: ReceiptScanOptions = {}): Promise<BillReceiptScan> {
  if (options.signal?.aborted) throw cancelled();
  const controller = new AbortController();
  const cancel = () => controller.abort();
  options.signal?.addEventListener('abort', cancel, { once: true });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, SCAN_TIMEOUT_MS);
  const signal = controller.signal;
  let engine: ReturnType<typeof createReceiptEngine> | undefined;
  let phase: 'prepare' | 'load' | 'first' | 'second' = 'prepare';
  let initialized = false;
  let lastProgress = 0;
  const progress = (value: number, message: string) => {
    if (signal.aborted) return;
    lastProgress = Math.max(lastProgress, Math.min(1, value));
    options.onProgress?.(lastProgress, message);
  };

  try {
    progress(0.02, 'Preparing receipt…');
    const prepared = await prepareBillReceiptImage(file, options.rotation ?? 0, options.crop, signal);
    if (signal.aborted) throw cancelled();
    phase = 'load';
    progress(0.1, 'Loading English and Indonesian reader…');
    engine = createReceiptEngine(signal, (value, status) => {
      if (phase === 'load') {
        const stage = /initializ/i.test(status) ? 0.27 : /language/i.test(status) ? 0.19 : 0.11;
        progress(stage + value * 0.06, /language/i.test(status) ? 'Loading language files…' : 'Starting receipt reader…');
      } else if (/recognizing text/i.test(status)) {
        progress(phase === 'second' ? 0.76 + value * 0.2 : 0.34 + value * 0.4,
          phase === 'second' ? 'Checking unclear text with another pass…' : 'Reading items and prices…');
      }
    });
    await engine.request({ type: 'initialize' });
    initialized = true;
    phase = 'first';
    progress(0.34, 'Reading items and prices…');
    const firstReply = await engine.request({ type: 'recognize', image: prepared.image, layout: 'column' });
    if (firstReply.type !== 'result') throw new Error('The receipt reader returned an incomplete result.');
    let selected = parseBillReceipt(firstReply.data);
    let passCount = 1;
    if (needsAnotherPass(selected)) {
      phase = 'second';
      progress(0.75, 'Improving contrast for unclear text…');
      try {
        const enhanced = await enhanceBillReceiptImage(prepared.image, signal);
        const secondReply = await engine.request({ type: 'recognize', image: enhanced, layout: 'block' });
        if (secondReply.type !== 'result') throw new Error('The receipt reader returned an incomplete result.');
        const alternative = parseBillReceipt(secondReply.data);
        passCount = 2;
        const original = selected;
        if (qualityScore(alternative) > qualityScore(selected)) selected = alternative;
        // Selecting a whole pass prevents duplicate rows. Disagreements remain visible in review.
        if (!sameItemAmounts(original, alternative) && !totalsQuality(selected).reconciled) {
          selected.warnings = [...new Set([...selected.warnings, 'The two readings disagreed on some items or prices. Compare every row with the receipt before importing.'])];
        }
      } catch (error) {
        if (signal.aborted) throw error;
        // A failed optional pass should not discard a usable first reading.
        selected.warnings = [...new Set([...selected.warnings, 'The extra reading could not finish. Check the extracted items carefully against the receipt.'])];
      }
    }
    if (signal.aborted) throw cancelled();
    progress(1, 'Ready to review');
    return { receipt: selected, preview: prepared.preview, passCount };
  } catch (error) {
    if (timedOut) throw new Error('Reading took too long. Check your connection, crop to the receipt, and try again.');
    if (signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) throw cancelled();
    // Keep precise image-validation feedback; translate opaque OCR/CDN failures for the user.
    if (phase === 'prepare') throw error;
    throw readableError(error, initialized);
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', cancel);
    await engine?.dispose();
  }
}
