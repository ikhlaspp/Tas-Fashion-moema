"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { compare, hash } from "bcryptjs";
import { auth, signOut } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import * as productService from "@/services/product.service";
import * as orderService from "@/services/order.service";
import { AppError } from "@/lib/errors";
import { PRODUCT_CATEGORIES } from "@/lib/product-categories";
import {
  existingProductImageUrlSchema,
  imageFileSchema,
  imageFilesSchema,
} from "@/lib/validations/image";

const productCategorySchema = z.enum(PRODUCT_CATEGORIES);
const productIdSchema = z.string().uuid("Invalid product ID");
const trimmedString = (message: string) =>
  z.string().trim().min(1, message).max(1_000, "Value is too long");
const integerFromForm = (schema: z.ZodNumber) =>
  z.preprocess((value) => {
    if (typeof value !== "string" || !/^\d+$/.test(value.trim())) return value;
    return Number(value);
  }, schema);

const baseProductSchema = z.object({
  name: trimmedString("Product name is required"),
  baseName: trimmedString("Base name (Model) is required"),
  sku: trimmedString("SKU/Code is required"),
  color: trimmedString("Color is required"),
  dimensions: trimmedString("Dimensions are required"),
  category: z.preprocess((value) => {
    if (typeof value !== "string") {
      return null;
    }

    const normalized = value.trim();
    return normalized === "" ? null : normalized;
  }, productCategorySchema.nullable().default(null)),
  description: trimmedString("Description is required"),
  price: integerFromForm(z.number().int().positive("Price must be positive").max(2_000_000_000)),
  stock: integerFromForm(z.number().int().nonnegative("Stock cannot be negative").max(1_000_000)),
});

const createProductSchema = baseProductSchema.extend({
  newImages: imageFilesSchema.min(1, "At least one product image is required"),
});

const updateProductSchema = baseProductSchema.extend({
  id: z.string().uuid("Invalid product ID"),
  newImages: imageFilesSchema.optional(),
  existingImages: z.array(existingProductImageUrlSchema).max(12).optional(),
}).refine(
  (data) => (data.existingImages?.length ?? 0) + (data.newImages?.length ?? 0) > 0,
  { message: "At least one product image is required" }
);

const variantItemSchema = z.object({
  color: trimmedString("Color is required for each variant"),
  price: integerFromForm(z.number().int().positive("Price must be positive").max(2_000_000_000)),
  stock: integerFromForm(z.number().int().nonnegative("Stock cannot be negative").max(1_000_000)),
  images: imageFilesSchema.min(1, "Each variant needs at least one image"),
});

const createProductVariantsSchema = z.object({
  baseName: trimmedString("Model name is required"),
  sku: trimmedString("SKU is required"),
  dimensions: trimmedString("Dimensions are required"),
  category: z.preprocess((value) => {
    if (typeof value !== "string") return null;
    const n = value.trim();
    return n === "" ? null : n;
  }, productCategorySchema.nullable().default(null)),
  description: trimmedString("Description is required"),
  variants: z.array(variantItemSchema).min(1, "Add at least one color variant").max(20),
});

const variantMetadataSchema = z.array(z.object({
  color: z.string(),
  price: z.string(),
  stock: z.string(),
}).strict()).min(1).max(20);

export async function createProductVariantsAction(formData: FormData) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  const baseName = formData.get("baseName") as string;
  const sku = formData.get("sku") as string;
  const dimensions = formData.get("dimensions") as string;
  const category = (formData.get("category") as string) || null;
  const description = formData.get("description") as string;
  const variantsJson = formData.get("variantsMeta") as string;

  let decodedVariants: unknown;
  try {
    decodedVariants = JSON.parse(variantsJson);
  } catch {
    return { success: false, error: "Invalid variant data." };
  }

  const parsedMetadata = variantMetadataSchema.safeParse(decodedVariants);
  if (!parsedMetadata.success) {
    return { success: false, error: "Invalid variant data." };
  }

  const variants = parsedMetadata.data.map((meta, i) => ({
    color: meta.color,
    price: meta.price,
    stock: meta.stock,
    images: (formData.getAll(`variant-${i}-images`) as File[]).filter(f => f.size > 0),
  }));

  const parsed = createProductVariantsSchema.safeParse({
    baseName, sku, dimensions, category, description, variants,
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0].message };
  }

  try {
    await productService.createProductVariants(parsed.data);
  } catch (error: unknown) {
    console.error(error);
    if (error instanceof AppError) return { success: false, error: error.message };
    if (error instanceof Error) return { success: false, error: error.message || "Failed to create variants." };
    return { success: false, error: "Failed to create variants." };
  }

  revalidatePath("/admin/dashboard/products");
  revalidatePath("/catalog");
  revalidatePath("/");
  return { success: true };
}

