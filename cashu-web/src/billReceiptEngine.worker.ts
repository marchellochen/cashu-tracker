import { createWorker, OEM, PSM } from 'tesseract.js';
import type { Page, Worker as TesseractWorker } from 'tesseract.js';
import type { ReceiptOcrData } from './billReceiptTypes';

export type ReceiptEngineRequest =
  | { type: 'initialize' }
  | { type: 'recognize'; image: Blob; layout: 'column' | 'block' }
  | { type: 'dispose' };

export type ReceiptEngineResponse =
  | { type: 'ready' }
  | { type: 'progress'; progress: number; status: string }
  | { type: 'result'; data: ReceiptOcrData }
  | { type: 'error'; message: string }
  | { type: 'disposed' };

// The coordinator owns Tesseract's child Worker. Terminating this coordinator also
// terminates its child while createWorker is still downloading/initializing models.
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<ReceiptEngineRequest>) => void) | null;
  postMessage: (message: ReceiptEngineResponse) => void;
  close: () => void;
};

let engine: TesseractWorker | undefined;
let initializing: Promise<TesseractWorker> | undefined;
let disposed = false;

function send(message: ReceiptEngineResponse) {
  if (!disposed) scope.postMessage(message);
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function flattenPage(page: Page): ReceiptOcrData {
  const words: ReceiptOcrData['words'] = [];
  for (const block of page.blocks ?? []) {
    for (const paragraph of block.paragraphs ?? []) {
      for (const line of paragraph.lines ?? []) {
        for (const word of line.words ?? []) {
          if (!word.text?.trim() || !word.bbox) continue;
          const { x0, y0, x1, y1 } = word.bbox;
          if (![x0, y0, x1, y1].every(Number.isFinite)) continue;
          words.push({
            text: word.text,
            confidence: Math.max(0, Math.min(100, Number.isFinite(word.confidence) ? word.confidence : 0)),
            bbox: { x0, y0, x1, y1 },
          });
        }
      }
    }
  }
  return {
    text: page.text ?? '',
    confidence: Math.max(0, Math.min(100, Number.isFinite(page.confidence) ? page.confidence : 0)),
    words,
  };
}

async function initialize() {
  if (!initializing) {
    initializing = createWorker(['eng', 'ind'], OEM.LSTM_ONLY, {
      // Keep Tesseract's version-matched worker/core defaults and its IndexedDB model cache.
      logger: message => send({ type: 'progress', status: message.status, progress: message.progress }),
      errorHandler: error => send({ type: 'error', message: errorMessage(error) }),
    }, {
      // Menu names, prices and abbreviations are not prose; avoid dictionary-driven corrections.
      load_system_dawg: '0',
      load_freq_dawg: '0',
    });
  }
  engine = await initializing;
  await engine.setParameters({
    preserve_interword_spaces: '1',
    user_defined_dpi: '300',
  });
  send({ type: 'ready' });
}

scope.onmessage = async ({ data }) => {
  try {
    if (data.type === 'initialize') {
      await initialize();
    } else if (data.type === 'recognize') {
      if (!engine) throw new Error('The receipt reader is not ready.');
      await engine.setParameters({
        tessedit_pageseg_mode: data.layout === 'column' ? PSM.SINGLE_COLUMN : PSM.SINGLE_BLOCK,
      });
      const result = await engine.recognize(data.image, {
        // Tesseract's small-angle deskew; quarter-turn orientation is handled in the photo preview.
        rotateAuto: true,
      }, {
        // In Tesseract.js 6 non-text output is disabled by default.
        text: true,
        blocks: true,
      });
      send({ type: 'result', data: flattenPage(result.data) });
    } else if (data.type === 'dispose') {
      if (engine) await engine.terminate();
      send({ type: 'disposed' });
      disposed = true;
      scope.close();
    }
  } catch (error) {
    send({ type: 'error', message: errorMessage(error) });
  }
};
