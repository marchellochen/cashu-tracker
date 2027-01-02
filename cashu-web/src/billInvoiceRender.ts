import type { InvoiceModel } from "./billInvoice";
import { invoiceMoney } from "./billInvoice";
import sansRegularUrl from "./assets/invoice/ibm-plex-sans-latin-400-normal.woff2?url";
import sansMediumUrl from "./assets/invoice/ibm-plex-sans-latin-500-normal.woff2?url";
import displayUrl from "./assets/invoice/fraunces-latin-400-normal.woff2?url";
import logoUrl from "./assets/invoice/cashu-logo.svg?url";

interface RenderOptions { signal?: AbortSignal }
type Draw =
  | { kind: "text"; text: string; x: number; y: number; font: string; color: string; align?: CanvasTextAlign }
  | { kind: "line"; x: number; y: number; width: number; color: string; dashed?: boolean }
  | { kind: "rect"; x: number; y: number; width: number; height: number; color: string }
  | { kind: "logo"; x: number; y: number; width: number; height: number };
interface Block {
  height: number;
  draws: Draw[];
  keepWithNext?: boolean;
  personName?: string;
  personHeading?: boolean;
}
interface PagePlan { blocks: Block[]; heading: Block | null; height: number }
interface Assets { logo: HTMLImageElement | null }

export interface PreparedInvoice {
  model: InvoiceModel;
  preview: Blob;
  previewIsFirstPage: boolean;
  pageCount: number;
  pngAvailable: boolean;
  /** Logical receipt size; PNG files are rendered at twice these dimensions. */
  width: number;
  height: number;
  blocks: Block[];
  pages: PagePlan[];
  assets: Assets;
}

const WIDTH = 560;
const PADDING = 40;
const INNER = WIDTH - PADDING * 2;
const FRAME_SIDE = 32;
const FRAME_TOP = 56;
const FRAME_BOTTOM = 32;
const EXPORT_WIDTH = WIDTH + FRAME_SIDE * 2;
const FRAME_HEIGHT = FRAME_TOP + FRAME_BOTTOM;
const SCALE = 2;
const MAX_PNG_PIXELS = 8_000_000;
const MAX_PNG_EDGE = 16_384;
const MAX_PAGE_HEIGHT = 1440;
const FOOTER_HEIGHT = 82;
const FOREST = "#2f4a3a";
const PAPER = "#fbf7ef";
const PAPER_EDGE = "#c4b8a5";
const CASHEW = "#f5e6d3";
const INK = "#233b2d";
const MUTED = "#58695b";
const LINE = "#b4bdad";
const UI = '"Cashu Invoice Sans", Arial, sans-serif';
const DISPLAY = '"Cashu Invoice Display", Georgia, serif';
const font = (size: number, medium = false) => `${medium ? 500 : 400} ${size}px ${UI}`;
const display = (size: number) => `400 ${size}px ${DISPLAY}`;
let assetPromise: Promise<Assets> | null = null;

function aborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("Invoice creation cancelled.", "AbortError");
}

function withAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  aborted(signal);
  return new Promise((resolve, reject) => {
    const stop = () => { signal.removeEventListener("abort", stop); reject(new DOMException("Invoice creation cancelled.", "AbortError")); };
    signal.addEventListener("abort", stop, { once: true });
    promise.then((value) => { signal.removeEventListener("abort", stop); resolve(value); },
      (error: unknown) => { signal.removeEventListener("abort", stop); reject(error); });
  });
}

function timeout<T>(promise: Promise<T>, milliseconds: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(fallback), milliseconds);
    promise.then((value) => { window.clearTimeout(timer); resolve(value); }, () => { window.clearTimeout(timer); resolve(fallback); });
  });
}

function loadAssets(): Promise<Assets> {
  if (!assetPromise) {
    assetPromise = (async () => {
      const fonts = [
        ["Cashu Invoice Sans", sansRegularUrl, "400"],
        ["Cashu Invoice Sans", sansMediumUrl, "500"],
        ["Cashu Invoice Display", displayUrl, "400"],
      ].map(async ([family, url, weight]) => {
        if (typeof FontFace === "undefined") return;
        return new FontFace(family, `url("${url}")`, { weight, style: "normal" }).load();
      });
      const logo = new Promise<HTMLImageElement | null>((resolve) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = logoUrl;
      });
      const [readyFonts, readyLogo] = await Promise.all([
        timeout(Promise.allSettled(fonts), 7000, []),
        timeout(logo, 7000, null),
      ]);
      // A timed-out font must not appear later and invalidate this receipt's measured layout.
      for (const result of readyFonts) {
        if (result.status === "fulfilled" && result.value) document.fonts.add(result.value);
      }
      return { logo: readyLogo };
    })();
  }
  return assetPromise;
}