// Zod schema for order status update
const orderStatusSchema = z.object({
  orderId: z.string().uuid("Invalid order ID"),
  paymentStatus: z.enum(['pending', 'paid', 'failed']),
  shippingStatus: z.enum(['idle', 'processing', 'shipped', 'delivered']),
  trackingNumber: z.string().trim().max(100).nullable().optional(),
});

type AdminActionResult = {
  success: boolean;
  error?: string;
};

const ADMIN_SESSION_ERROR = "Sesi berakhir. Silakan masuk kembali.";

async function requireAdminSession(): Promise<AdminActionResult | null> {
  const session = await auth();

  if (!session?.user?.id) {
    return { success: false, error: ADMIN_SESSION_ERROR };
  }

  return null;
}

export async function createProduct(formData: FormData) {
  const authError = await requireAdminSession();
  if (authError) {
    return authError;
  }

  const name = formData.get("name") as string;
  const baseName = formData.get("baseName") as string;
  const sku = formData.get("sku") as string;
  const color = formData.get("color") as string;
  const dimensions = formData.get("dimensions") as string;
  const categoryRaw = formData.get("category") as string;
  const category = categoryRaw || null;
  const description = formData.get("description") as string;
  const price = formData.get("price") as string;
  const stock = formData.get("stock") as string;
  const newImages = formData.getAll("newImages") as File[];

  const parsed = createProductSchema.safeParse({
    name,
    baseName,
    sku,
    color,
    dimensions,
    category,
    description,
    price,
    stock,
    newImages: newImages.filter(file => file.size > 0),
  });

  if (!parsed.success) {
    const errorMsg = parsed.error.issues[0].message || "Invalid product data";
    return { success: false, error: errorMsg };
  }

  try {
    await productService.createProduct({
      name: parsed.data.name,
      baseName: parsed.data.baseName,
      sku: parsed.data.sku,
      color: parsed.data.color,
      dimensions: parsed.data.dimensions,
      category: parsed.data.category,
      description: parsed.data.description,
      price: parsed.data.price,
      stock: parsed.data.stock,
      images: parsed.data.newImages,
    });
  } catch (error: unknown) {
    console.error(error);

    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }

    if (error instanceof Error) {
      return { success: false, error: error.message || "Failed to create product." };
    }

    return { success: false, error: "Failed to create product." };
  }

  revalidatePath('/admin/dashboard/products');
  revalidatePath('/catalog');
  revalidatePath('/');
  return { success: true };
}

export async function updateProduct(formData: FormData) {
  const authError = await requireAdminSession();
  if (authError) {
    return authError;
  }

  const id = formData.get("id") as string;
  const name = formData.get("name") as string;
  const baseName = formData.get("baseName") as string;
  const sku = formData.get("sku") as string;
  const color = formData.get("color") as string;
  const dimensions = formData.get("dimensions") as string;
  const categoryRaw = formData.get("category") as string;
  const category = categoryRaw || null;
  const description = formData.get("description") as string;
  const price = formData.get("price") as string;
  const stock = formData.get("stock") as string;
  const newImages = formData.getAll("newImages") as File[];
  const existingImagesJson = formData.get("existingImages") as string;

  let existingImages: unknown = [];
  try {
    existingImages = existingImagesJson ? JSON.parse(existingImagesJson) : [];
  } catch {
    return { success: false, error: "Invalid existing image data." };
  }

  const parsed = updateProductSchema.safeParse({
    id,
    name,
    baseName,
    sku,
    color,
    dimensions,
    category,
    description,
    price,
    stock,
    newImages: newImages.filter(file => file.size > 0),
    existingImages: existingImages,
  });

  if (!parsed.success) {
    const errorMsg = parsed.error.issues[0].message || "Invalid product data";
    return { success: false, error: errorMsg };
  }

  try {
    await productService.updateProduct({
      id: parsed.data.id!,
      name: parsed.data.name,
      baseName: parsed.data.baseName,
      sku: parsed.data.sku,
      color: parsed.data.color,
      dimensions: parsed.data.dimensions,
      category: parsed.data.category,
      description: parsed.data.description,
      price: parsed.data.price,
      stock: parsed.data.stock,
      images: parsed.data.newImages || [],
      existingImages: parsed.data.existingImages,
    });
  } catch (error: unknown) {
    console.error(error);

    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }

    if (error instanceof Error) {
      return { success: false, error: error.message || "Failed to update product." };
    }

    return { success: false, error: "Failed to update product." };
  }

  revalidatePath('/admin/dashboard/products');
  revalidatePath('/catalog');
  const productSlug = parsed.data.name.toLowerCase().replace(/ /g, '-'); // Simple slug fallback
  revalidatePath(`/product/${productSlug}`);
  return { success: true };
}

