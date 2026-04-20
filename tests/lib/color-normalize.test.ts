import { describe, it, expect } from "vitest";
import { normalizeColor, colorFromFolder } from "@/lib/color-normalize";

describe("normalizeColor", () => {
  it("title-cases single-word colors", () => {
    expect(normalizeColor("black")).toBe("Black");
    expect(normalizeColor("COFFEE")).toBe("Coffee");
  });

  it("applies alias dictionary", () => {
    expect(normalizeColor("coffe")).toBe("Coffee");
    expect(normalizeColor("Grey")).toBe("Gray");
    expect(normalizeColor("anggola")).toBe("Angola");
    expect(normalizeColor("cappucino")).toBe("Cappuccino");
  });

  it("collapses whitespace and title-cases multi-word", () => {
    expect(normalizeColor("  pine   brown ")).toBe("Pine Brown");
    expect(normalizeColor("red anggola")).toBe("Red Angola");
  });
});

describe("colorFromFolder", () => {
  it("strips model prefix case-insensitively", () => {
    expect(colorFromFolder("Hazel Gold", "Hazel")).toBe("Gold");
    expect(colorFromFolder("hazel black", "Hazel")).toBe("Black");
    expect(colorFromFolder("hazel red anggola", "Hazel")).toBe("Red Angola");
  });

  it("returns normalized color when folder has no prefix", () => {
    expect(colorFromFolder("Gold", "Hazel")).toBe("Gold");
  });

  it("handles extra whitespace", () => {
    expect(colorFromFolder("  Hazel   Ebony  ", "Hazel")).toBe("Ebony");
  });
});
