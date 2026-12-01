import { ProductForm } from "@/components/admin/product-form";
import { getUniqueBaseNames } from "@/services/database/product.repository";
import { getAllColors } from "@/services/database/color.repository";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { Product } from "@/lib/types";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { requireAdmin } from "@/lib/admin-auth";

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;

  const [existingBaseNames, colors, { data: product, error }] = await Promise.all([
    getUniqueBaseNames(),
    getAllColors(),
    supabaseAdmin.from("Produk").select('*').eq('id', id).single(),
  ]);

  if (error || !product) {
    console.error("Error fetching product for edit:", error);
    return <div className="text-center py-10 text-muted-foreground">Produk tidak ditemukan atau belum dapat dimuat.</div>;
  }

  const initialData: Product = {
    id: product.id,
    name: product.name,
    slug: product.slug,
    description: product.description,
    price: product.price,
    stock: product.stock,
    images: product.images,
    baseName: product.base_name || product.name,
    sku: product.sku,
    color: product.color,
    dimensions: product.dimensions,
    category: product.category ?? null,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
    is_archived: product.is_archived ?? false,
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild className="h-8 w-8 rounded-md">
          <Link href="/admin/dashboard/products">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Ubah Produk</h1>
          <p className="text-sm text-muted-foreground font-mono">{initialData.name}</p>
        </div>
      </div>

      <div className="bg-background rounded-xl border shadow-sm p-6">
        <ProductForm initialData={initialData} existingBaseNames={existingBaseNames} colors={colors} />
      </div>
    </div>
  );
}