export async function deleteProduct(prevState: unknown, formData: FormData) {
  const authError = await requireAdminSession();
  if (authError) {
    return authError;
  }

  const parsedId = productIdSchema.safeParse(formData.get("productId"));
  if (!parsedId.success) return { success: false, error: parsedId.error.issues[0].message };

  try {
    await productService.deleteProduct(parsedId.data);
  } catch (error: unknown) {
    console.error(error);

    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }

    return { success: false, error: "Failed to delete product." };
  }

  revalidatePath('/admin/dashboard/products');
  revalidatePath('/catalog');
  revalidatePath('/');
  return { success: true };
}

export async function archiveProduct(prevState: unknown, formData: FormData) {
  const authError = await requireAdminSession();
  if (authError) {
    return authError;
  }

  const parsedId = productIdSchema.safeParse(formData.get("productId"));
  if (!parsedId.success) return { success: false, error: parsedId.error.issues[0].message };

  try {
    await productService.archiveProduct(parsedId.data);
  } catch (error: unknown) {
    console.error(error);

    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }

    return { success: false, error: "Failed to archive product." };
  }

  revalidatePath('/admin/dashboard/products');
  revalidatePath('/catalog');
  revalidatePath('/');
  return { success: true };
}

export async function unarchiveProduct(prevState: unknown, formData: FormData) {
  const authError = await requireAdminSession();
  if (authError) {
    return authError;
  }

  const parsedId = productIdSchema.safeParse(formData.get("productId"));
  if (!parsedId.success) return { success: false, error: parsedId.error.issues[0].message };

  try {
    await productService.unarchiveProduct(parsedId.data);
  } catch (error: unknown) {
    console.error(error);

    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }

    return { success: false, error: "Failed to unarchive product." };
  }

  revalidatePath('/admin/dashboard/products');
  revalidatePath('/catalog');
  revalidatePath('/');
  return { success: true };
}

export async function updateOrderStatus(
  prevState: AdminActionResult | undefined,
  formData: FormData
): Promise<AdminActionResult> {
  const authError = await requireAdminSession();
  if (authError) {
    return authError;
  }

  const orderId = formData.get("orderId") as string;
  const paymentStatus = formData.get("paymentStatus") as string;
  const shippingStatus = formData.get("shippingStatus") as string;
  const trackingNumber = formData.get("trackingNumber") as string;

  const parsed = orderStatusSchema.safeParse({
    orderId,
    paymentStatus,
    shippingStatus,
    trackingNumber: trackingNumber || null,
  });

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0].message || "Invalid order status data.",
    };
  }

  try {
    await orderService.updateOrderStatus(parsed.data.orderId, {
      paymentStatus: parsed.data.paymentStatus,
      shippingStatus: parsed.data.shippingStatus,
      trackingNumber: parsed.data.trackingNumber ?? null,
    });
  } catch (error: unknown) {
    console.error("Failed to update order status:", error);

    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }

    if (error instanceof Error) {
      return { success: false, error: error.message || "Failed to update order status." };
    }

    return { success: false, error: "Failed to update order status." };
  }

  revalidatePath(`/admin/dashboard/orders/${orderId}`);
  revalidatePath('/admin/dashboard/orders');
  return { success: true };
}

