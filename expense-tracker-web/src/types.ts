export interface Category {
  id: number;

  name: string;

  color: string;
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

export interface Summary {
  month: string;

  total: number;

  count: number;

  byCategory: CategoryTotal[];

  lastMonths: MonthTotal[];
}

export interface AuthResponse {
  token: string;

  email: string;
}

export interface Credentials {
  email: string;

  password: string;
}