function text(textValue: string, x: number, y: number, typeface = font(17), color = INK, align?: CanvasTextAlign): Draw {
  return { kind: "text", text: textValue, x, y, font: typeface, color, align };
}

function line(y: number, dashed = false): Draw {
  return { kind: "line", x: PADDING, y, width: INNER, color: LINE, dashed };
}

function wrap(context: CanvasRenderingContext2D, value: string, maxWidth: number, typeface: string): string[] {
  context.font = typeface;
  const result: string[] = [];
  let current = "";
  const graphemes = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
  for (const word of value.split(/\s+/).filter(Boolean)) {
    const candidate = current ? `${current} ${word}` : word;
    if (context.measureText(candidate).width <= maxWidth) { current = candidate; continue; }
    if (current) { result.push(current); current = ""; }
    if (context.measureText(word).width <= maxWidth) { current = word; continue; }
    const letters = graphemes ? Array.from(graphemes.segment(word), (part) => part.segment) : Array.from(word);
    for (const letter of letters) {
      if (current && context.measureText(current + letter).width > maxWidth) { result.push(current); current = ""; }
      current += letter;
    }
  }
  if (current || !result.length) result.push(current);
  return result;
}

function row(context: CanvasRenderingContext2D, label: string, value: number, options: {
  sharedBy?: number; personName?: string; small?: boolean;
} = {}): Block {
  const amountFont = font(options.small ? 17 : 18, true);
  context.font = amountFont;
  const price = invoiceMoney(value);
  const amountWidth = context.measureText(price).width;
  const labelFont = font(options.small ? 16 : 17);
  const labelLines = wrap(context, label, INNER - amountWidth - 24, labelFont);
  const draws = labelLines.map((labelLine, index) => text(labelLine, PADDING, index * 24, labelFont, options.small ? MUTED : INK));
  draws.push(text(price, WIDTH - PADDING, 0, amountFont, options.small ? MUTED : INK, "right"));
  let height = labelLines.length * 24;
  if ((options.sharedBy ?? 1) > 1) {
    draws.push(text(`Shared by ${options.sharedBy} · this person’s portion`, PADDING, height + 1, font(13), MUTED));
    height += 23;
  }
  return { height: height + (options.small ? 7 : 12), draws, personName: options.personName };
}

