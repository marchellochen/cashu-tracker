import { findDate } from "./receiptParser";
import type {
  ParsedBillReceipt,
  ReceiptOcrData,
  ReceiptWord,
  ScannedBillCharge,
  ScannedBillItem,
} from "./billReceiptTypes";

/** A receipt parser, not an accounting authority. Ambiguities remain visible in review. */
interface Row {
  text: string;
  confidence: number;
}

interface NumberCell {
  start: number;
  end: number;
  raw: string;
  value: number | null;
  percentage: boolean;
  negative: boolean;
  currency: boolean;
}

interface Columns {
  quantity: boolean;
  unitPrice: boolean;
  quantityFirst: boolean;
}

type SummaryKind = "subtotal" | "total" | "tax" | "service" | "tip" | "fee";
interface Summary {
  kind: SummaryKind;
  label: string;
  rest: string;
  rank: number;
}

interface ItemCandidate {
  name: string;
  quantity: number;
  lineTotal: number | null;
  unitPrice: number | null;
  needsReview: boolean;
  notes: string[];
}

const EMPTY_COLUMNS: Columns = { quantity: false, unitPrice: false, quantityFirst: false };
const LOW_CONFIDENCE = 75;
const MAX_AMOUNT = 1_000_000_000;
const MAX_QUANTITY = 999;
const LETTER = /[A-Za-z\u00c0-\u024f]/;
const MONEY_TAIL = /^(?:\s|[=:@x×*/(),-]|pcs?\b|porsi\b|ea\b|each\b|unit\b|rp\.?\b|idr\b)*$/i;
const FINAL_TAIL = /^\s*(?:[A-Z*]|(?:Rp\.?|IDR))?\s*[,;:]?\s*$/i;

function confidence(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
}

function normalize(text: string): string {
  return text.replace(/[−–—]/g, "-").replace(/[×✕]/g, "x").replace(/\s+/g, " ").trim();
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 12;
}

/** Rebuild visual rows; OCR's plain-text order can read entire columns separately. */
function receiptRows(data: ReceiptOcrData): Row[] {
  const words = data.words.filter((word) => {
    const { x0, y0, x1, y1 } = word.bbox;
    return word.text.trim() && [x0, y0, x1, y1].every(Number.isFinite) && x1 > x0 && y1 > y0;
  });
  const textLength = data.text.replace(/\s/g, "").length;
  const wordLength = words.reduce((sum, word) => sum + word.text.replace(/\s/g, "").length, 0);

  // A partial word result must not silently discard most of the recognized text.
  if (!words.length || (textLength > 40 && wordLength < textLength * 0.6)) {
    return data.text.split(/\r?\n/).map((text) => ({ text: text.trim(), confidence: confidence(data.confidence) }))
      .filter((row) => row.text.length > 0);
  }

  const typicalHeight = median(words.map((word) => word.bbox.y1 - word.bbox.y0));
  const groups: { words: ReceiptWord[]; center: number; top: number; bottom: number }[] = [];
  for (const word of [...words].sort((a, b) =>
    (a.bbox.y0 + a.bbox.y1) / 2 - (b.bbox.y0 + b.bbox.y1) / 2 || a.bbox.x0 - b.bbox.x0)) {
    const center = (word.bbox.y0 + word.bbox.y1) / 2;
    const height = word.bbox.y1 - word.bbox.y0;
    let nearest: (typeof groups)[number] | undefined;
    let distance = Infinity;
    for (const group of groups.slice(-5)) {
      const delta = Math.abs(center - group.center);
      const overlap = Math.min(word.bbox.y1, group.bottom) - Math.max(word.bbox.y0, group.top);
      if (delta < distance && (delta <= typicalHeight * 0.42 ||
        (overlap >= Math.min(height, group.bottom - group.top) * 0.55 && delta < typicalHeight * 0.75))) {
        nearest = group;
        distance = delta;
      }
    }
    if (nearest) {
      nearest.center = (nearest.center * nearest.words.length + center) / (nearest.words.length + 1);
      nearest.words.push(word);
      nearest.top = Math.min(nearest.top, word.bbox.y0);
      nearest.bottom = Math.max(nearest.bottom, word.bbox.y1);
    } else {
      groups.push({ words: [word], center, top: word.bbox.y0, bottom: word.bbox.y1 });
    }
  }
  return groups.sort((a, b) => a.center - b.center).map((group) => {
    const ordered = group.words.sort((a, b) => a.bbox.x0 - b.bbox.x0);
    const weight = ordered.reduce((sum, word) => sum + word.text.length, 0);
    // A low-confidence price matters even when the name was read confidently.
    const numberWords = ordered.filter((word) => /\d/.test(word.text));
    const average = ordered.reduce((sum, word) => sum + confidence(word.confidence) * word.text.length, 0) / weight;
    return {
      text: ordered.map((word) => word.text).join(" ").trim(),
      confidence: Math.min(average, ...numberWords.map((word) => confidence(word.confidence))),
    };
  });
}

