const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescript } = require("./loadTypescript.cjs");
const { buildInvoice, invoiceMoney } = loadTypescript(path.join(__dirname, "../src/billInvoice.ts"));

function source() {
  return {
    title: "Dinner with friends", date: "2026-12-30", billId: 42,
    split: {
      subtotal: 30001, chargesTotal: 3000, total: 33001, payerName: "Ayu",
      people: [
        { name: "Ayu", isPayer: true,
          items: [{ name: "Fries", amount: 5001, sharedBy: 2 }, { name: "Fries", amount: 10000, sharedBy: 1 }],
          charges: [{ label: "Service", amount: 750 }, { label: "Service", amount: 750 }],
          itemsTotal: 15001, chargesTotal: 1500, total: 16501, owesPayer: 0 },
        { name: "Budi", isPayer: false,
          items: [{ name: "Fries", amount: 5000, sharedBy: 2 }, { name: "Noodles", amount: 10000, sharedBy: 1 }],
          charges: [{ label: "Service", amount: 750 }, { label: "Service", amount: 750 }],
          itemsTotal: 15000, chargesTotal: 1500, total: 16500, owesPayer: 16500 },
      ],
    },
  };
}

test("invoice preserves exact rounded shares and original duplicate item rows", () => {
  const input = source();
  const model = buildInvoice(input);
  assert.equal(model.total, 33001);
  assert.deepEqual(model.people[0].items, input.split.people[0].items);
  assert.deepEqual(model.people.map((person) => person.total), [16501, 16500]);
  assert.equal(model.people[0].items.length, 2);
  assert.equal(model.people[0].items[0].amount, 5001);
  assert.equal(model.people[1].items[0].amount, 5000);
  assert.match(model.accessibleText, /Fries \(shared by 2\): Rp 5.001/);
});

test("payer note distinguishes the full payment from their own share", () => {
  const model = buildInvoice(source());
  assert.match(model.people[0].paymentNote, /Paid the full bill: Rp 33.001/);
  assert.match(model.people[0].paymentNote, /own share/);
  assert.equal(model.people[1].paymentNote, "Pay Rp 16.500 to Ayu.");
});

test("fee summaries preserve fee positions even when two fees share a name", () => {
  const model = buildInvoice(source());
  assert.deepEqual(model.chargeSummary, [{ label: "Service", amount: 1500 }, { label: "Service", amount: 1500 }]);
  const inconsistent = source();
  inconsistent.split.people[1].charges[1].label = "Tax";
  assert.deepEqual(buildInvoice(inconsistent).chargeSummary, [{ label: "Extra charges", amount: 3000 }]);
});

test("an invoice is an independent snapshot and never mutates the bill", () => {
  const input = source();
  const original = structuredClone(input);
  const model = buildInvoice(input);
  assert.deepEqual(input, original);
  input.split.people[0].name = "Changed";
  input.split.people[0].items[0].amount = 1;
  assert.equal(model.people[0].name, "Ayu");
  assert.equal(model.people[0].items[0].amount, 5001);
  model.people[0].items[0].amount = 2;
  assert.equal(model.split.people[0].items[0].amount, 5001);
});

test("without a payer, shares do not become invented debts or payments", () => {
  const input = source();
  input.split.payerName = null;
  input.split.people.forEach((person) => { person.isPayer = false; person.owesPayer = 0; });
  const model = buildInvoice(input);
  assert.equal(model.payerName, null);
  assert.ok(model.people.every((person) => person.paymentNote === "Their share of the bill."));
  assert.doesNotMatch(model.accessibleText, /Paid by|Pay Rp|Paid the full bill/);
});

test("an unassigned zero-share person is retained without a fake amount owed", () => {
  const input = source();
  input.split.people.push({ name: "Guest", isPayer: false, items: [],
    charges: [{ label: "Service", amount: 0 }, { label: "Service", amount: 0 }],
    itemsTotal: 0, chargesTotal: 0, total: 0, owesPayer: 0 });
  const model = buildInvoice(input);
  assert.equal(model.people[2].total, 0);
  assert.equal(model.people[2].paymentNote, "Nothing to pay back.");
  assert.equal(model.people.length, 3);
});

test("dates are taken from the bill and invalid dates are omitted", () => {
  const input = source();
  assert.equal(buildInvoice(input).dateLabel, "30 December 2026");
  input.date = "2026-12-30T00:00:00Z";
  assert.equal(buildInvoice(input).dateLabel, "30 December 2026");
  input.date = "2026-02-30";
  assert.equal(buildInvoice(input).dateLabel, null);
  delete input.date;
  delete input.billId;
  input.title = " ";
  const model = buildInvoice(input);
  assert.equal(model.dateLabel, null);
  assert.equal(model.referenceLabel, null);
  assert.equal(model.title, "Shared bill");
  assert.equal(model.filename, "cashu-shared-bill");
});

test("download filenames are safe while readable Unicode names stay intact", () => {
  const input = source();
  input.title = "Café / Weekend: <friends>?";
  input.split.people[1].name = "林佳 😊";
  const model = buildInvoice(input);
  assert.equal(model.filename, "cashu-cafe-weekend-friends-2026-12-30-42");
  assert.equal(model.people[1].name, "林佳 😊");
  assert.equal(model.referenceLabel, "Bill #42");
  assert.equal(invoiceMoney(102795), "Rp 102.795");
});

test("incoherent or non-finite amounts are blocked rather than exported", () => {
  const mismatch = source();
  mismatch.split.total = 33002;
  assert.throws(() => buildInvoice(mismatch), /totals do not match/);
  const badShare = source();
  badShare.split.people[1].items[0].amount = 5001;
  assert.throws(() => buildInvoice(badShare), /totals do not match/);
  const badAmount = source();
  badAmount.split.people[1].owesPayer = Number.NaN;
  assert.throws(() => buildInvoice(badAmount), /invalid amount/);
});
