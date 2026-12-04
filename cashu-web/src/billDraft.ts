import { todayString } from "./format";
import type { BillInput, ChargeSplitMode } from "./types";

// The bill as it is being typed. Rows have their own keys, so removing a person
// never shifts who an item is assigned to.

export interface DraftPerson {
  key: string;

  name: string;
}

export interface DraftItem {
  key: string;

  name: string;

  price: string;

  personKeys: string[];
}

export interface DraftCharge {
  key: string;

  label: string;

  amount: string;

  mode: ChargeSplitMode;
}

export interface Draft {
  title: string;

  date: string;

  people: DraftPerson[];

  // Key of the person who paid, or "" when nobody in particular did
  payerKey: string;

  items: DraftItem[];

  charges: DraftCharge[];
}

export const MAX_PEOPLE = 20;

export const MAX_ITEMS = 100;

export const MAX_CHARGES = 10;

let keyCounter = 0;

function newKey(): string {
  keyCounter += 1;

  return `row-${keyCounter}`;
}

export function newPerson(): DraftPerson {
  return { key: newKey(), name: "" };
}

export function newItem(): DraftItem {
  return { key: newKey(), name: "", price: "", personKeys: [] };
}

export function newCharge(): DraftCharge {
  return { key: newKey(), label: "", amount: "", mode: "Equal" };
}

export function emptyDraft(): Draft {
  return {
    title: "",
    date: todayString(),
    people: [newPerson(), newPerson()],
    payerKey: "",
    items: [newItem()],
    charges: [],
  };
}

export type BuildResult =
  | { input: BillInput; message: null }
  | { input: null; message: string };

// "12500" -> 12500, but "", "0", "12.5" and "abc" -> null
function wholeNumber(text: string): number | null {
  const value = Number(text);

  if (text.trim() === "" || !Number.isInteger(value) || value <= 0) {
    return null;
  }

  return value;
}

// Turns the draft into a request, or says what is still missing. Rows that were
// never touched are ignored; rows that are half filled in are reported.
export function buildInput(draft: Draft): BuildResult {
  const people = draft.people.filter((person) => person.name.trim() !== "");

  if (people.length < 2) {
    return { input: null, message: "Add at least two people to split the bill." };
  }

  const indexByKey = new Map(people.map((person, index) => [person.key, index]));

  const items: BillInput["items"] = [];

  for (let position = 0; position < draft.items.length; position++) {
    const item = draft.items[position];

    const name = item.name.trim();

    if (name === "" && item.price.trim() === "" && item.personKeys.length === 0) {
      continue;
    }

    if (name === "") {
      return { input: null, message: `Give item ${position + 1} a name.` };
    }

    const price = wholeNumber(item.price);

    if (price === null) {
      return { input: null, message: `Enter a whole-number price for "${name}".` };
    }

    const personIndexes = item.personKeys
      .map((key) => indexByKey.get(key))
      .filter((index): index is number => index !== undefined)
      .sort((a, b) => a - b);

    if (personIndexes.length === 0) {
      return { input: null, message: `Choose who had "${name}".` };
    }

    items.push({ name, price, personIndexes });
  }

  if (items.length === 0) {
    return { input: null, message: "Add at least one item to see the split." };
  }

  const charges: BillInput["charges"] = [];

  for (let position = 0; position < draft.charges.length; position++) {
    const charge = draft.charges[position];

    const label = charge.label.trim();

    if (label === "" && charge.amount.trim() === "") {
      continue;
    }

    if (label === "") {
      return { input: null, message: `Give charge ${position + 1} a label.` };
    }

    const amount = wholeNumber(charge.amount);

    if (amount === null) {
      return { input: null, message: `Enter a whole-number amount for "${label}".` };
    }

    charges.push({ label, amount, mode: charge.mode });
  }

  return {
    input: {
      people: people.map((person) => ({ name: person.name.trim() })),
      items,
      charges,
      payerIndex: indexByKey.get(draft.payerKey) ?? null,
    },
    message: null,
  };
}