/** Strict separators: malformed numbers and OCR substitutions are never silently corrected. */
function numericValue(raw: string): number | null {
  let value = raw.replace(/^(?:rp\.?|idr|usd)\s*/i, "").replace(/^[$€£]\s*/, "").trim();
  value = value.replace(/,-$/, "");
  if (/[OoIl]/.test(value) || /^[-(]/.test(value) || /[-)]$/.test(value)) return null;
  value = value.replace(/^\+/, "");
  if (!/^\d+(?:[.,]\d+)*$/.test(value)) return null;
  const dot = value.lastIndexOf(".");
  const comma = value.lastIndexOf(",");
  if (dot >= 0 && comma >= 0) {
    const decimal = dot > comma ? "." : ",";
    const thousands = decimal === "." ? "," : ".";
    const parts = value.split(decimal);
    if (parts.length !== 2 || !/^\d{1,2}$/.test(parts[1])) return null;
    const groups = parts[0].split(thousands);
    if (!/^\d{1,3}$/.test(groups[0]) || groups.slice(1).some((part) => !/^\d{3}$/.test(part))) return null;
    value = `${groups.join("")}.${parts[1]}`;
  } else if (dot >= 0 || comma >= 0) {
    const parts = value.split(dot >= 0 ? "." : ",");
    if (/^\d{1,3}$/.test(parts[0]) && parts.slice(1).every((part) => /^\d{3}$/.test(part))) {
      value = parts.join("");
    } else if (parts.length === 2 && /^\d{1,2}$/.test(parts[1])) {
      value = `${parts[0]}.${parts[1]}`;
    } else return null;
  }
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 && amount <= MAX_AMOUNT ? amount : null;
}

