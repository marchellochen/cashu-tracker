export interface Category {
  id: number;

  name: string;

  color: string;

  // How much to spend on this category each month, or null when it has no budget
  monthlyBudget: number | null;
}

export interface Expense {
  id: number;

  amount: number;

  // The API sends dates as ISO strings, e.g. "2026-11-01T00:00:00"
  date: string;

  note: string | null;

  categoryId: number;

  categoryName: string;

  categoryColor: string;
}

export interface SaveCategory {
  name: string;

  color: string;

  // Leave as null for a category without a budget
  monthlyBudget: number | null;
}

export interface SaveExpense {
  amount: number;

  // Sent as "yyyy-MM-dd"
  date: string;

  note: string | null;

  categoryId: number;
}

export interface CategoryTotal {
  categoryId: number;

  categoryName: string;

  categoryColor: string;

  total: number;
}

export interface MonthTotal {
  // "yyyy-MM"
  month: string;

  total: number;
}

export type BudgetStatus = "Ok" | "Near" | "Over";

export interface CategoryBudget {
  categoryId: number;

  categoryName: string;

  categoryColor: string;

  budget: number;

  spent: number;

  // Budget minus spent, negative once the budget is exceeded
  remaining: number;

  // Whole percent of the budget spent, can go above 100
  percentUsed: number;

  status: BudgetStatus;
}

export interface Summary {
  month: string;

  total: number;

  count: number;

  byCategory: CategoryTotal[];

  lastMonths: MonthTotal[];

  // One entry per category that has a budget, most used first
  budgets: CategoryBudget[];
}

// Everything the expenses list can be narrowed down by. Every field is optional.
export interface ExpenseFilters {
  // "yyyy-MM"
  month?: string;

  categoryId?: number;

  // "yyyy-MM-dd", both ends included
  from?: string;

  to?: string;

  minAmount?: number;

  maxAmount?: number;

  // Part of the note, ignoring upper and lower case
  search?: string;
}

export interface AuthResponse {
  token: string;

  email: string;
}

export interface Credentials {
  email: string;

  password: string;
}

export type ChargeSplitMode = "Equal" | "Proportional";

export interface BillPersonInput {
  name: string;
}

export interface BillItemInput {
  name: string;

  price: number;

  // Positions in the people list. More than one person means the item is shared.
  personIndexes: number[];
}

export interface BillChargeInput {
  label: string;

  amount: number;

  mode: ChargeSplitMode;
}

export interface BillInput {
  people: BillPersonInput[];

  items: BillItemInput[];

  charges: BillChargeInput[];

  // Position in people of whoever paid the bill, or null if nobody did
  payerIndex: number | null;
}

export interface SaveBill extends BillInput {
  title: string;

  // Sent as "yyyy-MM-dd"
  date: string;
}

export interface ItemShare {
  name: string;

  amount: number;

  // How many people the item was split between (1 means it was theirs alone)
  sharedBy: number;
}

export interface ChargeShare {
  label: string;

  amount: number;
}

export interface PersonSplit {
  name: string;

  isPayer: boolean;

  items: ItemShare[];

  charges: ChargeShare[];

  itemsTotal: number;

  chargesTotal: number;

  total: number;

  // What this person still has to pay the payer back
  owesPayer: number;
}

export interface BillSplit {
  subtotal: number;

  chargesTotal: number;

  total: number;

  payerName: string | null;

  people: PersonSplit[];
}

export interface BillSummary {
  id: number;

  title: string;

  date: string;

  total: number;

  peopleCount: number;
}

export interface BillDetail {
  id: number;

  title: string;

  date: string;

  split: BillSplit;
}
