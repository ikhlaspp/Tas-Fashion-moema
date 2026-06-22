import { z } from "zod";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGES_PER_VARIANT = 8;

const supportedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const productImageOrigin = new URL(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://invalid.local",
).origin;

export const imageFileSchema = z
  .instanceof(File)
  .refine((file) => file.size > 0, "Image file is empty")
  .refine((file) => file.size <= MAX_IMAGE_BYTES, "Each image must be 5 MB or smaller")
  .refine(
    (file) => supportedMimeTypes.has(file.type),
    "Only JPEG, PNG, and WebP images are allowed",
  );

export const imageFilesSchema = z
  .array(imageFileSchema)
  .max(MAX_IMAGES_PER_VARIANT, `Maximum ${MAX_IMAGES_PER_VARIANT} images per variant`);

export const existingProductImageUrlSchema = z.string().url().max(2_000).refine((value) => {
  const url = new URL(value);
  return url.protocol === "https:"
    && url.origin === productImageOrigin
    && url.pathname.startsWith("/storage/v1/object/public/product-images/");
}, "Invalid product image URL");
