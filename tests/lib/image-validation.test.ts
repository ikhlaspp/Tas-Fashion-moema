import { describe, expect, it } from "vitest";
import {
  MAX_IMAGE_BYTES,
  existingProductImageUrlSchema,
  imageFileSchema,
} from "@/lib/validations/image";

describe("image validation", () => {
  it("accepts product image URLs only from the configured Supabase bucket", () => {
    const origin = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin;
    const result = existingProductImageUrlSchema.safeParse(
      `${origin}/storage/v1/object/public/product-images/products/bag.webp`,
    );

    expect(result.success).toBe(true);
  });

  it.each([
    "https://attacker.example/storage/v1/object/public/product-images/bag.webp",
    `${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin}/storage/v1/object/public/another-bucket/bag.webp`,
    "javascript:alert(1)",
  ])("rejects untrusted existing image URL %s", (url) => {
    expect(existingProductImageUrlSchema.safeParse(url).success).toBe(false);
  });

  it("rejects unsupported image MIME types", () => {
    const file = new File(["<svg/>"], "image.svg", { type: "image/svg+xml" });
    expect(imageFileSchema.safeParse(file).success).toBe(false);
  });

  it("rejects images larger than the configured limit", () => {
    const file = new File([new Uint8Array(MAX_IMAGE_BYTES + 1)], "large.jpg", {
      type: "image/jpeg",
    });
    expect(imageFileSchema.safeParse(file).success).toBe(false);
  });
});
