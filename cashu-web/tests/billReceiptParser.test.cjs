const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescript } = require("./loadTypescript.cjs");
const { parseBillReceipt } = loadTypescript(path.resolve(__dirname, "../src/billReceiptParser.ts"));

const parse = (text, confidence = 95) => parseBillReceipt({ text, confidence, words: [] });
const names = (result) => result.items.map((item) => item.name);

test("Indonesian receipt separates full row totals, tax, service, and payment metadata", () => {
  const receipt = parse(`KEDAI CASHEW
Jl. Merdeka 123 Jakarta
Telp 081234567890
No. Struk 123456789
28/12/2026 18:42
Item Qty Harga Total
Nasi Goreng 2 35.000 70.000
Es Teh 1 10.000 10.000
Subtotal 80.000
PB1 10% 8.000
Service 5% 4.000
Grand Total 92.000
Tunai 100.000
Kembalian 8.000
Terima kasih`);
  assert.equal(receipt.merchant, "KEDAI CASHEW");
  assert.equal(receipt.date, "2026-12-28");
  assert.deepEqual(names(receipt), ["Nasi Goreng", "Es Teh"]);
  assert.deepEqual(receipt.items.map((item) => [item.quantity, item.unitPrice, item.lineTotal]), [[2, 35000, 70000], [1, 10000, 10000]]);
  assert.equal(receipt.subtotal, 80000);
  assert.equal(receipt.total, 92000);
  assert.deepEqual(receipt.charges.map((charge) => charge.amount), [8000, 4000]);
  assert.ok(!receipt.warnings.some((warning) => /do not match/.test(warning)));
});

test("visual geometry recombines OCR columns without deduplicating purchases", () => {
  const word = (text, x, y, confidence = 96) => ({ text, confidence, bbox: { x0: x, y0: y, x1: x + text.length * 7, y1: y + 12 } });
  // Tesseract's text and word array can both be in column order instead of receipt row order.
  const words = [word("CAFE", 10, 10), word("Tea", 10, 45), word("Tea", 10, 66),
    word("10.000", 260, 66), word("10.000", 260, 45), word("Total", 10, 96), word("20.000", 260, 96)];
  const receipt = parseBillReceipt({ text: "CAFE\nTea\nTea\n10.000\n10.000\nTotal 20.000", confidence: 96, words });
  assert.deepEqual(names(receipt), ["Tea", "Tea"]);
  assert.deepEqual(receipt.items.map((item) => item.lineTotal), [10000, 10000]);
  assert.notEqual(receipt.items[0].key, receipt.items[1].key);
  assert.equal(receipt.total, 20000);
});

test("leading quantity with printed unit and total never multiplies the total twice", () => {
  const receipt = parse("CAFE\n2x Nasi Ayam 25.000 50.000\n3 x Tea 5.000 15.000\nTotal 65.000");
  assert.deepEqual(receipt.items.map((item) => [item.name, item.quantity, item.unitPrice, item.lineTotal]), [
    ["Nasi Ayam", 2, 25000, 50000], ["Tea", 3, 5000, 15000],
  ]);
});

test("explicit quantity multiplication computes a missing row total but flags it for review", () => {
  const receipt = parse("CAFE\nNasi Ayam 2 x 25.000\nTea 5.000 x 3\nTotal 65.000");
  assert.deepEqual(receipt.items.map((item) => [item.name, item.quantity, item.lineTotal]), [["Nasi Ayam", 2, 50000], ["Tea", 3, 15000]]);
  assert.ok(receipt.items.every((item) => item.needsReview));
  assert.ok(receipt.warnings.some((warning) => /calculated/.test(warning)));
});

test("a quantity followed by one printed price remains an explicit ambiguity", () => {
  const receipt = parse("CAFE\n2x Nasi Ayam 50.000\nTotal 50.000");
  assert.equal(receipt.items[0].quantity, 2);
  assert.equal(receipt.items[0].lineTotal, 50000);
  assert.equal(receipt.items[0].needsReview, true);
  assert.ok(receipt.warnings.some((warning) => /whole row/.test(warning)));
});

test("wrapped names and separate quantity/price line retain their original source", () => {
  const receipt = parse("CAFE\nItem Qty Harga Total\nSignature Chicken\nwith Mushroom Sauce\n2 x 30.000 60.000\nTea 10.000\nTotal 70.000");
  assert.deepEqual(names(receipt), ["Signature Chicken with Mushroom Sauce", "Tea"]);
  assert.equal(receipt.items[0].lineTotal, 60000);
  assert.equal(receipt.items[0].quantity, 2);
  assert.match(receipt.items[0].sourceText, /Signature Chicken\nwith Mushroom Sauce\n2 x 30.000 60.000/);
  assert.equal(receipt.items[0].needsReview, true);
});

