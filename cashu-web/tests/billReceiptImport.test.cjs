const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescript } = require("./loadTypescript.cjs");
const { importBillReceipt, receiptWholeAmount } = loadTypescript(path.join(__dirname, "../src/billReceiptImport.ts"));
const { emptyDraft, newItem, newCharge, buildInput } = loadTypescript(path.join(__dirname, "../src/billDraft.ts"));

function receipt(overrides = {}) {
  return {
    items: [{ name: "Iced coffee", quantity: 2, lineTotal: 35001 }],
    charges: [{ label: "PB1", amount: 3500 }],
    merchant: "Kedai Cashu", date: "2026-12-25", useReceiptDate: false,
    separateQuantities: true, mode: "append", replaceConfirmed: false,
    ...overrides,
  };
}

test("quantity expansion preserves every rupiah and starts with unassigned portions", () => {
  const original = emptyDraft();
  const result = importBillReceipt(original, receipt());
  assert.equal(result.itemCount, 2);
  assert.deepEqual(result.draft.items.map((item) => item.price), ["17501", "17500"]);
  assert.deepEqual(result.draft.items.map((item) => item.name), ["Iced coffee (1/2)", "Iced coffee (2/2)"]);
  assert.ok(result.draft.items.every((item) => item.personKeys.length === 0));
  assert.equal(new Set(result.draft.items.map((item) => item.key)).size, 2);
  assert.equal(original.items.length, 1);
  assert.equal(original.items[0].price, "");
  assert.equal(result.draft.charges[0].mode, "Proportional");
  assert.equal(result.draft.date, original.date);
  assert.equal(result.draft.title, "Kedai Cashu");
});

test("keeping a quantity together does not multiply its line total", () => {
  const result = importBillReceipt(emptyDraft(), receipt({ separateQuantities: false }));
  assert.equal(result.itemCount, 1);
  assert.equal(result.draft.items[0].name, "Iced coffee ×2");
  assert.equal(result.draft.items[0].price, "35001");
});

test("append preserves manual inputs, partial rows, people, payer, and existing assignments", () => {
  const draft = emptyDraft();
  draft.title = "My lunch";
  draft.date = "2026-12-28";
  draft.people[0].name = "Ayu";
  draft.people[1].name = "Budi";
  draft.payerKey = draft.people[0].key;
  draft.items = [
    { ...newItem(), name: "Cake", price: "10000", personKeys: [draft.people[0].key] },
    { ...newItem(), personKeys: [draft.people[1].key] },
    newItem(),
  ];
  draft.charges = [{ ...newCharge(), label: "Delivery", amount: "5000" }];
  const original = structuredClone(draft);
  const result = importBillReceipt(draft, receipt());
  assert.deepEqual(draft, original);
  assert.equal(result.draft.title, "My lunch");
  assert.equal(result.draft.date, "2026-12-28");
  assert.deepEqual(result.draft.people, draft.people);
  assert.equal(result.draft.payerKey, draft.payerKey);
  assert.deepEqual(result.draft.items.slice(0, 2), draft.items.slice(0, 2));
  assert.equal(result.draft.items.length, 4);
  assert.deepEqual(result.draft.charges[0], draft.charges[0]);
});

test("replace requires an explicit choice and confirmation before any mutation", () => {
  const draft = emptyDraft();
  draft.items[0].name = "Existing item";
  const before = structuredClone(draft);
  assert.throws(() => importBillReceipt(draft, receipt({ mode: "replace" })), /Confirm replacing/);
  assert.deepEqual(draft, before);
  const result = importBillReceipt(draft, receipt({ mode: "replace", replaceConfirmed: true, useReceiptDate: true }));
  assert.equal(result.draft.items.length, 2);
  assert.equal(result.draft.date, "2026-12-25");
  assert.deepEqual(result.draft.people, draft.people);
});

test("limits count expanded quantities plus existing items and fees atomically", () => {
  const draft = emptyDraft();
  draft.items = Array.from({ length: 99 }, () => ({ ...newItem(), name: "Item", price: "1" }));
  const before = structuredClone(draft);
  assert.throws(() => importBillReceipt(draft, receipt()), /up to 100 items/);
  assert.deepEqual(draft, before);
  assert.equal(importBillReceipt(draft, receipt({ separateQuantities: false })).draft.items.length, 100);
  const fees = emptyDraft();
  fees.charges = Array.from({ length: 10 }, () => ({ ...newCharge(), label: "Fee", amount: "1" }));
  assert.throws(() => importBillReceipt(fees, receipt()), /up to 10 extra fees/);
});

test("invalid quantities, blank rows, decimals and negative prices cannot reach the bill", () => {
  const cases = [
    { name: "", quantity: 1, lineTotal: 1000 },
    { name: "Rice", quantity: 0, lineTotal: 1000 },
    { name: "Rice", quantity: 1.5, lineTotal: 1000 },
    { name: "Rice", quantity: 101, lineTotal: 1000 },
    { name: "Rice", quantity: 1, lineTotal: -1000 },
    { name: "Rice", quantity: 1, lineTotal: 1000.5 },
    { name: "Rice", quantity: 1, lineTotal: Number.NaN },
    { name: "Rice", quantity: 3, lineTotal: 2 },
  ];
  for (const item of cases) assert.throws(() => importBillReceipt(emptyDraft(), receipt({ items: [item] })));
  assert.throws(() => importBillReceipt(emptyDraft(), receipt({ items: [] })), /at least one item/);
  assert.throws(() => importBillReceipt(emptyDraft(), receipt({ charges: [{ label: "Discount", amount: -5000 }] })));
  for (const value of ["", " ", "0", "1e5", "15.5", "25,000", "-500", "Infinity", "9007199254740992"]) {
    assert.equal(receiptWholeAmount(value), null);
  }
  assert.equal(receiptWholeAmount(" 25000 "), 25000);
});

test("imported portions flow through the existing bill contract after assignment", () => {
  const draft = emptyDraft();
  draft.people[0].name = "Ayu";
  draft.people[1].name = "Budi";
  const result = importBillReceipt(draft, receipt());
  assert.match(buildInput(result.draft).message, /Choose who had/);
  result.draft.items.forEach((item, index) => { item.personKeys = [draft.people[index].key]; });
  const built = buildInput(result.draft);
  assert.ok(built.input);
  assert.equal(built.input.items.reduce((sum, item) => sum + item.price, 0), 35001);
  assert.deepEqual(built.input.items.map((item) => item.personIndexes), [[0], [1]]);
  assert.equal(built.input.charges[0].amount, 3500);
});

test("long names remain within the API limit after adding portion labels", () => {
  const result = importBillReceipt(emptyDraft(), receipt({ items: [{ name: "A".repeat(100), quantity: 2, lineTotal: 40000 }] }));
  assert.ok(result.draft.items.every((item) => item.name.length === 100));
});
