import { describe, it, expect, vi, beforeEach } from "vitest";
import * as productRepo from "./database/product.repository";
import * as storageService from "./storage.service";
import { createProductVariants } from "./product.service";

vi.mock("./database/product.repository");
vi.mock("./storage.service");

describe("createProductVariants", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(storageService.uploadProductImages).mockResolvedValue(["https://x/1.webp"]);
    vi.mocked(productRepo.createProduct).mockImplementation(async (p) => ({
      ...p, id: "id", createdAt: "", updatedAt: "",
    } as never));
  });

  it("creates one DB row per variant sharing model-level fields", async () => {
    const fakeFile = new File(["x"], "x.webp", { type: "image/webp" });
    await createProductVariants({
      baseName: "Athena",
      sku: "Y2001",
      dimensions: "30 cm x 20 cm",
      category: "Totes",
      description: "A premium tote.",
      variants: [
        { color: "Gray",  price: 1500000, stock: 5, images: [fakeFile] },
        { color: "Black", price: 1500000, stock: 3, images: [fakeFile] },
      ],
    });
    expect(productRepo.createProduct).toHaveBeenCalledTimes(2);
    const firstArg = vi.mocked(productRepo.createProduct).mock.calls[0][0];
    const secondArg = vi.mocked(productRepo.createProduct).mock.calls[1][0];
    expect(firstArg.baseName).toBe("Athena");
    expect(firstArg.color).toBe("Gray");
    expect(secondArg.color).toBe("Black");
    expect(firstArg.dimensions).toBe(secondArg.dimensions);
  });

  it("rejects if variants array is empty", async () => {
    await expect(
      createProductVariants({
        baseName: "Athena", sku: "Y2001", dimensions: "x", category: null,
        description: "d", variants: [],
      })
    ).rejects.toThrow(/at least one variant/i);
  });

  it("rejects duplicate colors in the same submit", async () => {
    const f = new File(["x"], "x.webp");
    await expect(
      createProductVariants({
        baseName: "Athena", sku: "Y2001", dimensions: "x", category: null,
        description: "d",
        variants: [
          { color: "Gray", price: 1, stock: 1, images: [f] },
          { color: "Gray", price: 1, stock: 1, images: [f] },
        ],
      })
    ).rejects.toThrow(/duplicate color/i);
  });
});
