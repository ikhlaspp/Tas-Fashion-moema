import { describe, it, expect } from "vitest";
import { buildVariantSku, colorToSkuSuffix } from "@/lib/sku";

describe("colorToSkuSuffix", () => {
  it("uppercases and takes first 3 letters of single word", () => {
    expect(colorToSkuSuffix("Gray")).toBe("GRY");
    expect(colorToSkuSuffix("Black")).toBe("BLK");
  });

  it("takes initials of multi-word colors", () => {
    expect(colorToSkuSuffix("Pine Brown")).toBe("PB");
    expect(colorToSkuSuffix("Dark Olive Green")).toBe("DOG");
  });

  it("strips non-letters", () => {
    expect(colorToSkuSuffix("Rose #1")).toBe("ROS");
  });

  it("returns XXX for empty/symbol-only strings", () => {
    expect(colorToSkuSuffix("")).toBe("XXX");
    expect(colorToSkuSuffix("###")).toBe("XXX");
  });
});

describe("buildVariantSku", () => {
  it("joins modelSku and suffix with a hyphen", () => {
    expect(buildVariantSku("Y2001", "Gray")).toBe("Y2001-GRY");
    expect(buildVariantSku("Y2001", "Black")).toBe("Y2001-BLK");
    expect(buildVariantSku("Y2001", "Pine Brown")).toBe("Y2001-PB");
  });
});
