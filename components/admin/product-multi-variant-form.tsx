// components/admin/product-multi-variant-form.tsx
"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PRODUCT_CATEGORIES } from "@/lib/product-categories";
import { createProductVariantsAction } from "@/lib/admin-actions";
import type { ColorEntry } from "@/services/database/color.repository";
import { resizeImagesForUpload } from "@/lib/image-utils";
import { Trash2, Plus, Loader2 } from "lucide-react";
import Image from "next/image";

const variantSchema = z.object({
  color: z.string().min(1, "Color required"),
  price: z.number().int().positive("Price must be positive"),
  stock: z.number().int().nonnegative("Stock cannot be negative"),
});

const formSchema = z.object({
  baseName: z.string().min(1, "Model name required"),
  sku: z.string().min(1, "SKU required"),
  dimensions: z.string().min(1, "Dimensions required"),
  category: z.string().nullable(),
  description: z.string().min(1, "Description required"),
  variants: z.array(variantSchema).min(1, "Add at least one color"),
});

type FormData = z.infer<typeof formSchema>;

type VariantImages = Record<number, File[]>;

type Props = {
  existingBaseNames?: string[];
  colors?: ColorEntry[];
  sharedByBaseName?: Record<string, { sku: string; dimensions: string; category: string | null; description: string }>;
};