function layout(model: InvoiceModel, context: CanvasRenderingContext2D): Block[] {
  const blocks: Block[] = [];
  const header: Draw[] = [
    text("cashu", WIDTH / 2, 38, display(46), FOREST, "center"),
    text("SPLIT BILL RECEIPT", WIDTH / 2, 111, font(12, true), MUTED, "center"),
  ];
  const titleLines = wrap(context, model.title, INNER, display(30));
  titleLines.forEach((value, index) => header.push(text(value, WIDTH / 2, 143 + index * 38, display(30), FOREST, "center")));
  let y = 143 + titleLines.length * 38 + 14;
  const metadata = [model.dateLabel, model.referenceLabel].filter(Boolean).join("  ·  ");
  if (metadata) {
    wrap(context, metadata, INNER, font(15)).forEach((value) => { header.push(text(value, WIDTH / 2, y, font(15), MUTED, "center")); y += 23; });
  }
  header.push(line(y + 20, true));
  blocks.push({ height: y + 45, draws: header, keepWithNext: true });
  blocks.push(row(context, "Subtotal", model.subtotal));
  model.chargeSummary.forEach((charge) => blocks.push(row(context, charge.label, charge.amount, { small: true })));

  const totalDraws: Draw[] = [
    { kind: "rect", x: PADDING, y: 8, width: INNER, height: 112, color: FOREST },
    text("BILL TOTAL", PADDING + 22, 28, font(12, true), CASHEW),
    text(invoiceMoney(model.total), PADDING + 22, 53, display(34), PAPER),
    text(`${model.people.length} people`, WIDTH - PADDING - 22, 93, font(13), CASHEW, "right"),
  ];
  y = 139;
  if (model.payerName) {
    wrap(context, `Paid by ${model.payerName}`, INNER, font(15, true)).forEach((value) => {
      totalDraws.push(text(value, WIDTH / 2, y, font(15, true), FOREST, "center")); y += 22;
    });
  }
  totalDraws.push(line(y + 22, true));
  blocks.push({ height: y + 51, draws: totalDraws });
  blocks.push({ height: 68, keepWithNext: true, draws: [
    text("EVERYONE’S SHARE", PADDING, 0, font(13, true), FOREST),
    text("Items and fees below are each person’s portion.", PADDING, 25, font(14), MUTED),
  ] });

  model.people.forEach((person, index) => {
    const headingFont = display(25);
    const nameLines = wrap(context, person.name, INNER, headingFont);
    const heading: Draw[] = nameLines.map((value, lineIndex) => text(value, PADDING, lineIndex * 32, headingFont, FOREST));
    let headingHeight = nameLines.length * 32 + 14;
    if (person.isPayer) {
      heading.push(text("PAID THE BILL", PADDING, headingHeight - 3, font(11, true), MUTED));
      headingHeight += 24;
    }
    blocks.push({ height: headingHeight, draws: heading, keepWithNext: true, personName: person.name, personHeading: true });
    if (!person.items.length) blocks.push({ height: 34, draws: [text("No items assigned", PADDING, 0, font(15), MUTED)], personName: person.name });
    person.items.forEach((item) => blocks.push(row(context, item.name, item.amount, { sharedBy: item.sharedBy, personName: person.name })));
    if (person.charges.length) {
      blocks.push({ height: 16, draws: [line(1)], keepWithNext: true, personName: person.name });
      person.charges.forEach((charge) => blocks.push(row(context, charge.label, charge.amount, { small: true, personName: person.name })));
    }
    const noteLines = wrap(context, person.paymentNote, INNER - 28, font(14));
    const personTotal: Draw[] = [
      { kind: "rect", x: PADDING, y: 7, width: INNER, height: 55, color: CASHEW },
      text("Their share", PADDING + 14, 25, font(16, true), FOREST),
      text(invoiceMoney(person.total), WIDTH - PADDING - 14, 23, font(20, true), FOREST, "right"),
      ...noteLines.map((value, noteIndex) => text(value, PADDING + 14, 75 + noteIndex * 21, font(14), MUTED)),
    ];
    const personHeight = 75 + noteLines.length * 21 + 26;
    if (index !== model.people.length - 1) personTotal.push(line(personHeight - 3, true));
    blocks.push({ height: personHeight + 23, draws: personTotal, personName: person.name });
  });
  return blocks;
}

function continuation(model: InvoiceModel, next: Block, context: CanvasRenderingContext2D): Block {
  const draws: Draw[] = [text("cashu", PADDING, 27, display(29), FOREST),
    text("RECEIPT CONTINUED", WIDTH - PADDING - 72, 39, font(11, true), MUTED, "right")];
  let y = 75;
  wrap(context, model.title, INNER, font(16, true)).forEach((value) => { draws.push(text(value, PADDING, y, font(16, true), FOREST)); y += 23; });
  if (next.personName && !next.personHeading) {
    wrap(context, `${next.personName} · continued`, INNER, font(15)).forEach((value) => { draws.push(text(value, PADDING, y, font(15), MUTED)); y += 22; });
  }
  draws.push(line(y + 10, true));
  return { draws, height: y + 32 };
}

function paginate(model: InvoiceModel, blocks: Block[], context: CanvasRenderingContext2D): PagePlan[] {
  const pages: PagePlan[] = [];
  let page: PagePlan = { blocks: [], heading: null, height: 0 };
  for (let index = 0; index < blocks.length; index++) {
    const block = blocks[index];
    const needed = block.height + (block.keepWithNext ? (blocks[index + 1]?.height ?? 0) : 0);
    if (page.blocks.length && page.height + needed + FOOTER_HEIGHT > MAX_PAGE_HEIGHT) {
      page.height = Math.max(600, page.height + FOOTER_HEIGHT);
      pages.push(page);
      const heading = continuation(model, block, context);
      page = { blocks: [], heading, height: heading.height };
    }
    page.blocks.push(block);
    page.height += block.height;
  }
  page.height = Math.max(600, page.height + FOOTER_HEIGHT);
  pages.push(page);
  return pages;
}