function numberCells(text: string): NumberCell[] {
  const cells: NumberCell[] = [];
  const pattern = /(?:(?:rp\.?|idr|usd)\s*|[$€£]\s*)?[+-]?\(?[0-9OoIl][0-9OoIl.,]*\)?(?:,-|-(?!\d))?(?:\s*%)?/gi;
  for (const match of text.matchAll(pattern)) {
    const raw = match[0];
    const start = match.index;
    const end = start + raw.length;
    const before = text[start - 1] ?? "";
    const after = text[end] ?? "";
    // Do not turn PB1, an invoice ID, 330ml or an item code into a money cell.
    if ((before && /[\p{L}\d.,/]/u.test(before) && !/[x@]/i.test(before)) ||
      (after && /[\p{L}\d.,/]/u.test(after) && !/[x]/i.test(after))) continue;
    if (!/\d/.test(raw) && !/[.,]/.test(raw)) continue;
    const percentage = /%\s*$/.test(raw);
    const unsigned = raw.replace(/\s*%$/, "");
    const negative = /(?:^|\s|[($€£])[-(]\s*\d/.test(unsigned) || /\d\)?-$/.test(unsigned) ||
      /^\(?[-]/.test(unsigned) || /^\(/.test(unsigned) || /(?:rp\.?|idr)\s*[-(]/i.test(unsigned);
    cells.push({ start, end, raw, value: percentage ? null : numericValue(unsigned), percentage, negative,
      currency: /(?:rp\.?|idr|usd|[$€£])/i.test(raw) });
  }
  return cells;
}

function hasNegativeAmount(text: string): boolean {
  return numberCells(text).some((cell) => !cell.percentage && cell.negative) ||
    /-\s*(?:Rp\.?|IDR|[$€£])\s*\d/i.test(text) ||
    /\(\s*(?:Rp\.?|IDR|[$€£])?\s*\d[\d.,]*\s*\)/i.test(text);
}

function adjustment(text: string): boolean {
  return /\b(?:discount|diskon|disc\.?|potongan|voucher|coupon|kupon|cashback|rebate|pembulatan|rounding)\b/i.test(text) ||
    /^promo(?:tion)?\s*[:=-]/i.test(text);
}

function summary(text: string): Summary | null {
  const rules: { pattern: RegExp; kind: SummaryKind; label: string; rank?: number }[] = [
    { pattern: /^(?:sub\s*total|subtotal|jumlah\s+harga)\b\s*[:=]?/i, kind: "subtotal", label: "Subtotal" },
    { pattern: /^(?:grand\s*total|total\s*(?:akhir|bayar|tagihan|belanja|pembayaran)|amount\s*(?:due|payable)|jumlah\s*(?:bayar|tagihan))\b\s*[:=]?/i,
      kind: "total", label: "Total", rank: 2 },
    { pattern: /^(?:total|tagihan)\b(?!\s*(?:items?|barang|qty|quantity|porsi|pax|produk|tender|cash|paid|payment))\s*[:=]?/i,
      kind: "total", label: "Total", rank: 1 },
    { pattern: /^(?:tax|pajak(?:\s+(?:resto(?:ran)?|daerah))?|ppn|pb\s*[1l]|vat|gst|pst)(?=\s|[:=(\d]|$)\s*[:=]?/i,
      kind: "tax", label: "Tax" },
    { pattern: /^(?:service(?:\s*(?:charge|fee))?|svc|srv|servis|sc|biaya\s+(?:layanan|pelayanan))(?=\s|[:=(\d]|$)\s*[:=]?/i,
      kind: "service", label: "Service" },
    { pattern: /^(?:tips?|gratuity)(?=\s|[:=(\d]|$)\s*[:=]?/i, kind: "tip", label: "Tip" },
    { pattern: /^(?:delivery(?:\s*fee)?|ongkir|packaging|kemasan|biaya\s+(?:pengiriman|kemasan))(?=\s|[:=(\d]|$)\s*[:=]?/i,
      kind: "fee", label: "Other fee" },
  ];
  for (const rule of rules) {
    const match = text.match(rule.pattern);
    if (match) return { kind: rule.kind, label: rule.label, rest: text.slice(match[0].length), rank: rule.rank ?? 0 };
  }
  return null;
}

function payment(text: string): boolean {
  return /^(?:cash|tunai|kembali(?:an)?|change|paid|payment|pembayaran|tender(?:ed)?|uang\s*(?:tunai|bayar)|uang\s*diterima|debit|credit|kredit|card|kartu|qris|bca|bni|bri|mandiri|visa|mastercard|dana|ovo|gopay|shopeepay|saldo|balance|total\s*(?:tender|cash|paid|payment))\b/i.test(text);
}

function metadata(text: string): boolean {
  if (/^(?:bill|receipt|invoice|inv|struk|nota|transaksi|transaction|order|pesanan|ref(?:erence)?|no\.?|nomor|id|npwp|tax\s*id|tax\s*no|registration|kasir|cashier|waiter|server|meja|table|pax|guest|tamu|tanggal|date|time|jam|tel(?:p|epon)?\.?|telephone|phone|hp|fax|mobile|alamat|address|jl\.?|jln\.?|jalan|dine\s*in|take\s*(?:away|out)|takeaway|member|membership|customer|pelanggan)\b/i.test(text)) return true;
  if (/^(?:total|jumlah)\s*(?:items?|barang|qty|quantity|porsi|pax|produk)\b/i.test(text)) return true;
  if (/(?:https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,})/i.test(text)) return true;
  if (/^(?:thank\s*you|thanks|terima\s*kasih|selamat\s*(?:datang|menikmati)|welcome|please\s*(?:come|visit)|visit\s*again|follow\s*us|see\s*you|barang\s*yang|simpan\s*struk|keep\s*(?:this|your)\s*receipt)\b/i.test(text)) return true;
  if (findDate(text) || /\b\d{1,2}:\d{2}(?::\d{2})?\b/.test(text)) return true;
  return /^(?:\+62|0\d{2,3})[\s-]?\d(?:[\s-]?\d){6,}$/.test(text);
}

function columnHeading(text: string): Columns | null {
  const words = text.toLowerCase().replace(/[^a-z@ ]/g, " ").split(/\s+/).filter(Boolean);
  const allowed = new Set(["no", "nama", "name", "menu", "item", "items", "description", "deskripsi", "barang", "produk", "qty", "quantity", "jml", "jumlah", "banyak", "harga", "price", "unit", "satuan", "amount", "total", "each", "@"]);
  if (!words.length || words.some((word) => !allowed.has(word)) || /\d/.test(text)) return null;
  const quantity = /\b(?:qty|quantity|jml|banyak)\b/i.test(text) || (/\bjumlah\b/i.test(text) && /\b(?:harga|price|total)\b/i.test(text));
  return {
    quantity,
    unitPrice: /\b(?:unit|satuan|each)\b|@/i.test(text) || (/\b(?:price|harga)\b/i.test(text) && /\b(?:total|amount)\b/i.test(text)),
    quantityFirst: /^(?:no\.?\s+)?(?:qty|quantity|jml|jumlah|banyak)\b/i.test(text),
  };
}

function amountOnly(text: string): boolean {
  const cells = numberCells(text);
  if (!cells.length || cells.some((cell) => cell.percentage)) return false;
  let remaining = text;
  for (const cell of [...cells].reverse()) remaining = remaining.slice(0, cell.start) + remaining.slice(cell.end);
  return MONEY_TAIL.test(remaining);
}

function validQuantity(value: number | null): value is number {
  return value !== null && Number.isInteger(value) && value >= 1 && value <= MAX_QUANTITY;
}

function matchesProduct(quantity: number, unitPrice: number | null, total: number | null): boolean {
  return unitPrice !== null && total !== null && Math.abs(quantity * unitPrice - total) < 0.011;
}

function parseItem(text: string, columns: Columns): ItemCandidate | null {
  const cells = numberCells(text).filter((cell) => !cell.percentage);
  const last = cells.at(-1);
  if (!last || !FINAL_TAIL.test(text.slice(last.end))) return null;
  let suffixStart = cells.length - 1;
  while (suffixStart > 0 && MONEY_TAIL.test(text.slice(cells[suffixStart - 1].end, cells[suffixStart].start))) suffixStart--;
  const suffix = cells.slice(suffixStart);
  let nameEnd = last.start;
  let name = text.slice(0, nameEnd).trim();
  let quantity = 1;
  let explicitQuantity = false;
  let inferredQuantity = false;
  let needsReview = false;
  let unitPrice: number | null = null;
  let lineTotal = last.value;
  const notes: string[] = [];

  let leading = text.match(/^(\d{1,3})\s*(x\s*|(?:pcs?|porsi)\s+|\s+)(?=[A-Za-z])/i);
  if (leading && (!validQuantity(Number(leading[1])) || /^\s*(?:up|plus|pieces?|pcs?|oz|ml|kg|grams?|in\b)/i.test(text.slice(leading[0].length)))) leading = null;
  if (leading) {
    quantity = Number(leading[1]);
    explicitQuantity = /x|pcs?|porsi/i.test(leading[2]);
    inferredQuantity = !explicitQuantity && !columns.quantityFirst;
    needsReview ||= inferredQuantity;
  }

  const three = suffix.slice(-3);
  const two = suffix.slice(-2);
  const firstOfThree = three.length === 3 ? three[0] : null;
  const middleOfThree = three.length === 3 ? three[1] : null;
  if (firstOfThree && middleOfThree && validQuantity(firstOfThree.value) &&
    (columns.quantity || columns.unitPrice || matchesProduct(firstOfThree.value, middleOfThree.value, last.value) ||
      /[x@]/i.test(text.slice(firstOfThree.end, middleOfThree.start)))) {
    quantity = firstOfThree.value;
    explicitQuantity = true;
    unitPrice = middleOfThree.value;
    nameEnd = firstOfThree.start;
  } else if (firstOfThree && middleOfThree && validQuantity(middleOfThree.value) &&
    (matchesProduct(middleOfThree.value, firstOfThree.value, last.value) || /x/i.test(text.slice(firstOfThree.end, middleOfThree.start)))) {
    quantity = middleOfThree.value;
    explicitQuantity = true;
    unitPrice = firstOfThree.value;
    nameEnd = firstOfThree.start;
  } else if (two.length === 2) {
    const [before, after] = two;
    const between = text.slice(before.end, after.start);
    if (validQuantity(before.value) && /[x@]/i.test(between)) {
      quantity = before.value;
      unitPrice = after.value;
      lineTotal = unitPrice === null ? null : quantity * unitPrice;
      nameEnd = before.start;
      explicitQuantity = true;
      needsReview = true;
      notes.push("A row total was calculated from a printed quantity and unit price. Check it against the receipt.");
    } else if (validQuantity(after.value) && /x/i.test(between)) {
      quantity = after.value;
      unitPrice = before.value;
      lineTotal = unitPrice === null ? null : quantity * unitPrice;
      nameEnd = before.start;
      explicitQuantity = true;
      needsReview = true;
      notes.push("A row total was calculated from a printed quantity and unit price. Check it against the receipt.");
    } else if ((leading || columns.unitPrice) && !validQuantity(before.value)) {
      unitPrice = before.value;
      nameEnd = before.start;
    } else if (columns.quantity && validQuantity(before.value)) {
      quantity = before.value;
      explicitQuantity = true;
      nameEnd = before.start;
    }
  }

  name = text.slice(0, nameEnd).trim();
  if (leading && name.startsWith(leading[0])) name = name.slice(leading[0].length);
  // A unit marker with a separate leading quantity is explicit multiplication.
  if (leading && suffix.length === 1 && /@\s*$/.test(name)) {
    unitPrice = last.value;
    lineTotal = unitPrice === null ? null : quantity * unitPrice;
    needsReview = true;
    notes.push("A row total was calculated from a printed quantity and unit price. Check it against the receipt.");
  }
  name = name.replace(/^[\s|:*•-]+|[\s|:@=*-]+$/g, "").replace(/\s+/g, " ").trim();
  if (!LETTER.test(name) || name.replace(/[^A-Za-z\u00c0-\u024f]/g, "").length < 2) return null;
  if (metadata(name) || payment(name) || columnHeading(name)) return null;

  if (unitPrice !== null && lineTotal !== null && !matchesProduct(quantity, unitPrice, lineTotal)) {
    needsReview = true;
    notes.push("A quantity × unit price does not match its printed row total. The printed total was kept for review.");
  }
  if (quantity > 1 && unitPrice === null) {
    needsReview = true;
    notes.push("A row with multiple portions has one printed price. Confirm that it is the total for the whole row.");
  }
  if (inferredQuantity && !explicitQuantity) notes.push("A leading number was read as a quantity. Check the quantity in review.");
  if (suffix.length > 3 || (suffix.length > 1 && nameEnd === last.start)) {
    needsReview = true;
    notes.push("An item has extra numbers that could be a size, code, quantity, or price. Check that row.");
  }
  if (lineTotal !== null && (!Number.isFinite(lineTotal) || lineTotal > MAX_AMOUNT)) lineTotal = null;
  if (lineTotal === null || lineTotal <= 0) needsReview = true;
  if (lineTotal !== null && !Number.isInteger(lineTotal)) {
    needsReview = true;
    notes.push("Some prices have decimals. Cashu uses whole rupiah; check the currency and amounts before importing.");
  }
  return { name: name.slice(0, 240), quantity, lineTotal, unitPrice, needsReview, notes };
}

function included(text: string): boolean {
  return /\b(?:incl\.?|included|inclusive|termasuk)\b/i.test(text);
}

function globalIncluded(rows: Row[], kind: "tax" | "service"): boolean {
  const label = kind === "tax" ? "(?:tax|pajak|ppn|pb\\s*1|vat|gst)" : "(?:service|servis|layanan)";
  const pattern = new RegExp(`(?:prices?|harga).{0,35}(?:incl\\.?|included|inclusive|termasuk).{0,35}${label}|${label}.{0,20}(?:included|termasuk).{0,20}(?:prices?|harga)`, "i");
  return rows.some((row) => pattern.test(row.text));
}

function continuation(name: string): boolean {
  return /^[([]|^[a-z]|^(?:large|small|medium|regular|jumbo|spesial|special|original|size)\b/i.test(name) &&
    (/^[([]|^[a-z]/.test(name) || /^(?:large|small|medium|regular|jumbo|spesial|special|original|size)\b/i.test(name));
}

/** Parse full receipt rows, keeping the original evidence alongside every editable result. */
export function parseBillReceipt(data: ReceiptOcrData): ParsedBillReceipt {
  const rows = receiptRows(data);
  const warnings = new Set<string>();
  const items: ScannedBillItem[] = [];
  const charges: ScannedBillCharge[] = [];
  const unparsedLines: string[] = [];
  let merchant: string | null = null;
  let subtotal: number | null = null;
  let total: number | null = null;
  let totalRank = -1;
  let columns = { ...EMPTY_COLUMNS };
  let started = false;
  let ended = false;
  let pending: Row[] = [];
  const taxIncluded = globalIncluded(rows, "tax");
  const serviceIncluded = globalIncluded(rows, "service");

  const addItem = (candidate: ItemCandidate, source: Row[], joined = false) => {
    const score = Math.min(...source.map((row) => row.confidence));
    candidate.notes.forEach((note) => warnings.add(note));
    if (score < LOW_CONFIDENCE) warnings.add("Some text or prices were read with low confidence. Compare the marked rows with the receipt.");
    if (candidate.lineTotal === null) warnings.add("Some item prices could not be read. Enter the missing amounts before importing those rows.");
    if (joined) warnings.add("Text from separate lines was joined into an item. Check the marked names and prices.");
    items.push({
      key: `receipt-item-${items.length + 1}`,
      name: candidate.name,
      quantity: candidate.quantity,
      lineTotal: candidate.lineTotal,
      unitPrice: candidate.unitPrice,
      confidence: score,
      sourceText: source.map((row) => row.text).join("\n"),
      needsReview: candidate.needsReview || score < LOW_CONFIDENCE || joined,
    });
    started = true;
  };

  const flushPending = (asItems: boolean) => {
    for (const row of pending) {
      if (asItems) addItem({ name: row.text, quantity: 1, lineTotal: null, unitPrice: null, needsReview: true, notes: [] }, [row]);
      else unparsedLines.push(row.text);
    }
    pending = [];
  };

  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    const text = normalize(row.text);
    if (!/[\p{L}\d]/u.test(text)) continue;
    if (adjustment(text) || hasNegativeAmount(text)) {
      flushPending(started && !ended);
      warnings.add("Discounts, negative amounts, or rounding adjustments were not imported as positive charges. Reconcile them with the receipt before saving.");
      unparsedLines.push(row.text);
      continue;
    }

    const heading = columnHeading(text);
    if (heading && !summary(text)) {
      flushPending(started && !ended);
      columns = heading;
      started = true;
      continue;
    }

    // Tax registration numbers are metadata even though they start with "Tax".
    if (metadata(text)) {
      flushPending(started && !ended);
      continue;
    }

    const detail = summary(text);
    if (detail) {
      flushPending(started && !ended);
      ended = true;
      let source = [row];
      let values = numberCells(detail.rest).filter((cell) => !cell.percentage);
      if (!values.length && rows[index + 1] && amountOnly(normalize(rows[index + 1].text))) {
        const next = rows[index + 1];
        if (!hasNegativeAmount(normalize(next.text))) {
          source = [row, next];
          values = numberCells(normalize(next.text)).filter((cell) => !cell.percentage);
          index++;
        }
      }
      const amount = values.at(-1)?.value ?? null;
      const score = Math.min(...source.map((line) => line.confidence));
      if (detail.kind === "subtotal") {
        if (subtotal !== null && amount !== null && subtotal !== amount) warnings.add("The receipt contains different subtotals. Check the selected subtotal against the image.");
        if (amount !== null) subtotal = amount;
        else warnings.add("The printed subtotal could not be read clearly.");
      } else if (detail.kind === "total") {
        if (total !== null && amount !== null && total !== amount) warnings.add("The receipt contains different totals. Check the selected total against the image.");
        if (amount !== null && detail.rank >= totalRank) {
          total = amount;
          totalRank = detail.rank;
        } else if (amount === null) warnings.add("A printed total could not be read clearly. Check the receipt total manually.");
      } else {
        if (included(text) || (detail.kind === "tax" && taxIncluded) || (detail.kind === "service" && serviceIncluded)) {
          warnings.add("A tax or service amount is marked as included in the prices. It was not added again.");
          unparsedLines.push(...source.map((line) => line.text));
          continue;
        }
        if (amount === 0) continue;
        if (amount === null) warnings.add("A tax or fee has no readable amount. A percentage alone was not converted into a charge.");
        const label = detail.kind === "fee" ? text.slice(0, text.length - detail.rest.length).trim() :
          detail.kind === "tax" && /\b(?:ppn|pb\s*[1l]|vat|gst)\b/i.test(text)
            ? `Tax (${text.match(/\b(?:ppn|pb\s*[1l]|vat|gst)\b/i)?.[0].toUpperCase()})` : detail.label;
        const duplicate = charges.some((charge) => charge.label === label && charge.amount === amount);
        if (duplicate) warnings.add("A tax or fee appears more than once. Check whether both charges belong in the split.");
        charges.push({ key: `receipt-charge-${charges.length + 1}`, label, amount, confidence: score,
          sourceText: source.map((line) => line.text).join("\n"),
          needsReview: amount === null || score < LOW_CONFIDENCE || duplicate || (amount !== null && !Number.isInteger(amount)) });
      }
      if (score < LOW_CONFIDENCE) warnings.add("Some text or prices were read with low confidence. Compare the marked rows with the receipt.");
      continue;
    }

    if (payment(text)) {
      flushPending(started && !ended);
      ended = true;
      continue;
    }
    if (included(text)) {
      flushPending(started && !ended);
      unparsedLines.push(row.text);
      continue;
    }
    if (ended) {
      unparsedLines.push(row.text);
      continue;
    }

    if (amountOnly(text)) {
      if (pending.length) {
        const source = [...pending, row];
        // Plain-text-only OCR sometimes puts quantity, unit price and total on consecutive lines.
        while (source.length - pending.length < 3 && rows[index + 1] && amountOnly(normalize(rows[index + 1].text)) &&
          !hasNegativeAmount(normalize(rows[index + 1].text))) source.push(rows[++index]);
        const combined = source.map((line) => normalize(line.text)).join(" ");
        const parsed = parseItem(combined, columns);
        if (parsed) {
          addItem(parsed, source, true);
          pending = [];
        } else {
          flushPending(started);
          unparsedLines.push(...source.slice(source.length - 1).map((line) => line.text));
        }
      } else unparsedLines.push(row.text);
      continue;
    }

    const parsed = parseItem(text, columns);
    if (parsed) {
      if (pending.length && continuation(parsed.name)) {
        const source = [...pending, row];
        addItem({ ...parsed, name: [...pending.map((line) => line.text), parsed.name].join(" ") }, source, true);
        pending = [];
      } else {
        flushPending(started);
        addItem(parsed, [row]);
      }
      continue;
    }

    if (!LETTER.test(text)) {
      unparsedLines.push(row.text);
      continue;
    }
    // Keep modifiers visible without mistaking "no sugar" or a size note for a new priced item.
    if (/^(?:note|catatan|less|without|extra\s+(?:spicy|ice)|no\s+(?:sugar|ice|salt)|level|sugar|ice\s+level)\b/i.test(text)) {
      unparsedLines.push(row.text);
      continue;
    }
    const nextIsPrice = rows[index + 1] && amountOnly(normalize(rows[index + 1].text));
    if (!started && !merchant && index < 6 && !nextIsPrice && !numberCells(text).length) {
      merchant = text.slice(0, 100);
    } else {
      pending.push(row);
      // Avoid swallowing a whole preamble into one item when there is no table heading.
      if (!started && pending.length > 2) unparsedLines.push(pending.shift()!.text);
    }
  }
  flushPending(started && !ended);

  if (/[$€£]|\b(?:USD|EUR|GBP)\b/.test(data.text)) {
    warnings.add("This receipt may use a currency other than rupiah. Verify the currency and every amount before importing.");
    items.forEach((item) => { item.needsReview = true; });
    charges.forEach((charge) => { charge.needsReview = true; });
  }
  if (total === null) warnings.add("No clear receipt total was found. Compare the amounts with the image before importing.");
  if (!items.length) warnings.add("No item rows were identified. Try a clearer crop or add the items manually.");
  const completeItems = items.length > 0 && items.every((item) => item.lineTotal !== null);
  const itemSum = items.reduce((sum, item) => sum + (item.lineTotal ?? 0), 0);
  if (completeItems && subtotal !== null && Math.abs(itemSum - subtotal) > 0.01) {
    warnings.add("The item totals do not match the printed subtotal. Check for missed items, quantities, discounts, or unreadable prices.");
  }
  const chargeSum = charges.reduce((sum, charge) => sum + (charge.amount ?? 0), 0);
  if (completeItems && total !== null && charges.every((charge) => charge.amount !== null) && Math.abs(itemSum + chargeSum - total) > 0.01) {
    warnings.add("Items plus added fees do not match the printed receipt total. Review the difference before saving the split.");
  }
  return {
    merchant,
    date: findDate(data.text || rows.map((row) => row.text).join("\n")),
    items,
    charges,
    subtotal,
    total,
    warnings: [...warnings],
    unparsedLines,
    rawText: data.text,
    confidence: confidence(data.confidence),
  };
}
