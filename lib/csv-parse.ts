import { parse } from "csv-parse/sync";

export type CsvRow = {
  rowNumber: number;
  name: string;
  price: number;
  sku: string;
  color: string;
  dimensions: string;
  stock: number;
  description: string | null;
};

function parsePriceIdr(raw: string): number {
  // "659,900.00" format: remove commas, parse float, drop decimals
  const cleaned = raw.replace(/,/g, "").trim();
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

function parseStock(raw: string): number {
  const match = raw.trim().match(/^(\d+)/);
  return match ? parseInt(match[1], 10) : 0;
}

export function parseSheetCsv(csvText: string): CsvRow[] {
  const records = parse(csvText, {
    skip_empty_lines: false,
    relax_column_count: true,
  }) as string[][];

  const rows: CsvRow[] = [];
  let currentDescription: string | null = null;
  let lastRowWasSeparator = true;
  let headerSkipped = false;

  for (const record of records) {
    const cells = record.map((c) => (c ?? "").trim());
    const isSeparator = cells.every((c) => c === "");
    if (isSeparator) {
      lastRowWasSeparator = true;
      currentDescription = null;
      continue;
    }

    if (!headerSkipped) {
      headerSkipped = true;
      if (cells[2]?.toLowerCase() === "harga") {
        continue;
      }
    }

    if (cells[5]?.toUpperCase() === "TOTAL") continue;

    const name = cells[1] ?? "";
    if (!name) continue;

    const description = cells[8] || null;
    if (lastRowWasSeparator && description) {
      currentDescription = description;
    }
    lastRowWasSeparator = false;

    rows.push({
      rowNumber: parseInt(cells[0] || "0", 10) || 0,
      name,
      price: parsePriceIdr(cells[2] ?? ""),
      sku: (cells[3] ?? "").trim(),
      color: (cells[4] ?? "").trim(),
      dimensions: (cells[5] ?? "").trim(),
      stock: parseStock(cells[6] ?? ""),
      description: description || currentDescription,
    });
  }

  return rows;
}

export function filterByFirstWord(rows: CsvRow[], firstWord: string): CsvRow[] {
  const needle = firstWord.trim().toLowerCase();
  return rows.filter((r) => {
    const first = r.name.trim().split(/\s+/)[0] ?? "";
    return first.toLowerCase() === needle;
  });
}