// =============================================
// ACCOUNT ACTIONS
// =============================================

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi"),
    newPassword: z.string().min(10, "Kata sandi baru minimal 10 karakter"),
    confirmPassword: z.string().min(1, "Konfirmasi kata sandi wajib diisi"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Konfirmasi kata sandi tidak cocok",
    path: ["confirmPassword"],
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    message: "Kata sandi baru harus berbeda dari kata sandi saat ini",
    path: ["newPassword"],
  });

export async function changePassword(
  _prev: AdminActionResult | undefined,
  formData: FormData
): Promise<AdminActionResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: ADMIN_SESSION_ERROR };
  }

  const ip = await getClientIp();
  const rl = await rateLimit(`changePw:${session.user.id}:${ip}`, {
    limit: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (!rl.ok) {
    return {
      success: false,
      error: `Terlalu banyak percobaan. Coba lagi dalam ${rl.retryAfterSec} detik.`,
    };
  }

  const parsed = changePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0].message };
  }

  const { data: user, error: fetchError } = await supabaseAdmin
    .from("AdminUser")
    .select("id, passwordHash")
    .eq("id", session.user.id)
    .single();

  if (fetchError || !user) {
    return { success: false, error: "Akun tidak ditemukan." };
  }

  const valid = await compare(parsed.data.currentPassword, user.passwordHash);
  if (!valid) {
    return { success: false, error: "Kata sandi saat ini salah." };
  }

  const newHash = await hash(parsed.data.newPassword, 10);
  const { error: updateError } = await supabaseAdmin
    .from("AdminUser")
    .update({ passwordHash: newHash })
    .eq("id", user.id);

  if (updateError) {
    console.error("changePassword update failed:", updateError);
    return {
      success: false,
      error: "Terjadi kesalahan saat menyimpan. Coba lagi atau hubungi developer jika masalah berlanjut.",
    };
  }

  // Force re-login so any other active sessions are invalidated from user's POV.
  await signOut({ redirectTo: "/admin/login" });
  return { success: true };
}

// =============================================
// COLOR ACTIONS
// =============================================
import {
  createColor as createColorRepo,
  deleteColor as deleteColorRepo,
} from "@/services/database/color.repository";

export async function createColorAction(
  formData: FormData
): Promise<{ success: boolean; error?: string }> {
  const authError = await requireAdminSession();
  if (authError) {
    return authError;
  }

  const colorInput = z.object({
    name: z.string().trim().min(1).max(80),
    hex: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, "Invalid hex color"),
  }).safeParse({ name: formData.get("name"), hex: formData.get("hex") });

  if (!colorInput.success) {
    return { success: false, error: colorInput.error.issues[0].message };
  }

  try {
    await createColorRepo(colorInput.data.name, colorInput.data.hex);
  } catch (error: unknown) {
    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }

    if (error instanceof Error) {
      return { success: false, error: error.message || "Failed to save color." };
    }

    return { success: false, error: "Failed to save color." };
  }

  revalidatePath('/admin/dashboard/colors');
  revalidatePath('/admin/dashboard/products/new');
  revalidatePath('/', 'layout');
  return { success: true };
}

export async function deleteColorAction(
  id: string
): Promise<{ success: boolean; error?: string; usedBy?: string[] }> {
  const authError = await requireAdminSession();
  if (authError) {
    return authError;
  }

  const parsedId = z.string().uuid("Invalid color ID").safeParse(id);
  if (!parsedId.success) return { success: false, error: parsedId.error.issues[0].message };

  try {
    const result = await deleteColorRepo(parsedId.data);
    if (result !== null) {
      return {
        success: false,
        usedBy: result.usedBy,
        error: `Color is used by ${result.usedBy.length} active product(s).`,
      };
    }
  } catch (error: unknown) {
    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }

    if (error instanceof Error) {
      return { success: false, error: error.message || "Failed to delete color." };
    }

    return { success: false, error: "Failed to delete color." };
  }

  revalidatePath('/admin/dashboard/colors');
  revalidatePath('/admin/dashboard/products/new');
  revalidatePath('/', 'layout');
  return { success: true };
}

// =============================================
// SHOWCASE ACTIONS
// =============================================
import * as showcaseService from "@/services/showcase.service";

const showcaseSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1, "Title is required").max(160),
  subtitle: z.string().trim().max(300).nullable().default(null),
  link_url: z.string().trim().max(500).refine(
    (value) => value.startsWith("/") && !value.startsWith("//"),
    "Link must be an internal path starting with /",
  ),
  position: integerFromForm(z.number().int().nonnegative().max(100)),
  is_active: z.boolean().default(true),
});

export async function createShowcase(formData: FormData) {
  const authError = await requireAdminSession();
  if (authError) {
    return authError;
  }

  const title = formData.get("title") as string;
  const subtitleRaw = formData.get("subtitle") as string;
  const subtitle = subtitleRaw || null;
  const link_url = formData.get("link_url") as string;
  const position = formData.get("position") as string;
  const is_active = formData.get("is_active") === "true";
  const image = formData.get("image") as File;

  const parsed = showcaseSchema.safeParse({
    title,
    subtitle,
    link_url,
    position,
    is_active,
  });

  if (!parsed.success) {
    return { success: false, error: "Invalid showcase data: " + parsed.error.issues[0].message };
  }

  if (!image || image.size === 0) {
    return { success: false, error: "Showcase image is required." };
  }
  const parsedImage = imageFileSchema.safeParse(image);
  if (!parsedImage.success) {
    return { success: false, error: parsedImage.error.issues[0].message };
  }

  try {
    await showcaseService.createShowcase({
      title: parsed.data.title,
      subtitle: parsed.data.subtitle,
      link_url: parsed.data.link_url,
      position: parsed.data.position,
      is_active: parsed.data.is_active,
      image: parsedImage.data,
    });
  } catch (error: unknown) {
    console.error(error);

    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }

    if (error instanceof Error) {
      return { success: false, error: error.message || "Failed to create showcase." };
    }

    return { success: false, error: "Failed to create showcase." };
  }

  revalidatePath('/admin/dashboard/showcase');
  revalidatePath('/');
  return { success: true };
}

export async function updateShowcase(formData: FormData) {
  const authError = await requireAdminSession();
  if (authError) {
    return authError;
  }

  const id = formData.get("id") as string;
  const title = formData.get("title") as string;
  const subtitleRaw = formData.get("subtitle") as string;
  const subtitle = subtitleRaw || null;
  const link_url = formData.get("link_url") as string;
  const position = formData.get("position") as string;
  const is_active = formData.get("is_active") === "true";
  const image = formData.get("image") as File | null;

  const parsed = showcaseSchema.safeParse({
    id,
    title,
    subtitle,
    link_url,
    position,
    is_active,
  });

  if (!parsed.success) {
    return { success: false, error: "Invalid showcase data: " + parsed.error.issues[0].message };
  }

  const parsedImage = image && image.size > 0 ? imageFileSchema.safeParse(image) : null;
  if (parsedImage && !parsedImage.success) {
    return { success: false, error: parsedImage.error.issues[0].message };
  }

  try {
    await showcaseService.updateShowcase({
      id: parsed.data.id!,
      title: parsed.data.title,
      subtitle: parsed.data.subtitle,
      link_url: parsed.data.link_url,
      position: parsed.data.position,
      is_active: parsed.data.is_active,
      image: parsedImage?.success ? parsedImage.data : undefined,
    });
  } catch (error: unknown) {
    console.error(error);

    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }

    if (error instanceof Error) {
      return { success: false, error: error.message || "Failed to update showcase." };
    }

    return { success: false, error: "Failed to update showcase." };
  }

  revalidatePath('/admin/dashboard/showcase');
  revalidatePath('/');
  return { success: true };
}

export async function deleteShowcase(prevState: unknown, formData: FormData) {
  const authError = await requireAdminSession();
  if (authError) {
    return authError;
  }

  const parsedId = z.string().uuid("Invalid showcase ID").safeParse(formData.get("showcaseId"));
  if (!parsedId.success) return { success: false, error: parsedId.error.issues[0].message };

  try {
    await showcaseService.deleteShowcase(parsedId.data);
  } catch (error: unknown) {
    console.error(error);

    if (error instanceof AppError) {
      return { success: false, error: error.message };
    }

    return { success: false, error: "Failed to delete showcase." };
  }

  revalidatePath('/admin/dashboard/showcase');
  revalidatePath('/');
  return { success: true };
}
