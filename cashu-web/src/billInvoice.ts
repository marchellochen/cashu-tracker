import type { BillSplit, PersonSplit } from "./types";

export interface InvoiceSource {
  split: BillSplit;
  title?: string;
  date?: string;
  billId?: number;
}

export interface InvoicePerson extends PersonSplit {
  paymentNote: string;
}

export interface InvoiceModel {
  title: string;
  dateLabel: string | null;
  referenceLabel: string | null;
  /** A safe download basename, without the file extension. */
  filename: string;
  split: BillSplit;
  subtotal: number;
  chargesTotal: number;
  total: number;
  payerName: string | null;
  people: InvoicePerson[];
  chargeSummary: { label: string; amount: number }[];
  accessibleText: string;
}

const money = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

export function invoiceMoney(amount: number): string {
  return `Rp ${money.format(amount)}`;
}

function readable(value: string): string {
  return Array.from(value, (character) => {
    const code = character.codePointAt(0) ?? 32;
    return code < 32 || code === 127 ? " " : character;
  }).join("").replace(/\s+/g, " ").trim();
}

function amount(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error("The bill contains an invalid amount. Recalculate the split before creating an invoice.");
  }
}

function match(actual: number, expected: number): void {
  if (actual !== expected) {
    throw new Error("The bill totals do not match. Recalculate the split before creating an invoice.");
  }
}

function invoiceDate(value: string | undefined): { iso: string; label: string } | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(value)) return null;
  const iso = value.slice(0, 10);
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(12, 0, 0, 0);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return { iso, label: date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) };
}

/** Use the saved calculation verbatim; rounded shares cannot reconstruct original receipt rows. */
export function buildInvoice(source: InvoiceSource): InvoiceModel {
  const original = source.split;
  if (!original.people.length || original.people.length > 20) {
    throw new Error("Add people and calculate their shares before creating an invoice.");
  }
  [original.subtotal, original.chargesTotal, original.total].forEach(amount);
  match(original.subtotal + original.chargesTotal, original.total);
  const title = readable(source.title ?? "") || "Shared bill";
  const date = invoiceDate(source.date);
  const payerName = original.payerName ? readable(original.payerName) : null;
  const people: InvoicePerson[] = original.people.map((person) => {
    [person.itemsTotal, person.chargesTotal, person.total, person.owesPayer].forEach(amount);
    const items = person.items.map((item) => {
      amount(item.amount);
      if (!Number.isInteger(item.sharedBy) || item.sharedBy < 1 || item.sharedBy > 20) {
        throw new Error("An item has an invalid split. Recalculate the bill before creating an invoice.");
      }
      return { ...item, name: readable(item.name) };
    });
    const charges = person.charges.map((charge) => {
      amount(charge.amount);
      return { ...charge, label: readable(charge.label) };
    });
    match(items.reduce((sum, item) => sum + item.amount, 0), person.itemsTotal);
    match(charges.reduce((sum, charge) => sum + charge.amount, 0), person.chargesTotal);
    match(person.itemsTotal + person.chargesTotal, person.total);
    const paymentNote = person.isPayer
      ? `Paid the full bill: ${invoiceMoney(original.total)}. Their own share is shown above.`
      : payerName && person.owesPayer > 0
        ? `Pay ${invoiceMoney(person.owesPayer)} to ${payerName}.`
        : payerName && person.total === 0
          ? "Nothing to pay back."
          : "Their share of the bill.";
    return { ...person, name: readable(person.name), items, charges, paymentNote };
  });
  match(people.reduce((sum, person) => sum + person.itemsTotal, 0), original.subtotal);
  match(people.reduce((sum, person) => sum + person.chargesTotal, 0), original.chargesTotal);
  match(people.reduce((sum, person) => sum + person.total, 0), original.total);

  // The API returns the same fee list, in order, for every person, including zero shares.
  // Keep that order: two separately entered fees may intentionally have the same label.
  const firstCharges = people[0].charges;
  const matchingFees = people.every((person) => person.charges.length === firstCharges.length
    && person.charges.every((charge, index) => charge.label === firstCharges[index].label));
  const chargeSummary = matchingFees
    ? firstCharges.map((charge, index) => ({
      label: charge.label,
      amount: people.reduce((sum, person) => sum + person.charges[index].amount, 0),
    }))
    : original.chargesTotal ? [{ label: "Extra charges", amount: original.chargesTotal }] : [];

  const referenceLabel = Number.isSafeInteger(source.billId) && (source.billId ?? 0) > 0 ? `Bill #${source.billId}` : null;
  const slug = title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 64).replace(/-$/, "") || "split-bill";
  const filename = `cashu-${slug}${date ? `-${date.iso}` : ""}${referenceLabel ? `-${source.billId}` : ""}`;
  const split: BillSplit = {
    subtotal: original.subtotal, chargesTotal: original.chargesTotal, total: original.total,
    payerName, people: people.map((person) => ({ name: person.name, isPayer: person.isPayer,
      itemsTotal: person.itemsTotal, chargesTotal: person.chargesTotal, total: person.total, owesPayer: person.owesPayer,
      items: person.items.map((item) => ({ ...item })), charges: person.charges.map((charge) => ({ ...charge })),
    })),
  };
  const lines = ["Cashu · Split bill receipt", title, ...[date?.label, referenceLabel].filter(Boolean),
    `Subtotal: ${invoiceMoney(original.subtotal)}`, ...chargeSummary.map((charge) => `${charge.label}: ${invoiceMoney(charge.amount)}`),
    `Bill total: ${invoiceMoney(original.total)}`, ...(payerName ? [`Paid by ${payerName}`] : []), "", "Everyone’s share"];
  for (const person of people) {
    lines.push(person.name);
    for (const item of person.items) lines.push(`${item.name}${item.sharedBy > 1 ? ` (shared by ${item.sharedBy})` : ""}: ${invoiceMoney(item.amount)}`);
    for (const charge of person.charges) lines.push(`${charge.label}: ${invoiceMoney(charge.amount)}`);
    lines.push(`Their share: ${invoiceMoney(person.total)}`, person.paymentNote, "");
  }
  return { title, dateLabel: date?.label ?? null, referenceLabel, filename, split,
    subtotal: original.subtotal, chargesTotal: original.chargesTotal, total: original.total,
    payerName, people, chargeSummary, accessibleText: lines.join("\n") };
}