export function ProductMultiVariantForm({ existingBaseNames = [], colors = [], sharedByBaseName = {} }: Props) {
  const [variantImages, setVariantImages] = useState<VariantImages>({});
  const [variantImagePreviews, setVariantImagePreviews] = useState<Record<number, string[]>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [compressingIndices, setCompressingIndices] = useState<Set<number>>(new Set());
  const [isLocked, setIsLocked] = useState(false);
  const wasLockedRef = useRef(false);

  const variantImagePreviewsRef = useRef(variantImagePreviews);
  variantImagePreviewsRef.current = variantImagePreviews;

  useEffect(() => {
    return () => {
      Object.values(variantImagePreviewsRef.current).flat().forEach(url => {
        if (url.startsWith("blob:")) URL.revokeObjectURL(url);
      });
    };
  }, []); // empty deps — runs cleanup on unmount using ref for latest value

  const { register, control, handleSubmit, setValue, watch, formState: { errors, isSubmitting } } =
    useForm<FormData>({
      resolver: zodResolver(formSchema),
      defaultValues: {
        baseName: "",
        sku: "",
        dimensions: "",
        category: null,
        description: "",
        variants: [{ color: "", price: 0, stock: 0 }],
      },
    });

  const { fields, append, remove } = useFieldArray({ control, name: "variants" });

  const watchedBaseName = watch("baseName");

  useEffect(() => {
    const shared = sharedByBaseName[watchedBaseName?.trim() ?? ""];
    if (shared) {
      setValue("sku", shared.sku);
      setValue("dimensions", shared.dimensions);
      setValue("category", shared.category ?? "");
      setValue("description", shared.description);
      setIsLocked(true);
      wasLockedRef.current = true;
    } else {
      if (wasLockedRef.current) {
        setValue("sku", "");
        setValue("dimensions", "");
        setValue("category", null);
        setValue("description", "");
        wasLockedRef.current = false;
      }
      setIsLocked(false);
    }
  }, [watchedBaseName, sharedByBaseName, setValue]);

  const handleVariantImageChange = useCallback(async (
    idx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (!e.target.files || e.target.files.length === 0) return;
    setCompressingIndices(prev => new Set(prev).add(idx));
    try {
      const arr = Array.from(e.target.files);
      const results = await resizeImagesForUpload(arr);
      const newFiles = results.map(r => r.file);
      const newPreviews = newFiles.map(f => URL.createObjectURL(f));
      setVariantImages(prev => ({
        ...prev,
        [idx]: [...(prev[idx] ?? []), ...newFiles],
      }));
      setVariantImagePreviews(prev => ({
        ...prev,
        [idx]: [...(prev[idx] ?? []), ...newPreviews],
      }));
    } finally {
      setCompressingIndices(prev => { const next = new Set(prev); next.delete(idx); return next; });
      e.target.value = "";
    }
  }, []);

  const removeVariantImage = useCallback((idx: number, imgIdx: number) => {
    setVariantImages(prev => ({
      ...prev,
      [idx]: (prev[idx] ?? []).filter((_, i) => i !== imgIdx),
    }));
    setVariantImagePreviews(prev => {
      const previews = prev[idx] ?? [];
      const url = previews[imgIdx];
      if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
      return {
        ...prev,
        [idx]: previews.filter((_, i) => i !== imgIdx),
      };
    });
  }, []);

  const removeVariant = useCallback((idx: number) => {
    // Revoke blob URLs for the variant being removed
    (variantImagePreviews[idx] ?? []).forEach(url => {
      if (url.startsWith("blob:")) URL.revokeObjectURL(url);
    });
    // Reindex: shift all keys above idx down by 1
    const reindex = <T,>(map: Record<number, T>): Record<number, T> => {
      const next: Record<number, T> = {};
      Object.keys(map).forEach(k => {
        const n = Number(k);
        if (n < idx) next[n] = map[n];
        else if (n > idx) next[n - 1] = map[n];
        // n === idx is dropped
      });
      return next;
    };
    setVariantImages(prev => reindex(prev));
    setVariantImagePreviews(prev => reindex(prev));
    remove(idx);
  }, [remove, variantImages, variantImagePreviews]);

  const onSubmit = async (data: FormData) => {
    setErrorMsg(null);

    for (let i = 0; i < data.variants.length; i++) {
      if (!variantImages[i] || variantImages[i].length === 0) {
        setErrorMsg(`Variant "${data.variants[i].color || `#${i + 1}`}" needs at least one image.`);
        return;
      }
    }

    const fd = new FormData();
    fd.append("baseName", data.baseName);
    fd.append("sku", data.sku);
    fd.append("dimensions", data.dimensions);
    fd.append("category", data.category || "");
    fd.append("description", data.description);

    const meta = data.variants.map(v => ({
      color: v.color,
      price: String(v.price),
      stock: String(v.stock),
    }));
    fd.append("variantsMeta", JSON.stringify(meta));

    data.variants.forEach((_, i) => {
      (variantImages[i] ?? []).forEach(file => {
        fd.append(`variant-${i}-images`, file);
      });
    });

    const result = await createProductVariantsAction(fd);
    if (result.success) {
      window.location.href = "/admin/dashboard/products";
    } else {
      setErrorMsg(result.error || "Failed to save variants.");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-12 pb-20">
      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700 font-medium animate-in fade-in duration-300">
          {errorMsg}
        </div>
      )}

      {/* MODEL INFO */}
      <section className="space-y-6">
        <div className="border-b pb-2">
          <h2 className="text-lg font-semibold tracking-tight">Model Information</h2>
          <p className="text-sm text-muted-foreground">Shared across every color variant below.</p>
        </div>

        {isLocked && (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 flex items-center justify-between gap-4">
            <span>
              Using shared model data from existing variants. Fields are locked — unlock to override (won&apos;t update existing variants).
            </span>
            <button type="button" className="underline font-medium shrink-0" onClick={() => setIsLocked(false)}>
              Unlock
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <Label htmlFor="baseName" className="text-sm font-medium">Model Name</Label>
            <Input
              id="baseName"
              {...register("baseName")}
              list="basename-suggestions"
              className="h-10"
              placeholder="e.g. Athena"
              autoComplete="off"
            />
            {existingBaseNames.length > 0 && (
              <datalist id="basename-suggestions">
                {existingBaseNames.map(n => <option key={n} value={n} />)}
              </datalist>
            )}
            <p className="text-xs text-muted-foreground">The model name shared across all color variants.</p>
            {errors.baseName && <p className="text-red-500 text-xs font-medium">{errors.baseName.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="sku" className="text-sm font-medium">SKU / Product Code</Label>
            <Input id="sku" {...register("sku")} readOnly={isLocked} className={`h-10 ${isLocked ? "bg-muted cursor-not-allowed" : ""}`} placeholder="e.g. Y2001" />
            {errors.sku && <p className="text-red-500 text-xs font-medium">{errors.sku.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="dimensions" className="text-sm font-medium">Dimensions</Label>
            <Input id="dimensions" {...register("dimensions")} readOnly={isLocked} className={`h-10 ${isLocked ? "bg-muted cursor-not-allowed" : ""}`} placeholder="e.g. 45 cm x 45 cm" />
            {errors.dimensions && <p className="text-red-500 text-xs font-medium">{errors.dimensions.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="category" className="text-sm font-medium">Category</Label>
            <select
              id="category"
              {...register("category")}
              disabled={isLocked}
              className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${isLocked ? "bg-muted cursor-not-allowed" : ""}`}
            >
              <option value="">— Select Category —</option>
              {PRODUCT_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="description" className="text-sm font-medium">Product Description</Label>
          <Textarea
            id="description"
            {...register("description")}
            readOnly={isLocked}
            className={`min-h-[120px] p-4 text-sm resize-y rounded-md ${isLocked ? "bg-muted cursor-not-allowed" : ""}`}
            placeholder="Describe the materials, hardware, and usage context..."
          />
          {errors.description && <p className="text-red-500 text-xs font-medium">{errors.description.message}</p>}
        </div>
      </section>

      {/* VARIANTS */}
      <section className="space-y-6">
        <div className="border-b pb-2 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Color Variants</h2>
            <p className="text-sm text-muted-foreground">Each color creates its own product row.</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => append({ color: "", price: 0, stock: 0 })}
          >
            <Plus className="w-4 h-4 mr-2" /> Add color
          </Button>
        </div>

        <div className="space-y-6">
          {fields.map((field, idx) => {
            const watchedColor = watch(`variants.${idx}.color`);
            return (
              <div key={field.id} className="border rounded-lg p-6 space-y-4 bg-muted/20">
                <div className="flex items-center justify-between">
                  <h3 className="font-medium text-sm">
                    Variant {idx + 1}{watchedColor ? ` — ${watchedColor}` : ""}
                  </h3>
                  {fields.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeVariant(idx)}
                      aria-label={`Remove variant ${idx + 1}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>

                {/* Color Picker */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">
                    Color Variant
                    {watchedColor && (
                      <span className="ml-2 font-normal text-muted-foreground">— {watchedColor}</span>
                    )}
                  </Label>
                  <input type="hidden" {...register(`variants.${idx}.color`)} />
                  {colors.length === 0 && (
                    <p className="text-xs text-amber-600">
                      No colors found. <a href="/admin/dashboard/colors" className="underline">Add colors first</a>.
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {colors.map(({ name, hex }) => {
                      const isSelected = watchedColor === name;
                      return (
                        <button
                          key={name}
                          type="button"
                          title={name}
                          onClick={() => setValue(`variants.${idx}.color`, name, { shouldValidate: true })}
                          className={`h-8 w-8 rounded-full border-2 transition-all shrink-0 ${
                            isSelected
                              ? "border-foreground ring-2 ring-offset-2 ring-foreground scale-110"
                              : "border-gray-300 hover:scale-110 hover:border-gray-500"
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      );
                    })}
                  </div>
                  {errors.variants?.[idx]?.color && (
                    <p className="text-red-500 text-xs font-medium">{errors.variants[idx]?.color?.message}</p>
                  )}
                </div>

                {/* Price + Stock */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Price (IDR)</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">Rp</span>
                      <Input
                        type="number"
                        {...register(`variants.${idx}.price`, { valueAsNumber: true })}
                        className="pl-9 h-10 font-medium"
                      />
                    </div>
                    {errors.variants?.[idx]?.price && (
                      <p className="text-red-500 text-xs font-medium">{errors.variants[idx]?.price?.message}</p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Available Stock</Label>
                    <Input
                      type="number"
                      {...register(`variants.${idx}.stock`, { valueAsNumber: true })}
                      className="h-10 font-medium"
                    />
                    {errors.variants?.[idx]?.stock && (
                      <p className="text-red-500 text-xs font-medium">{errors.variants[idx]?.stock?.message}</p>
                    )}
                  </div>
                </div>

                {/* Images */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Product Images</Label>
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
                    {(variantImagePreviews[idx] ?? []).map((url, imgIdx) => (
                      <div key={imgIdx} className="relative group aspect-3/4 bg-muted rounded-md overflow-hidden border border-border">
                        <Image
                          src={url}
                          alt={`Variant ${idx + 1} image ${imgIdx + 1}`}
                          fill
                          className="object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        {imgIdx === 0 && (
                          <div className="absolute bottom-0 left-0 right-0 bg-primary/90 text-primary-foreground text-[10px] font-medium py-1 text-center">
                            Primary
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-start justify-end p-1.5">
                          <button
                            type="button"
                            onClick={() => removeVariantImage(idx, imgIdx)}
                            className="bg-background/90 hover:bg-background text-foreground rounded-md p-1.5 transition-colors shadow-sm"
                            aria-label="Remove image"
                          >
                            <Trash2 className="w-3 h-3 text-red-500" />
                          </button>
                        </div>
                      </div>
                    ))}

                    <label className={`
                      flex flex-col items-center justify-center aspect-3/4 border-2 border-dashed border-muted-foreground/25 rounded-md
                      cursor-pointer hover:bg-muted/50 hover:border-muted-foreground/50 transition-colors group
                      ${compressingIndices.has(idx) ? "pointer-events-none opacity-50" : ""}
                    `}>
                      {compressingIndices.has(idx) ? (
                        <Loader2 className="w-5 h-5 text-muted-foreground animate-spin" />
                      ) : (
                        <>
                          <Plus className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors" />
                          <span className="text-xs text-muted-foreground mt-1">Add Image</span>
                        </>
                      )}
                      <input
                        type="file"
                        multiple
                        accept="image/*"
                        className="hidden"
                        disabled={compressingIndices.has(idx)}
                        onChange={(e) => handleVariantImageChange(idx, e)}
                      />
                    </label>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="pt-6 border-t flex justify-end gap-4">
        <Button
          type="submit"
          disabled={isSubmitting || compressingIndices.size > 0}
          className="w-full sm:w-auto h-10 px-8 rounded-md font-medium transition-all"
        >
          {compressingIndices.size > 0
            ? "Compressing Images..."
            : isSubmitting
              ? "Saving..."
              : `Create ${fields.length} Variant${fields.length > 1 ? "s" : ""}`}
        </Button>
      </div>
    </form>
  );
}