function paint(context: CanvasRenderingContext2D, block: Block, top: number, assets: Assets): void {
  context.save();
  context.translate(0, top);
  context.textBaseline = "top";
  for (const draw of block.draws) {
    if (draw.kind === "text") {
      context.font = draw.font;
      context.fillStyle = draw.color;
      context.textAlign = draw.align ?? "left";
      context.fillText(draw.text, draw.x, draw.y);
    } else if (draw.kind === "rect") {
      context.fillStyle = draw.color;
      context.fillRect(draw.x, draw.y, draw.width, draw.height);
    } else if (draw.kind === "line") {
      context.beginPath();
      context.strokeStyle = draw.color;
      context.lineWidth = 1;
      context.setLineDash(draw.dashed ? [4, 5] : []);
      context.moveTo(draw.x, draw.y);
      context.lineTo(draw.x + draw.width, draw.y);
      context.stroke();
      context.setLineDash([]);
    } else if (assets.logo) {
      context.drawImage(assets.logo, draw.x, draw.y, draw.width, draw.height);
    }
  }
  context.restore();
}

function canvasFor(blocks: Block[], heading: Block | null, height: number, assets: Assets, pageInfo?: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = EXPORT_WIDTH * SCALE;
  canvas.height = Math.ceil((height + FRAME_HEIGHT) * SCALE);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser could not create the invoice image. Try reopening it in another browser.");
  context.scale(SCALE, SCALE);
  // The green wall is part of the exported artwork, not just the preview UI.
  context.fillStyle = FOREST;
  context.fillRect(0, 0, EXPORT_WIDTH, height + FRAME_HEIGHT);
  context.save();
  context.translate(FRAME_SIDE, FRAME_TOP);
  // Keep the paper's own coordinates and text sizes identical in both formats.
  const toothWidth = 20;
  const toothDepth = 14;
  context.beginPath();
  context.moveTo(0, toothDepth);
  for (let x = 0; x < WIDTH; x += toothWidth) {
    context.lineTo(x + toothWidth / 2, 0);
    context.lineTo(Math.min(WIDTH, x + toothWidth), toothDepth);
  }
  context.lineTo(WIDTH, height - toothDepth);
  for (let x = WIDTH; x > 0; x -= toothWidth) {
    context.lineTo(x - toothWidth / 2, height);
    context.lineTo(Math.max(0, x - toothWidth), height - toothDepth);
  }
  context.closePath();
  context.fillStyle = PAPER;
  context.shadowColor = "rgba(10, 27, 17, 0.3)";
  context.shadowBlur = 14;
  context.shadowOffsetY = 7;
  context.fill();
  context.shadowColor = "transparent";
  context.shadowBlur = 0;
  context.shadowOffsetY = 0;
  context.strokeStyle = PAPER_EDGE;
  context.lineWidth = 1;
  context.stroke();
  context.save();
  context.clip();
  let y = 0;
  if (heading) { paint(context, heading, y, assets); y += heading.height; }
  for (const block of blocks) { paint(context, block, y, assets); y += block.height; }
  paint(context, { height: FOOTER_HEIGHT, draws: [
    line(0, true),
    text("Shared with Cashu", WIDTH / 2, 20, font(14, true), FOREST, "center"),
    text(pageInfo ?? "Split bill summary", WIDTH / 2, 42, font(11), MUTED, "center"),
  ] }, height - FOOTER_HEIGHT, assets);
  context.restore();
  context.restore();

  // An uncut, slightly tilted logo bridges the paper and the wall like a sticker.
  // Draw after restoring the paper clip so it can hang over the top-right edge.
  if (assets.logo) {
    context.save();
    context.translate(FRAME_SIDE + WIDTH - 22, FRAME_TOP + 6);
    context.rotate(12 * Math.PI / 180);
    context.shadowColor = "rgba(9, 26, 17, 0.38)";
    context.shadowBlur = 7;
    context.shadowOffsetY = 4;
    const stickerWidth = 64;
    const stickerHeight = stickerWidth * 119 / 88;
    context.drawImage(assets.logo, -stickerWidth / 2, -stickerHeight / 2, stickerWidth, stickerHeight);
    context.restore();
  }
  return canvas;
}

