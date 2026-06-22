import { ProductMultiVariantForm } from "@/components/admin/product-multi-variant-form";
import { getAdminProducts } from "@/services/database/product.repository";
import { getAllColors } from "@/services/database/color.repository";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { requireAdmin } from "@/lib/admin-auth";

export default async function NewProductPage() {
  await requireAdmin();
  const [colors, allProducts] = await Promise.all([
    getAllColors(),
    getAdminProducts(),
  ]);

  const existingBaseNames = [...new Set(
    allProducts.map((p) => p.baseName).filter(Boolean) as string[]
  )].sort();

  const sharedByBaseName: Record<string, { sku: string; dimensions: string; category: string | null; description: string }> = {};
  for (const p of allProducts) {
    if (p.baseName && !sharedByBaseName[p.baseName]) {
      sharedByBaseName[p.baseName] = {
        sku: p.sku,
        dimensions: p.dimensions,
        category: p.category,
        description: p.description,
      };
    }
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild className="h-8 w-8 rounded-md">
          <Link href="/admin/dashboard/products">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Create New Product</h1>
          <p className="text-sm text-muted-foreground">Add a new item to your store inventory.</p>
        </div>
      </div>

      <div className="bg-background rounded-xl border shadow-sm p-6">
        <ProductMultiVariantForm existingBaseNames={existingBaseNames} colors={colors} sharedByBaseName={sharedByBaseName} />
      </div>
    </div>
  );
}