test("unreadable prices and missing prices are retained instead of converted or dropped", () => {
  const receipt = parse("CAFE\nItem Qty Harga\nSoup\nChicken 25.OOO\nTea 10.000\nTotal 35.000");
  assert.deepEqual(names(receipt), ["Soup", "Chicken", "Tea"]);
  assert.deepEqual(receipt.items.map((item) => item.lineTotal), [null, null, 10000]);
  assert.ok(receipt.items.slice(0, 2).every((item) => item.needsReview));
  assert.match(receipt.items[1].sourceText, /25.OOO/);
});

test("discounts, parenthesized and signed amounts cannot become positive charges", () => {
  const receipt = parse("CAFE\nNasi 50.000\nDiscount 10% 5.000\nVoucher -10.000\nRefund (5.000)\nRounding -100\nTotal 29.900");
  assert.deepEqual(names(receipt), ["Nasi"]);
  assert.equal(receipt.charges.length, 0);
  assert.equal(receipt.total, 29900);
  assert.ok(receipt.warnings.some((warning) => /not imported as positive/.test(warning)));
  assert.equal(receipt.unparsedLines.length, 4);
});

test("an unsigned discount is still excluded and no unmatched cash amount becomes total", () => {
  const receipt = parse("CAFE\nTea 20.000\nDiskon 2.000\nCash 100.000\nChange 82.000\nInvoice 876543210\nPhone 08123456789");
  assert.equal(receipt.total, null);
  assert.equal(receipt.items.length, 1);
  assert.equal(receipt.charges.length, 0);
});

test("tax and service percentages alone are never guessed into rupiah amounts", () => {
  const receipt = parse("CAFE\nNasi 50.000\nPPN 11%\nService 5%\nTotal 58.000");
  assert.deepEqual(receipt.charges.map((charge) => charge.amount), [null, null]);
  assert.ok(receipt.charges.every((charge) => charge.needsReview));
  assert.ok(receipt.warnings.some((warning) => /percentage alone/.test(warning)));
});

test("included tax is informational and not added again", () => {
  const receipt = parse("CAFE\nTea 22.000\nSubtotal 22.000\nTax (included) 2.000\nGrand Total 22.000");
  assert.equal(receipt.charges.length, 0);
  assert.equal(receipt.total, 22000);
  assert.ok(receipt.warnings.some((warning) => /not added again/.test(warning)));
});

test("an explicit prices-inclusive statement also applies to a later tax breakdown", () => {
  const receipt = parse("CAFE\nPrices include tax\nTea 22.000\nSubtotal 22.000\nVAT 2.000\nTotal 22.000");
  assert.equal(receipt.charges.length, 0);
});

test("separate subtotal/total amounts and Indonesian punctuation parse correctly", () => {
  const receipt = parse("CAFE\nTea Rp 12.500,00\nCake Rp 25.000,-\nSubtotal\n37.500\nTOTAL\nRp 37.500\nCash 50.000");
  assert.deepEqual(receipt.items.map((item) => item.lineTotal), [12500, 25000]);
  assert.equal(receipt.subtotal, 37500);
  assert.equal(receipt.total, 37500);
});

test("arithmetic mismatch preserves the printed total and calls for review", () => {
  const receipt = parse("CAFE\nItem Qty Price Total\nNasi 2 25.000 70.000\nTotal 70.000");
  assert.equal(receipt.items[0].quantity, 2);
  assert.equal(receipt.items[0].unitPrice, 25000);
  assert.equal(receipt.items[0].lineTotal, 70000);
  assert.equal(receipt.items[0].needsReview, true);
  assert.ok(receipt.warnings.some((warning) => /does not match its printed/.test(warning)));
});

test("a low-confidence digit marks its entire item even if the name was recognized well", () => {
  const word = (text, x, y, score) => ({ text, confidence: score, bbox: { x0: x, y0: y, x1: x + text.length * 7, y1: y + 12 } });
  const words = [word("CAFE", 10, 10, 99), word("Nasi", 10, 35, 99), word("25.000", 250, 35, 42),
    word("Total", 10, 60, 99), word("25.000", 250, 60, 99)];
  const receipt = parseBillReceipt({ text: "CAFE\nNasi 25.000\nTotal 25.000", confidence: 92, words });
  assert.equal(receipt.items[0].confidence, 42);
  assert.equal(receipt.items[0].needsReview, true);
});

test("decimal currency is not silently multiplied by one thousand or rounded", () => {
  const receipt = parse("CAFE\nBurger $12.50\nTea $2.75\nTotal $15.25");
  assert.deepEqual(receipt.items.map((item) => item.lineTotal), [12.5, 2.75]);
  assert.equal(receipt.total, 15.25);
  assert.ok(receipt.items.every((item) => item.needsReview));
  assert.ok(receipt.warnings.some((warning) => /currency/.test(warning)));
});

