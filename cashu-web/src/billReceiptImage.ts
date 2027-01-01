import type { ReceiptCrop } from './billReceiptTypes';

export const MAX_RECEIPT_BYTES = 12 * 1024 * 1024;
const MAX_SOURCE_PIXELS = 40_000_000;
const MAX_SOURCE_EDGE = 20_000;
const MAX_OCR_PIXELS = 6_000_000;
const MAX_OCR_EDGE = 7_000;
const BORDER = 18;

type DecodedImage = {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
};

export interface PreparedBillReceiptImage {
  image: Blob;
  preview: Blob;
  width: number;
  height: number;
}

function abortIfNeeded(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException('Receipt scan cancelled.', 'AbortError');
}

function checkDimensions(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 32 || height < 32) {
    throw new Error('This image is too small to read. Choose a clear photo of the receipt.');
  }
  if (width * height > MAX_SOURCE_PIXELS || Math.max(width, height) > MAX_SOURCE_EDGE) {
    throw new Error('This photo is very large. Resize it to 40 megapixels or less, then try again.');
  }
}

/** Inspect dimensions before decoding, so a tiny compressed file cannot allocate an enormous canvas. */
async function inspectImage(file: File, signal?: AbortSignal) {
  abortIfNeeded(signal);
  if (!file.size) throw new Error('This image is empty. Choose another receipt photo.');
  if (file.size > MAX_RECEIPT_BYTES) throw new Error('Choose an image smaller than 12 MB.');
  // The upload cap bounds this read. JPEG dimensions may follow a large EXIF block.
  const bytes = new Uint8Array(await file.arrayBuffer());
  abortIfNeeded(signal);
  const view = new DataView(bytes.buffer);
  let dimensions: { width: number; height: number } | undefined;
  const isPng = bytes.length >= 24 && bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78
    && bytes[3] === 71 && bytes[4] === 13 && bytes[5] === 10 && bytes[6] === 26 && bytes[7] === 10;
  const isJpeg = bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8;
  const isWebp = bytes.length >= 30 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF'
    && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';

  if (isPng) {
    dimensions = { width: view.getUint32(16), height: view.getUint32(20) };
  } else if (isJpeg) {
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      while (bytes[offset] === 0xff) offset += 1;
      const marker = bytes[offset++];
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
      if (offset + 2 > bytes.length) break;
      const length = view.getUint16(offset);
      if (length < 2 || offset + length > bytes.length) break;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)
        && length >= 7) {
        dimensions = { height: view.getUint16(offset + 3), width: view.getUint16(offset + 5) };
        break;
      }
      offset += length;
    }
  } else if (isWebp) {
    const kind = String.fromCharCode(...bytes.slice(12, 16));
    if (kind === 'VP8X') {
      dimensions = {
        width: 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16),
        height: 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16),
      };
    } else if (kind === 'VP8 ' && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
      dimensions = { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
    } else if (kind === 'VP8L' && bytes[20] === 0x2f) {
      const bits = view.getUint32(21, true);
      dimensions = { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
  } else {
    throw new Error('Choose a JPG, PNG, or WebP image. Convert HEIC photos or PDFs to an image first.');
  }
  if (!dimensions) throw new Error('This image has an unreadable header. Save it as a new JPG or PNG and try again.');
  checkDimensions(dimensions.width, dimensions.height);
}

async function decodeImage(file: Blob, signal?: AbortSignal): Promise<DecodedImage> {
  abortIfNeeded(signal);
  // createImageBitmap respects a phone photo's EXIF orientation before the manual rotation/crop.
  if (typeof createImageBitmap === 'function') {
    let bitmap: ImageBitmap | undefined;
    try {
      bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      abortIfNeeded(signal);
      checkDimensions(bitmap.width, bitmap.height);
      const result = bitmap;
      return { source: result, width: result.width, height: result.height, close: () => result.close() };
    } catch (error) {
      bitmap?.close();
      if (signal?.aborted || (error instanceof Error && error.message.startsWith('This '))) throw error;
      // Older browsers occasionally support an image in <img> but not createImageBitmap.
    }
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.decoding = 'async';
  try {
    await new Promise<void>((resolve, reject) => {
      const clean = () => {
        signal?.removeEventListener('abort', onAbort);
        image.onload = null;
        image.onerror = null;
      };
      const onAbort = () => { clean(); image.src = ''; reject(new DOMException('Receipt scan cancelled.', 'AbortError')); };
      image.onload = () => { clean(); resolve(); };
      image.onerror = () => { clean(); reject(new Error('This image could not be opened. Try a different photo.')); };
      signal?.addEventListener('abort', onAbort, { once: true });
      image.src = url;
      if (signal?.aborted) onAbort();
    });
    abortIfNeeded(signal);
    checkDimensions(image.naturalWidth, image.naturalHeight);
    return {
      source: image, width: image.naturalWidth, height: image.naturalHeight,
      close: () => { image.src = ''; URL.revokeObjectURL(url); },
    };
  } catch (error) {
    image.src = '';
    URL.revokeObjectURL(url);
    throw error;
  }
}

function canvasBlob(canvas: HTMLCanvasElement, type = 'image/png', quality?: number) {
  return new Promise<Blob>((resolve, reject) => {
    let settled = false;
    const finish = (blob: Blob) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(blob);
    };
    const fallback = () => {
      if (settled) return;
      try {
        // Some browsers defer toBlob while the page is busy. These canvases are
        // size-limited, so a synchronous fallback avoids an indefinite spinner.
        const url = canvas.toDataURL(type, quality);
        const comma = url.indexOf(',');
        if (comma < 0 || !url.slice(0, comma).includes(';base64')) throw new Error('Image encoding failed.');
        const binary = atob(url.slice(comma + 1));
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
        finish(new Blob([bytes], { type: url.slice(5, url.indexOf(';')) }));
      } catch {
        settled = true;
        if (timer) clearTimeout(timer);
        reject(new Error('Could not prepare this image. Try a smaller photo.'));
      }
    };
    const timer = setTimeout(fallback, 1500);
    // Preview JPEGs are small and bounded. Encoding them directly also avoids
    // browsers delaying the preview callback after a modal has been reopened.
    if (type === 'image/jpeg') {
      fallback();
      return;
    }
    try {
      canvas.toBlob(blob => blob ? finish(blob) : fallback(), type, quality);
    } catch {
      fallback();
    }
  });
}

function normalizedRotation(rotation: number) {
  if (!Number.isFinite(rotation) || rotation % 90 !== 0) throw new Error('Rotate the receipt in 90° steps.');
  return ((rotation % 360) + 360) % 360;
}

function drawReceipt(image: DecodedImage, rotation: number, crop?: ReceiptCrop, previewOnly = false) {
  const angle = normalizedRotation(rotation);
  const rotatedWidth = angle % 180 === 0 ? image.width : image.height;
  const rotatedHeight = angle % 180 === 0 ? image.height : image.width;
  const selection = crop ?? { x: 0, y: 0, width: 1, height: 1 };
  if (![selection.x, selection.y, selection.width, selection.height].every(Number.isFinite)
    || selection.x < 0 || selection.y < 0 || selection.width <= 0 || selection.height <= 0
    || selection.x + selection.width > 1.00001 || selection.y + selection.height > 1.00001) {
    throw new Error('Select a crop inside the receipt image.');
  }
  const cropWidth = Math.min(selection.width, 1 - selection.x) * rotatedWidth;
  const cropHeight = Math.min(selection.height, 1 - selection.y) * rotatedHeight;
  if (cropWidth < 32 || cropHeight < 32) throw new Error('This crop is too small. Include the full receipt text.');
  const limitPixels = previewOnly ? 2_500_000 : MAX_OCR_PIXELS;
  const limitEdge = previewOnly ? 4_096 : MAX_OCR_EDGE;
  const border = previewOnly ? 0 : BORDER;
  const area = cropWidth * cropHeight;
  const perimeter = 2 * border * (cropWidth + cropHeight);
  const pixelScale = (-perimeter + Math.sqrt(perimeter * perimeter + 4 * area * (limitPixels - 4 * border * border))) / (2 * area);
  const scale = Math.min(
    previewOnly ? 1 : 2,
    (previewOnly ? 1200 : 1600) / cropWidth,
    pixelScale,
    (limitEdge - border * 2) / cropWidth,
    (limitEdge - border * 2) / cropHeight,
  );
  const width = Math.max(1, Math.floor(cropWidth * scale));
  const height = Math.max(1, Math.floor(cropHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width + border * 2;
  canvas.height = height + border * 2;
  const context = canvas.getContext('2d', { willReadFrequently: !previewOnly });
  if (!context) throw new Error('Your browser could not prepare this photo. Try a different browser.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.save();
  context.beginPath();
  context.rect(border, border, width, height);
  context.clip();
  context.translate(border - selection.x * rotatedWidth * scale, border - selection.y * rotatedHeight * scale);
  context.scale(scale, scale);
  if (angle === 90) context.translate(image.height, 0);
  else if (angle === 180) context.translate(image.width, image.height);
  else if (angle === 270) context.translate(0, image.width);
  context.rotate(angle * Math.PI / 180);
  context.drawImage(image.source, 0, 0);
  context.restore();
  return { canvas, context };
}

/** Rotated, uncropped preview. Crop coordinates in the dialog refer to this image. */
export async function createReceiptPreview(file: File, rotation = 0, signal?: AbortSignal): Promise<Blob> {
  await inspectImage(file, signal);
  const image = await decodeImage(file, signal);
  let canvas: HTMLCanvasElement | undefined;
  try {
    ({ canvas } = drawReceipt(image, rotation, undefined, true));
    image.close();
    const preview = await canvasBlob(canvas, 'image/jpeg', 0.94);
    abortIfNeeded(signal);
    return preview;
  } finally {
    image.close();
    if (canvas) { canvas.width = 1; canvas.height = 1; }
  }
}

/** Preserve antialiased small characters; a single hard black/white threshold is deliberately avoided. */
export async function prepareBillReceiptImage(file: File, rotation = 0, crop?: ReceiptCrop, signal?: AbortSignal): Promise<PreparedBillReceiptImage> {
  await inspectImage(file, signal);
  const image = await decodeImage(file, signal);
  let canvas: HTMLCanvasElement | undefined;
  try {
    const drawn = drawReceipt(image, rotation, crop);
    image.close();
    canvas = drawn.canvas;
    const { context } = drawn;
    const preview = await canvasBlob(canvas, 'image/jpeg', 0.94);
    abortIfNeeded(signal);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const histogram = new Uint32Array(256);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const gray = Math.round(pixels.data[i] * 0.299 + pixels.data[i + 1] * 0.587 + pixels.data[i + 2] * 0.114);
      pixels.data[i] = gray;
      histogram[gray] += 1;
    }
    const count = pixels.data.length / 4;
    let low = 0;
    let high = 255;
    let cumulative = 0;
    for (let value = 0; value < 256; value += 1) {
      cumulative += histogram[value];
      if (cumulative < count * 0.005) low = value;
      if (cumulative >= count * 0.995) { high = value; break; }
    }
    // Capping contrast keeps faded thermal-paper strokes from being crushed.
    const gain = Math.min(1.65, 255 / Math.max(80, high - low));
    for (let i = 0; i < pixels.data.length; i += 4) {
      const gray = pixels.data[i];
      const stretched = Math.max(0, Math.min(255, (gray - low) * gain));
      const value = Math.round(gray * 0.3 + stretched * 0.7);
      pixels.data[i] = value;
      pixels.data[i + 1] = value;
      pixels.data[i + 2] = value;
      pixels.data[i + 3] = 255;
    }
    context.putImageData(pixels, 0, 0);
    abortIfNeeded(signal);
    const prepared = await canvasBlob(canvas);
    abortIfNeeded(signal);
    return { image: prepared, preview, width: canvas.width, height: canvas.height };
  } finally {
    image.close();
    if (canvas) { canvas.width = 1; canvas.height = 1; }
  }
}

/** Extra pass only: normalize uneven paper lighting without discarding grayscale detail. */
export async function enhanceBillReceiptImage(blob: Blob, signal?: AbortSignal): Promise<Blob> {
  const image = await decodeImage(blob, signal);
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  try {
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Could not enhance this receipt image.');
    context.drawImage(image.source, 0, 0);
    image.close();
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const width = canvas.width;
    const height = canvas.height;
    const stride = width + 1;
    // At the six-megapixel processing cap, all sums fit safely within Uint32.
    const integral = new Uint32Array(stride * (height + 1));
    for (let y = 0; y < height; y += 1) {
      let rowSum = 0;
      for (let x = 0; x < width; x += 1) {
        rowSum += pixels.data[(y * width + x) * 4];
        integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1] + rowSum;
      }
    }
    const radius = Math.max(16, Math.round(width / 45));
    for (let y = 0; y < height; y += 1) {
      const top = Math.max(0, y - radius);
      const bottom = Math.min(height, y + radius + 1);
      for (let x = 0; x < width; x += 1) {
        const left = Math.max(0, x - radius);
        const right = Math.min(width, x + radius + 1);
        const average = (integral[bottom * stride + right] - integral[top * stride + right]
          - integral[bottom * stride + left] + integral[top * stride + left]) / ((bottom - top) * (right - left));
        const index = (y * width + x) * 4;
        const normalized = pixels.data[index] * 248 / Math.max(160, average);
        const value = Math.max(0, Math.min(255, Math.round((normalized - 128) * 1.12 + 128)));
        pixels.data[index] = value;
        pixels.data[index + 1] = value;
        pixels.data[index + 2] = value;
      }
      // Yield in strips so Cancel remains responsive on lower-powered devices.
      if (y % 128 === 0) {
        await new Promise<void>(resolve => setTimeout(resolve, 0));
        abortIfNeeded(signal);
      }
    }
    context.putImageData(pixels, 0, 0);
    const enhanced = await canvasBlob(canvas);
    abortIfNeeded(signal);
    return enhanced;
  } finally {
    image.close();
    canvas.width = 1;
    canvas.height = 1;
  }
}
