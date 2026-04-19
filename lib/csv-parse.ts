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

export function parseSheetCsv(_csvText: string): CsvRow[] {
  throw new Error("not implemented");
}

export function filterByFirstWord(_rows: CsvRow[], _firstWord: string): CsvRow[] {
  throw new Error("not implemented");
}