test("numeric item names remain visible and ambiguous suffixes are flagged", () => {
  const receipt = parse("CAFE\n7 Up 10.000\nChicken 65 30.000\nMineral 330ml 8.000\nTotal 48.000");
  assert.deepEqual(names(receipt), ["7 Up", "Chicken 65", "Mineral 330ml"]);
  assert.deepEqual(receipt.items.map((item) => item.quantity), [1, 1, 1]);
  assert.equal(receipt.items[1].needsReview, true);
});

test("empty or metadata-only input does not invent a merchant, item, or total", () => {
  const empty = parse("");
  assert.equal(empty.items.length, 0);
  assert.equal(empty.total, null);
  const metadata = parse("Invoice 123456789\nTable 7\nCashier 20\nTotal items 12\nPhone 08123456789\n28/12/2026 18:30\nCash 1.000.000");
  assert.equal(metadata.items.length, 0);
  assert.equal(metadata.total, null);
  assert.equal(metadata.merchant, null);
});

test("partial geometry falls back to full text instead of losing most of a receipt", () => {
  const text = "CAFE CASHEW\nNasi Goreng 35.000\nEs Teh Manis 10.000\nAyam Bakar 25.000\nTotal 70.000";
  const receipt = parseBillReceipt({ text, confidence: 90, words: [{ text: "CAFE", confidence: 90, bbox: { x0: 0, y0: 0, x1: 40, y1: 12 } }] });
  assert.equal(receipt.items.length, 3);
  assert.equal(receipt.total, 70000);
});

test("trailing minus and a sign before a currency prefix are excluded as negative adjustments", () => {
  const receipt = parse("CAFE\nNasi 50.000\nRefund 5.000-\nAdjustment - Rp 2.000\nRefund (Rp 3.000)\nTotal 40.000");
  assert.deepEqual(names(receipt), ["Nasi"]);
  assert.equal(receipt.charges.length, 0);
  assert.deepEqual(receipt.unparsedLines, ["Refund 5.000-", "Adjustment - Rp 2.000", "Refund (Rp 3.000)"]);
  assert.ok(receipt.warnings.some((warning) => /negative amounts/.test(warning)));
});

test("parentheses around a tax percentage are not a negative adjustment", () => {
  const receipt = parse("CAFE\nNasi 50.000\nPB1 (10%) 5.000\nService (5 %) 2.500\nTotal 57.500");
  assert.deepEqual(receipt.charges.map((charge) => charge.amount), [5000, 2500]);
  assert.ok(!receipt.warnings.some((warning) => /negative amounts/.test(warning)));
});

test("PB1 marked inclusive is retained as evidence without becoming an extra charge", () => {
  const receipt = parse("CAFE\nNasi 55.000\nPB1 (included 10%) 5.000\nTOTAL 55.000\nTotal Cash 100.000\nChange 45.000");
  assert.equal(receipt.total, 55000);
  assert.equal(receipt.charges.length, 0);
  assert.ok(receipt.unparsedLines.includes("PB1 (included 10%) 5.000"));
  assert.ok(receipt.warnings.some((warning) => /not added again/.test(warning)));
});

test("a trailing explicit quantity creates one full row total and retains the unit price", () => {
  const receipt = parse("CAFE\nNasi 25.000 x 2\nTea 10.000 x 3 30.000\nTotal 80.000");
  assert.deepEqual(receipt.items.map((item) => [item.quantity, item.unitPrice, item.lineTotal]), [[2, 25000, 50000], [3, 10000, 30000]]);
  assert.equal(receipt.items[0].needsReview, true);
});

test("duplicate full text menu rows remain separate purchases", () => {
  const receipt = parse("CAFE\nNasi Goreng 25.000\nNasi Goreng 25.000\nNasi Goreng 25.000\nTotal 75.000");
  assert.deepEqual(names(receipt), ["Nasi Goreng", "Nasi Goreng", "Nasi Goreng"]);
  assert.equal(new Set(receipt.items.map((item) => item.key)).size, 3);
  assert.equal(receipt.items.reduce((sum, item) => sum + item.lineTotal, 0), 75000);
});

test("uncertain uppercase wrapped text remains editable with a missing price", () => {
  const receipt = parse("CAFE\nItem Qty Total\nCHICKEN SANDWICH\nMUSHROOM 35.000\nTea 10.000\nTotal 45.000");
  assert.deepEqual(names(receipt), ["CHICKEN SANDWICH", "MUSHROOM", "Tea"]);
  assert.equal(receipt.items[0].lineTotal, null);
  assert.equal(receipt.items[0].needsReview, true);
});

test("standalone total headings are still totals when their names resemble column headings", () => {
  const receipt = parse("CAFE\nNasi 25.000\nJumlah Harga\n25.000\nTotal Amount\n25.000\nTendered 100.000\nBalance 75.000");
  assert.equal(receipt.subtotal, 25000);
  assert.equal(receipt.total, 25000);
  assert.deepEqual(names(receipt), ["Nasi"]);
});
