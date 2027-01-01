import {
  MAX_CHARGES, MAX_ITEMS, newCharge, newItem,
  type Draft, type DraftCharge, type DraftItem,
} from "./billDraft";

export interface ReviewedReceiptItem {
  name: string;
  quantity: number;
  /** Amount for the entire receipt row, including all units. */
  lineTotal: number;
}

export interface ReceiptImport {
  items: ReviewedReceiptItem[];
  charges: { label: string; amount: number }[];
  merchant: string | null;
  date: string | null;
  useReceiptDate: boolean;
  separateQuantities: boolean;
  mode: "append" | "replace";
  replaceConfirmed: boolean;
}

export function isUntouchedItem(item: DraftItem): boolean {
  return !item.name.trim() && !item.price.trim() && item.personKeys.length === 0;
}

export function isUntouchedCharge(charge: DraftCharge): boolean {
  return !charge.label.trim() && !charge.amount.trim();
}

export function hasReceiptDraftContent(draft: Draft): boolean {
  return draft.items.some((item) => !isUntouchedItem(item))
    || draft.charges.some((charge) => !isUntouchedCharge(charge));
}

/** Keep user edits as text until they pass whole-rupiah validation. */
export function receiptWholeAmount(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const amount = Number(value);
  return Number.isSafeInteger(amount) && amount > 0 && amount <= 1_000_000_000 ? amount : null;
}

/** Validate everything before allocating keys or changing any part of the draft. */
export function importBillReceipt(draft: Draft, receipt: ReceiptImport): {
  draft: Draft; itemCount: number; chargeCount: number;
} {
  if (receipt.items.length === 0) throw new Error("Keep at least one item to import.");
  if (receipt.mode === "replace" && hasReceiptDraftContent(draft) && !receipt.replaceConfirmed) {
    throw new Error("Confirm replacing the current items and extra fees first.");
  }
  for (const [index, item] of receipt.items.entries()) {
    if (!item.name.trim() || item.name.trim().length > 100) {
      throw new Error(`Give item ${index + 1} a name of 1–100 characters.`);
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_ITEMS) {
      throw new Error(`Enter a quantity between 1 and ${MAX_ITEMS} for item ${index + 1}.`);
    }
    if (receiptWholeAmount(String(item.lineTotal)) === null) {
      throw new Error(`Enter a positive, whole-rupiah line total for item ${index + 1}.`);
    }
    if (receipt.separateQuantities && item.lineTotal < item.quantity) {
      throw new Error(`The amount for “${item.name}” is too small to divide into whole-rupiah portions.`);
    }
  }
  for (const [index, charge] of receipt.charges.entries()) {
    if (!charge.label.trim() || charge.label.trim().length > 50 || receiptWholeAmount(String(charge.amount)) === null) {
      throw new Error(`Check the name and positive, whole-rupiah amount for extra fee ${index + 1}.`);
    }
  }
  const existingItems = receipt.mode === "append" ? draft.items.filter((item) => !isUntouchedItem(item)) : [];
  const existingCharges = receipt.mode === "append" ? draft.charges.filter((charge) => !isUntouchedCharge(charge)) : [];
  const itemCount = receipt.items.reduce((sum, item) => sum + (receipt.separateQuantities ? item.quantity : 1), 0);
  if (existingItems.length + itemCount > MAX_ITEMS) {
    throw new Error(`A bill can have up to ${MAX_ITEMS} items. Keep quantities together or remove some rows.`);
  }
  if (existingCharges.length + receipt.charges.length > MAX_CHARGES) {
    throw new Error(`A bill can have up to ${MAX_CHARGES} extra fees. Remove or combine some fees first.`);
  }
  const items = receipt.items.flatMap((item) => {
    const count = receipt.separateQuantities ? item.quantity : 1;
    const base = Math.floor(item.lineTotal / count);
    const remainder = item.lineTotal % count;
    return Array.from({ length: count }, (_, index): DraftItem => {
      const suffix = count > 1 ? ` (${index + 1}/${count})` : item.quantity > 1 ? ` ×${item.quantity}` : "";
      return {
        ...newItem(),
        name: `${item.name.trim().slice(0, 100 - suffix.length)}${suffix}`,
        // Allocate the remainder exactly: the sum always equals the receipt row.
        price: String(base + (index < remainder ? 1 : 0)),
      };
    });
  });
  const charges = receipt.charges.map((charge): DraftCharge => ({
    ...newCharge(), label: charge.label.trim(), amount: String(charge.amount), mode: "Proportional",
  }));
  return {
    draft: {
      ...draft,
      title: draft.title.trim() ? draft.title : (receipt.merchant?.trim().slice(0, 100) || "Receipt split"),
      date: receipt.useReceiptDate && receipt.date ? receipt.date : draft.date,
      items: [...existingItems, ...items],
      charges: [...existingCharges, ...charges],
    },
    itemCount,
    chargeCount: charges.length,
  };
}
