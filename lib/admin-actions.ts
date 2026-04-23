"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { compare, hash } from "bcryptjs";
import { auth, signOut } from "@/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import * as productService from "@/services/product.service";
import * as orderService from "@/services/order.service";
import { AppError } from "@/lib/errors";
import { PRODUCT_CATEGORIES } from "@/lib/product-categories";

const productCategorySchema = z.enum(PRODUCT_CATEGORIES);
const trimmedString = (message: string) =>
  z.string().trim().min(1, message);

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
  price: z.preprocess((a) => parseInt(z.string().parse(a), 10), z.number().int().positive("Price must be positive")),
  stock: z.preprocess((a) => parseInt(z.string().parse(a), 10), z.number().int().nonnegative("Stock cannot be negative")),
});

const createProductSchema = baseProductSchema.extend({
  newImages: z.array(z.instanceof(File)).min(1, "At least one product image is required"),
});

const updateProductSchema = baseProductSchema.extend({
  id: z.string().min(1, "Product ID is missing."),
  newImages: z.array(z.instanceof(File)).optional(),
  existingImages: z.array(z.string().trim().min(1)).optional(),
}).refine(
  (data) => (data.existingImages?.length ?? 0) + (data.newImages?.length ?? 0) > 0,
  { message: "At least one product image is required" }
);

const variantItemSchema = z.object({
  color: trimmedString("Color is required for each variant"),
  price: z.preprocess((a) => parseInt(z.string().parse(a), 10), z.number().int().positive("Price must be positive")),
  stock: z.preprocess((a) => parseInt(z.string().parse(a), 10), z.number().int().nonnegative("Stock cannot be negative")),
  images: z.array(z.instanceof(File)).min(1, "Each variant needs at least one image"),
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
  variants: z.array(variantItemSchema).min(1, "Add at least one color variant"),
});

export async function createProductVariantsAction(formData: FormData) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  const baseName = formData.get("baseName") as string;
  const sku = formData.get("sku") as string;
  const dimensions = formData.get("dimensions") as string;
  const category = (formData.get("category") as string) || null;
  const description = formData.get("description") as string;
  const variantsJson = formData.get("variantsMeta") as string;

  let variantsMeta: Array<{ color: string; price: string; stock: string }> = [];
  try {
    variantsMeta = JSON.parse(variantsJson);
  } catch {
    return { success: false, error: "Invalid variant data." };
  }

  const variants = variantsMeta.map((meta, i) => ({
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
  orderId: z.string(),
  paymentStatus: z.enum(['pending', 'paid', 'failed']),
  shippingStatus: z.enum(['idle', 'processing', 'shipped', 'delivered']),
  trackingNumber: z.string().nullable().optional(),
});

type AdminActionResult = {
  success: boolean;
  error?: string;
};

const ADMIN_SESSION_ERROR = "Your session has expired. Please sign in again.";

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

  const existingImages: string[] = existingImagesJson ? JSON.parse(existingImagesJson) : [];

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

  const id = formData.get("productId") as string;

  if (!id) {
    return { success: false, error: "Product ID is missing." };
  }

  try {
    await productService.deleteProduct(id);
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

  const id = formData.get("productId") as string;

  if (!id) {
    return { success: false, error: "Product ID is missing." };
  }

  try {
    await productService.archiveProduct(id);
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

  const id = formData.get("productId") as string;

  if (!id) {
    return { success: false, error: "Product ID is missing." };
  }

  try {
    await productService.unarchiveProduct(id);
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
    currentPassword: z.string().min(1, "Password lama wajib diisi"),
    newPassword: z.string().min(10, "Password baru minimal 10 karakter"),
    confirmPassword: z.string().min(1, "Konfirmasi password wajib diisi"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Konfirmasi password tidak cocok",
    path: ["confirmPassword"],
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    message: "Password baru harus beda dari password lama",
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
  const rl = rateLimit(`changePw:${session.user.id}:${ip}`, {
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
    return { success: false, error: "Password lama salah." };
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

  const name = (formData.get("name") as string)?.trim();
  const hex  = (formData.get("hex")  as string)?.trim();

  if (!name || !hex) {
    return { success: false, error: "Color name and hex value are required." };
  }

  try {
    await createColorRepo(name, hex);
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

  try {
    const result = await deleteColorRepo(id);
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
  id: z.string().optional(),
  title: z.string().min(1, "Title is required"),
  subtitle: z.string().nullable().default(null),
  link_url: z.string().min(1, "Link URL is required"),
  position: z.preprocess((a) => parseInt(z.string().parse(a), 10), z.number().int().nonnegative()),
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

  try {
    await showcaseService.createShowcase({
      title: parsed.data.title,
      subtitle: parsed.data.subtitle,
      link_url: parsed.data.link_url,
      position: parsed.data.position,
      is_active: parsed.data.is_active,
      image,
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

  try {
    await showcaseService.updateShowcase({
      id: parsed.data.id!,
      title: parsed.data.title,
      subtitle: parsed.data.subtitle,
      link_url: parsed.data.link_url,
      position: parsed.data.position,
      is_active: parsed.data.is_active,
      image: image && image.size > 0 ? image : undefined,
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

  const id = formData.get("showcaseId") as string;

  if (!id) {
    return { success: false, error: "Showcase ID is missing." };
  }

  try {
    await showcaseService.deleteShowcase(id);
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
