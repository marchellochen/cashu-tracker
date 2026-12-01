export interface ParsedReceipt {
  amount: number | null;

  // "yyyy-MM-dd"
  date: string | null;

  merchant: string | null;
}

const MONTH_NAMES: Record<string, number> = {
  jan: 1,
  january: 1,
  januari: 1,
  feb: 2,
  february: 2,
  februari: 2,
  mar: 3,
  march: 3,
  maret: 3,
  apr: 4,
  april: 4,
  may: 5,
  mei: 5,
  jun: 6,
  june: 6,
  juni: 6,
  jul: 7,
  july: 7,
  juli: 7,
  aug: 8,
  august: 8,
  agu: 8,
  agt: 8,
  agustus: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  okt: 10,
  oktober: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
  des: 12,
  desember: 12,
};

// Matches things like 125.000 / 1,250,000 / 12.50 / 4500
const NUMBER_PATTERN = /\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?/g;

const TOTAL_KEYWORDS = [
  /grand\s*total/i,
  /total\s*(bayar|pembayaran|belanja|tagihan|due|amount)/i,
  /amount\s*due/i,
  /\btotal\b/i,
  /jumlah/i,
  /tagihan/i,
  /\bbayar\b/i,
];

const MAX_PLAUSIBLE_AMOUNT = 1_000_000_000;

// Turns an OCR'd token such as "125.000", "1,250,000" or "12,50" into a number
export function parseAmountToken(token: string): number | null {
  let cleaned = token.replace(/[^\d.,]/g, "");

  if (!cleaned) {
    return null;
  }

  const hasDot = cleaned.includes(".");
  const hasComma = cleaned.includes(",");

  if (hasDot && hasComma) {
    // The separator that appears last is the decimal one; the other is thousands
    const decimalSeparator =
      cleaned.lastIndexOf(".") > cleaned.lastIndexOf(",") ? "." : ",";

    const thousandsSeparator = decimalSeparator === "." ? "," : ".";

    cleaned = cleaned
      .split(thousandsSeparator)
      .join("")
      .replace(decimalSeparator, ".");
  } else if (hasDot || hasComma) {
    const separator = hasDot ? "." : ",";

    const parts = cleaned.split(separator);

    const lastPart = parts[parts.length - 1];

    // "125.000" or "1.250.000" are thousands groups; "12.50" is a decimal
    const looksLikeThousands = parts.length > 2 || lastPart.length === 3;

    cleaned = looksLikeThousands
      ? parts.join("")
      : `${parts[0]}.${lastPart}`;
  }

  const value = Number.parseFloat(cleaned);

  if (!Number.isFinite(value) || value <= 0 || value > MAX_PLAUSIBLE_AMOUNT) {
    return null;
  }

  return value;
}

function numbersInLine(line: string): number[] {
  const matches = line.match(NUMBER_PATTERN) ?? [];

  return matches
    .map(parseAmountToken)
    .filter((value): value is number => value !== null);
}

export function findAmount(lines: string[]): number | null {
  // Look for a line mentioning "total" and similar, strongest keyword first
  for (const keyword of TOTAL_KEYWORDS) {
    for (let index = lines.length - 1; index >= 0; index--) {
      const line = lines[index];

      if (!keyword.test(line) || /sub\s*total/i.test(line)) {
        continue;
      }

      // Prefer the number on the same line, otherwise try the next line
      const sameLine = numbersInLine(line);

      if (sameLine.length > 0) {
        return sameLine[sameLine.length - 1];
      }

      const nextLine = lines[index + 1] ? numbersInLine(lines[index + 1]) : [];

      if (nextLine.length > 0) {
        return nextLine[nextLine.length - 1];
      }
    }
  }

  // Fallback: the biggest plausible number on the receipt
  const everything = lines.flatMap(numbersInLine);

  return everything.length > 0 ? Math.max(...everything) : null;
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const fullYear = year < 100 ? 2000 + year : year;

  if (fullYear < 2000 || fullYear > 2100) {
    return null;
  }

  const check = new Date(fullYear, month - 1, day);

  if (check.getMonth() !== month - 1) {
    return null;
  }

  return `${fullYear}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function findDate(text: string): string | null {
  // yyyy-mm-dd or yyyy/mm/dd
  const yearFirst = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);

  if (yearFirst) {
    const result = toIsoDate(
      Number(yearFirst[1]),
      Number(yearFirst[2]),
      Number(yearFirst[3]),
    );

    if (result) {
      return result;
    }
  }

  // dd/mm/yyyy, dd-mm-yyyy, dd.mm.yy (day first, the usual format in Indonesia)
  const dayFirst = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/);

  if (dayFirst) {
    const result = toIsoDate(
      Number(dayFirst[3]),
      Number(dayFirst[2]),
      Number(dayFirst[1]),
    );

    if (result) {
      return result;
    }
  }

  // 12 Nov 2026 / 12 November 2026 / 12 Agustus 2026
  const withMonthName = text.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})\b/);

  if (withMonthName) {
    const month = MONTH_NAMES[withMonthName[2].toLowerCase()];

    if (month) {
      const result = toIsoDate(
        Number(withMonthName[3]),
        month,
        Number(withMonthName[1]),
      );

      if (result) {
        return result;
      }
    }
  }

  return null;
}

export function findMerchant(lines: string[]): string | null {
  // The store name is usually one of the first lines that has real words in it
  for (const line of lines.slice(0, 6)) {
    const letters = line.replace(/[^A-Za-z]/g, "");

    if (letters.length >= 3) {
      return line.trim().slice(0, 60);
    }
  }

  return null;
}

export function parseReceipt(text: string): ParsedReceipt {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  return {
    amount: findAmount(lines),
    date: findDate(text),
    merchant: findMerchant(lines),
  };
}