function canvasBlob(canvas: HTMLCanvasElement, signal?: AbortSignal): Promise<Blob> {
  aborted(signal);
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer = 0;
    const finish = (blob: Blob | null, error?: unknown) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", stop);
      if (error) reject(error);
      else if (blob?.size) resolve(blob);
      else reject(new Error("The invoice image could not be created. Try downloading the PDF instead."));
    };
    const stop = () => finish(null, new DOMException("Invoice creation cancelled.", "AbortError"));
    signal?.addEventListener("abort", stop, { once: true });
    // Some browser image encoders delay callbacks in background tabs. Keep the bounded canvas export usable.
    timer = window.setTimeout(() => {
      try {
        aborted(signal);
        const data = canvas.toDataURL("image/png");
        const encoded = data.split(",")[1];
        if (!encoded) throw new Error("The image is too large for this browser. Download the PDF instead.");
        const binary = atob(encoded);
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
        finish(new Blob([bytes], { type: "image/png" }));
      } catch (error) { finish(null, error); }
    }, 1500);
    try { canvas.toBlob((blob) => finish(blob), "image/png"); } catch (error) { finish(null, error); }
  });
}

export async function prepareInvoice(model: InvoiceModel, { signal }: RenderOptions = {}): Promise<PreparedInvoice> {
  aborted(signal);
  const assets = await withAbort(loadAssets(), signal);
  aborted(signal);
  const measuringCanvas = document.createElement("canvas");
  const context = measuringCanvas.getContext("2d");
  if (!context) throw new Error("Your browser could not prepare an invoice. Try another browser.");
  const blocks = layout(model, context);
  const pages = paginate(model, blocks, context);
  const paperHeight = Math.ceil(blocks.reduce((sum, block) => sum + block.height, FOOTER_HEIGHT));
  const height = paperHeight + FRAME_HEIGHT;
  const pngAvailable = EXPORT_WIDTH * SCALE <= MAX_PNG_EDGE && height * SCALE <= MAX_PNG_EDGE
    && EXPORT_WIDTH * height * SCALE * SCALE <= MAX_PNG_PIXELS;
  const canvas = pngAvailable
    ? canvasFor(blocks, null, paperHeight, assets)
    : canvasFor(pages[0].blocks, pages[0].heading, pages[0].height, assets, `Page 1 of ${pages.length}`);
  try {
    const preview = await canvasBlob(canvas, signal);
    return { model, preview, previewIsFirstPage: !pngAvailable, pageCount: pages.length,
      pngAvailable, width: EXPORT_WIDTH, height, blocks, pages, assets };
  } finally { canvas.width = 1; canvas.height = 1; measuringCanvas.width = 1; measuringCanvas.height = 1; }
}

export async function renderInvoicePng(prepared: PreparedInvoice, { signal }: RenderOptions = {}): Promise<Blob> {
  aborted(signal);
  if (!prepared.pngAvailable) throw new Error("This bill is long. Download the PDF to keep every item readable.");
  return prepared.preview;
}

export async function renderInvoicePdf(prepared: PreparedInvoice, { signal }: RenderOptions = {}): Promise<Blob> {
  aborted(signal);
  const { jsPDF } = await withAbort(import("jspdf"), signal);
  aborted(signal);
  // Preserve the original paper's 105 mm width; the green frame adds 12 mm.
  const mmPerPixel = 105 / WIDTH;
  const pageWidth = EXPORT_WIDTH * mmPerPixel;
  const first = prepared.pages[0];
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: [pageWidth, (first.height + FRAME_HEIGHT) * mmPerPixel], compress: true });
  pdf.setProperties({ title: prepared.model.title, subject: "Cashu split bill invoice", author: "Cashu", creator: "Cashu" });
  pdf.setLanguage("en");
  for (let index = 0; index < prepared.pages.length; index++) {
    aborted(signal);
    const page = prepared.pages[index];
    const pageHeight = (page.height + FRAME_HEIGHT) * mmPerPixel;
    if (index) pdf.addPage([pageWidth, pageHeight], "portrait");
    const canvas = canvasFor(page.blocks, page.heading, page.height, prepared.assets, `Page ${index + 1} of ${prepared.pages.length}`);
    try {
      const blob = await canvasBlob(canvas, signal);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      aborted(signal);
      pdf.addImage(bytes, "PNG", 0, 0, pageWidth, pageHeight, undefined, "FAST");
    } finally { canvas.width = 1; canvas.height = 1; }
    // Release the drawing surface between pages, and allow closing a large export.
    await withAbort(new Promise<void>((resolve) => window.setTimeout(resolve, 0)), signal);
  }
  aborted(signal);
  return pdf.output("blob");
}
