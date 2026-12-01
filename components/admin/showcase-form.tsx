"use client";
import { displayLabel } from "@/lib/display-labels";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { createShowcase, updateShowcase } from "@/lib/admin-actions";
import { Showcase } from "@/lib/types";
import { Upload, X, Loader2, CheckCircle2, Monitor, LayoutGrid, Crop } from "lucide-react";
import { resizeImageForUpload, formatFileSize } from "@/lib/image-utils";
import ImageCropper from "@/components/admin/image-cropper";

const CATEGORY_OPTIONS = [
  { label: "Semua Produk", value: "/catalog" },
  { label: "Totes", value: "/catalog?category=totes" },
  { label: "Shoulder Bags", value: "/catalog?category=shoulder-bags" },
  { label: "Crossbody", value: "/catalog?category=crossbody" },
  { label: "Mini Bags", value: "/catalog?category=mini-bags" },
  { label: "Clutches", value: "/catalog?category=clutches" },
  { label: "New Arrivals", value: "/catalog?category=new-arrivals" },
];

type ShowcaseType = "hero" | "category";

interface ShowcaseFormProps {
  initialData?: Showcase;
  existingHeroId?: string | null;
}

export default function ShowcaseForm({ initialData, existingHeroId }: ShowcaseFormProps) {
  const isEditMode = !!initialData;
  const initialType: ShowcaseType = initialData?.position === 0 ? "hero" : "category";
  const router = useRouter();

  const [showcaseType, setShowcaseType] = useState<ShowcaseType>(initialType);
  const [preview, setPreview] = useState<string | null>(
    initialData?.image_url || null
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isActive, setIsActive] = useState(initialData?.is_active ?? true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [originalSize, setOriginalSize] = useState<number | null>(null);
  const [compressedSize, setCompressedSize] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Cropper state
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [rawFile, setRawFile] = useState<File | null>(null);

  const isHero = showcaseType === "hero";
  const hasExistingHero = !!existingHeroId && existingHeroId !== initialData?.id;
  const cropAspect = isHero ? 16 / 9 : 4 / 3;

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Store raw file and open cropper
    setRawFile(file);
    setOriginalSize(file.size);
    const url = URL.createObjectURL(file);
    setCropSrc(url);
  };

  const handleCropComplete = async (croppedBlob: Blob) => {
    // Clean up crop source URL
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setCropSrc(null);

    setIsCompressing(true);
    try {
      const croppedFile = new File(
        [croppedBlob],
        rawFile?.name.replace(/\.[^/.]+$/, ".jpg") || "cropped.jpg",
        { type: "image/jpeg" }
      );

      const resizedFile = await resizeImageForUpload(croppedFile);
      setSelectedFile(resizedFile);
      setCompressedSize(resizedFile.size);

      const reader = new FileReader();
      reader.onloadend = () => setPreview(reader.result as string);
      reader.readAsDataURL(resizedFile);
    } catch (error) {
      console.error("Compression error:", error);
      // Fallback: use cropped blob directly
      const fallbackFile = new File([croppedBlob], "cropped.jpg", { type: "image/jpeg" });
      setSelectedFile(fallbackFile);
      const reader = new FileReader();
      reader.onloadend = () => setPreview(reader.result as string);
      reader.readAsDataURL(fallbackFile);
    } finally {
      setIsCompressing(false);
      setRawFile(null);
    }
  };

  const handleCropCancel = () => {
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setCropSrc(null);
    setRawFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleRecrop = () => {
    // Re-open file picker for a new crop
    fileInputRef.current?.click();
  };

  const clearImage = () => {
    setPreview(null);
    setSelectedFile(null);
    setOriginalSize(null);
    setCompressedSize(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (formData: FormData) => {
    setIsSubmitting(true);
    formData.set("is_active", isActive ? "true" : "false");

    if (isHero) {
      formData.set("position", "0");
    }

    if (selectedFile) {
      formData.set("image", selectedFile);
    }

    setSubmitError(null);
    try {
      const result = isEditMode
        ? await updateShowcase(formData)
        : await createShowcase(formData);

      if (!result.success) {
        setSubmitError(result.error || "Banner belum berhasil disimpan.");
        setIsSubmitting(false);
        return;
      }

      router.push("/admin/dashboard/showcase");
      router.refresh();
    } catch (error) {
      console.error(error);
      const message = error instanceof Error ? error.message : "Banner belum berhasil disimpan.";
      if (message.includes("Body exceeded") || message.includes("body size")) {
        setSubmitError("Ukuran gambar terlalu besar. Coba gunakan gambar dengan resolusi lebih kecil.");
      } else {
        setSubmitError(message);
      }
      setIsSubmitting(false);
    }
  };

  return (
    <>
      {/* Crop Modal */}
      {cropSrc && (
        <ImageCropper
          imageSrc={cropSrc}
          aspect={cropAspect}
          onCropComplete={handleCropComplete}
          onCancel={handleCropCancel}
        />
      )}

      <form action={handleSubmit} className="space-y-8 max-w-2xl">
        {isEditMode && <input type="hidden" name="id" value={initialData.id} />}

        {/* Type Selector */}
        <div className="space-y-3">
          <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500">
            Jenis *
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setShowcaseType("hero")}
              className={`flex items-center gap-3 p-4 rounded-xl border-2 transition-all text-left ${
                isHero
                  ? "border-neutral-900 bg-neutral-50"
                  : "border-neutral-200 hover:border-neutral-300"
              }`}
            >
              <Monitor className={`h-5 w-5 ${isHero ? "text-neutral-900" : "text-neutral-400"}`} />
              <div>
                <p className={`text-sm font-semibold ${isHero ? "text-neutral-900" : "text-neutral-600"}`}>
                  Banner Utama
                </p>
                <p className="text-xs text-neutral-400">
                  Banner penuh pada beranda
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setShowcaseType("category")}
              className={`flex items-center gap-3 p-4 rounded-xl border-2 transition-all text-left ${
                !isHero
                  ? "border-neutral-900 bg-neutral-50"
                  : "border-neutral-200 hover:border-neutral-300"
              }`}
            >
              <LayoutGrid className={`h-5 w-5 ${!isHero ? "text-neutral-900" : "text-neutral-400"}`} />
              <div>
                <p className={`text-sm font-semibold ${!isHero ? "text-neutral-900" : "text-neutral-600"}`}>
                  Banner Kategori
                </p>
                <p className="text-xs text-neutral-400">
                  Banner kategori di bawah banner utama
                </p>
              </div>
            </button>
          </div>
          {isHero && hasExistingHero && (
            <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              Banner utama sudah tersedia. Banner ini akan menggantikan banner utama sebelumnya.
            </p>
          )}
        </div>

        {/* Image Upload */}
        <div className="space-y-3">
          <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500">
            {isHero ? "Gambar Utama *" : "Gambar Banner *"}
          </label>
          <input
            ref={fileInputRef}
            type="file"
            name="image"
            accept="image/*"
            onChange={handleImageChange}
            className="hidden"
          />
          <div className="relative">
            {preview ? (
              <div className={`relative rounded-xl overflow-hidden border border-neutral-200 bg-neutral-100 ${
                isHero ? "aspect-[16/9]" : "aspect-[4/3]"
              }`}>
                <Image
                  src={preview}
                  alt="Pratinjau banner"
                  fill
                  className="object-cover"
                />
                <button
                  type="button"
                  onClick={clearImage}
                  className="absolute top-3 right-3 p-1.5 bg-black/60 text-white rounded-full hover:bg-black/80 transition-colors"
                  disabled={isCompressing}
                >
                  <X className="h-4 w-4" />
                </button>

                {compressedSize && originalSize && (
                  <div className="absolute bottom-0 left-0 right-0 py-2 px-2 bg-gradient-to-t from-black/80 to-transparent">
                    <div className="text-white text-[10px] text-center font-medium flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="w-3 h-3 text-green-400" />
                      <span className="line-through opacity-70">{formatFileSize(originalSize)}</span>
                      <span>→</span>
                      <span>{formatFileSize(compressedSize)}</span>
                      <span className="text-green-400 ml-1">
                        (-{Math.round((1 - compressedSize / originalSize) * 100)}%)
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <label
                onClick={(e) => {
                  if (isCompressing) e.preventDefault();
                  else fileInputRef.current?.click();
                }}
                className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-neutral-300 bg-neutral-50 hover:border-neutral-400 hover:bg-neutral-100 transition-colors ${
                  isHero ? "aspect-[16/9]" : "aspect-[4/3]"
                } ${isCompressing ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
              >
                {isCompressing ? (
                  <>
                    <Loader2 className="h-8 w-8 text-neutral-400 mb-2 animate-spin" />
                    <span className="text-sm font-medium text-neutral-500">
                      Menyiapkan gambar…
                    </span>
                  </>
                ) : (
                  <>
                    <Upload className="h-8 w-8 text-neutral-400 mb-2" />
                    <span className="text-sm font-medium text-neutral-500">
                      Klik untuk mengunggah {isHero ? "hero" : "banner"} image
                    </span>
                    <span className="text-xs text-neutral-400 mt-1">
                      {isHero ? "Disarankan 1920 × 1080 piksel atau rasio 16:9" : "Disarankan 1200 × 900 piksel atau rasio 4:3"}
                    </span>
                    <span className="text-xs text-neutral-400 mt-0.5 flex items-center gap-1">
                      <Crop className="h-3 w-3" /> Potong setelah mengunggah
                    </span>
                  </>
                )}
              </label>
            )}
          </div>
          {preview && !isCompressing && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-medium text-neutral-500 underline underline-offset-4 hover:text-neutral-700"
              >
                Ganti gambar
              </button>
              <button
                type="button"
                onClick={handleRecrop}
                className="text-xs font-medium text-neutral-500 underline underline-offset-4 hover:text-neutral-700 flex items-center gap-1"
              >
                <Crop className="h-3 w-3" />
                Potong ulang
              </button>
            </div>
          )}
        </div>

        {/* Title */}
        <div className="space-y-2">
          <label
            htmlFor="title"
            className="block text-xs font-semibold uppercase tracking-wider text-neutral-500"
          >
            {isHero ? "Judul Utama *" : "Judul *"}
          </label>
          <input
            id="title"
            name="title"
            type="text"
            required
            defaultValue={initialData?.title || ""}
            placeholder={isHero ? "Contoh: Koleksi Pilihan" : "Contoh: Tas Kerja"}
            className="w-full px-4 py-3 rounded-lg border border-neutral-200 bg-white text-sm text-neutral-800 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:border-transparent transition-all"
          />
        </div>

        {/* Subtitle */}
        <div className="space-y-2">
          <label
            htmlFor="subtitle"
            className="block text-xs font-semibold uppercase tracking-wider text-neutral-500"
          >
            {isHero ? "Subjudul" : "Subjudul"}{" "}
            <span className="text-neutral-400 normal-case">(opsional)</span>
          </label>
          <input
            id="subtitle"
            name="subtitle"
            type="text"
            defaultValue={initialData?.subtitle || ""}
            placeholder={isHero ? "Contoh: Koleksi Terbaru" : "Contoh: Untuk aktivitas sehari-hari"}
            className="w-full px-4 py-3 rounded-lg border border-neutral-200 bg-white text-sm text-neutral-800 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:border-transparent transition-all"
          />
        </div>

        {/* Link URL */}
        <div className="space-y-2">
          <label
            htmlFor="link_url"
            className="block text-xs font-semibold uppercase tracking-wider text-neutral-500"
          >
            {isHero ? "Tautan Tombol *" : "Tautan Kategori *"}
          </label>
          <select
            id="link_url"
            name="link_url"
            required
            defaultValue={initialData?.link_url || ""}
            className="w-full px-4 py-3 rounded-lg border border-neutral-200 bg-white text-sm text-neutral-800 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:border-transparent transition-all"
          >
            <option value="" disabled>
              Pilih kategori tujuan
            </option>
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {displayLabel(opt.label)}
              </option>
            ))}
          </select>
        </div>

        {/* Position — only for category type */}
        {!isHero && (
          <div className="space-y-2">
            <label
              htmlFor="position"
              className="block text-xs font-semibold uppercase tracking-wider text-neutral-500"
            >
              Urutan Tampil *
            </label>
            <input
              id="position"
              name="position"
              type="number"
              required
              min={1}
              defaultValue={initialData?.position || 1}
              className="w-32 px-4 py-3 rounded-lg border border-neutral-200 bg-white text-sm text-neutral-800 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:border-transparent transition-all"
            />
            <p className="text-xs text-neutral-400">
              Angka terkecil tampil lebih dahulu. Urutan 1 menempati banner besar di kiri.
            </p>
          </div>
        )}

        {/* Active Toggle */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsActive(!isActive)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
              isActive ? "bg-emerald-500" : "bg-neutral-300"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transform transition-transform ${
                isActive ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
          <span className="text-sm font-medium text-neutral-700">
            {isActive ? "Aktif, tampil di beranda" : "Disembunyikan dari beranda"}
          </span>
        </div>

        {submitError && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700">
            {submitError}
          </div>
        )}

        {/* Submit */}
        <div className="flex items-center gap-3 pt-4 border-t border-neutral-200">
          <button
            type="submit"
            disabled={isSubmitting || isCompressing}
            className="px-6 py-3 bg-neutral-900 text-white text-xs font-semibold uppercase tracking-wider rounded-lg hover:bg-neutral-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isSubmitting
              ? "Menyimpan…"
              : isCompressing
                ? "Memproses…"
                : isEditMode
                  ? "Simpan Perubahan"
                  : "Simpan Banner"}
          </button>
          <a
            href="/admin/dashboard/showcase"
            className="px-6 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-500 hover:text-neutral-800 transition-colors"
          >
            Batal
          </a>
        </div>
      </form>
    </>
  );
}
