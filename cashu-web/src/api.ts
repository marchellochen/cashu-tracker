import type {
  AuthResponse,
  BillDetail,
  BillInput,
  BillSplit,
  BillSummary,
  Category,
  Credentials,
  Expense,
  ExpenseFilters,
  SaveBill,
  SaveCategory,
  SaveExpense,
  Summary,
} from "./types";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5254";

const TOKEN_KEY = "cashu-token";

const EMAIL_KEY = "cashu-email";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredEmail(): string | null {
  return localStorage.getItem(EMAIL_KEY);
}

export function storeSession(token: string, email: string) {
  localStorage.setItem(TOKEN_KEY, token);

  localStorage.setItem(EMAIL_KEY, email);
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);

  localStorage.removeItem(EMAIL_KEY);
}

// Called by the app when the API answers 401, so the user is sent to the login page
let onUnauthorized: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);

    this.status = status;
  }
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body = await response.json();

    if (typeof body?.message === "string") {
      return body.message;
    }

    if (typeof body?.title === "string") {
      // ASP.NET validation problem details: collect the individual field errors
      const fieldErrors = body.errors
        ? Object.values(body.errors as Record<string, string[]>).flat()
        : [];

      return fieldErrors.length > 0 ? fieldErrors.join(" ") : body.title;
    }
  } catch {
    // The body was empty or not JSON, so fall through to the generic message
  }

  return `Request failed with status ${response.status}`;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const token = getStoredToken();

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options?.headers,
    },
  });

  if (!response.ok) {
    // A 401 on the auth endpoints just means wrong credentials, so only
    // treat it as "session expired" for the other endpoints
    if (response.status === 401 && !path.startsWith("/api/auth/")) {
      onUnauthorized?.();
    }

    throw new ApiError(await readErrorMessage(response), response.status);
  }

  // DELETE returns 204 No Content, so there is no JSON to parse
  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export function register(credentials: Credentials) {
  return request<AuthResponse>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(credentials),
  });
}

export function login(credentials: Credentials) {
  return request<AuthResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(credentials),
  });
}

export function getCategories() {
  return request<Category[]>("/api/categories");
}

export function createCategory(category: SaveCategory) {
  return request<Category>("/api/categories", {
    method: "POST",
    body: JSON.stringify(category),
  });
}

// Sets or changes a category's monthly budget. Pass null to remove it.
export function setCategoryBudget(id: number, monthlyBudget: number | null) {
  return request<Category>(`/api/categories/${id}/budget`, {
    method: "PUT",
    body: JSON.stringify({ monthlyBudget }),
  });
}

export function deleteCategory(id: number) {
  return request<void>(`/api/categories/${id}`, {
    method: "DELETE",
  });
}

export function getExpenses(filters: ExpenseFilters = {}) {
  const params = new URLSearchParams();

  if (filters.month) {
    params.set("month", filters.month);
  }

  if (filters.categoryId) {
    params.set("categoryId", String(filters.categoryId));
  }

  if (filters.from) {
    params.set("from", filters.from);
  }

  if (filters.to) {
    params.set("to", filters.to);
  }

  if (filters.minAmount !== undefined) {
    params.set("minAmount", String(filters.minAmount));
  }

  if (filters.maxAmount !== undefined) {
    params.set("maxAmount", String(filters.maxAmount));
  }

  if (filters.search) {
    params.set("search", filters.search);
  }

  const query = params.toString();

  return request<Expense[]>(`/api/expenses${query ? `?${query}` : ""}`);
}

export function createExpense(expense: SaveExpense) {
  return request<Expense>("/api/expenses", {
    method: "POST",
    body: JSON.stringify(expense),
  });
}

export function deleteExpense(id: number) {
  return request<void>(`/api/expenses/${id}`, {
    method: "DELETE",
  });
}

export function getSummary(month: string) {
  return request<Summary>(`/api/summary?month=${month}`);
}

export function getBills() {
  return request<BillSummary[]>("/api/bills");
}

export function getBill(id: number) {
  return request<BillDetail>(`/api/bills/${id}`);
}

// Works out a split on the server without saving it, for the live result
export function previewBill(input: BillInput) {
  return request<BillSplit>("/api/bills/preview", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function createBill(bill: SaveBill) {
  return request<BillDetail>("/api/bills", {
    method: "POST",
    body: JSON.stringify(bill),
  });
}

export function deleteBill(id: number) {
  return request<void>(`/api/bills/${id}`, {
    method: "DELETE",
  });
}
