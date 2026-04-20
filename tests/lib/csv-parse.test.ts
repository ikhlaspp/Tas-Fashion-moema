import { describe, it, expect } from "vitest";
import { parseSheetCsv, filterByFirstWord } from "@/lib/csv-parse";

const SAMPLE = ` , ,Harga,Kode,Warna,Ukuran,Jumlah,,
1,Joanna Gray,"659,900.00",Y1886,Gray,45 cm x 45 cm,3 Pcs,,
2,Joanna Pine brown,"659,900.00",Y1886,Pine Brown,45 cm x 45 cm,3 Pcs,,
,,,,,,,,
4,Althea Brown,"785,900.00",B2039,Brown,45 cm x 30 cm,3 Pcs,,bahan kulit premium
5,Althea Mustard green,"785,900.00",B2039,Mustard Green,45 cm x 30 cm,3 Pcs,,
,,,,,,,,
24,Kalila Zaitun,Barang rusak,8401,Zaitun,35 cm x 38 cm,1 Pcs,,
`;

describe("parseSheetCsv", () => {
  it("parses rows and skips group separators + header", () => {
    const rows = parseSheetCsv(SAMPLE);
    expect(rows).toHaveLength(5);
    expect(rows[0].name).toBe("Joanna Gray");
    expect(rows[0].sku).toBe("Y1886");
  });

  it("parses Indonesian-locale price to integer IDR", () => {
    const rows = parseSheetCsv(SAMPLE);
    expect(rows[0].price).toBe(659900);
    expect(rows[2].price).toBe(785900);
  });

  it("parses stock from 'N Pcs' formats", () => {
    const rows = parseSheetCsv(SAMPLE);
    expect(rows[0].stock).toBe(3);
    expect(rows[4].stock).toBe(1);
  });

  it("propagates description from first row of group to siblings", () => {
    const rows = parseSheetCsv(SAMPLE);
    expect(rows[2].description).toBe("bahan kulit premium");
    expect(rows[3].description).toBe("bahan kulit premium");
  });

  it("leaves description null for groups with no description row", () => {
    const rows = parseSheetCsv(SAMPLE);
    expect(rows[0].description).toBeNull();
    expect(rows[1].description).toBeNull();
  });

  it("treats non-numeric price as 0 (e.g. 'Barang rusak')", () => {
    const rows = parseSheetCsv(SAMPLE);
    expect(rows[4].price).toBe(0);
  });

  it("trims whitespace from sku/color (CSV has trailing spaces)", () => {
    const withSpaces = ` , ,Harga,Kode,Warna,Ukuran,Jumlah,,
1,Foo Red,"100,000.00",B2039 ,Wine Red,30 cm,1 Pcs,,
`;
    const rows = parseSheetCsv(withSpaces);
    expect(rows[0].sku).toBe("B2039");
  });
});

describe("filterByFirstWord", () => {
  it("matches case-insensitively on the first word of Nama", () => {
    const rows = parseSheetCsv(SAMPLE);
    const joanna = filterByFirstWord(rows, "joanna");
    expect(joanna).toHaveLength(2);
    expect(joanna.every((r) => r.name.startsWith("Joanna"))).toBe(true);
  });

  it("returns empty array if no match", () => {
    const rows = parseSheetCsv(SAMPLE);
    expect(filterByFirstWord(rows, "missing")).toEqual([]);
  });
});
