# 06. Kelola Warna (Colors)

**URL:** `/admin/dashboard/colors`

Menu ini untuk mengelola **master daftar warna** yang bisa dipakai sebagai
varian produk. Warna bersifat **store-wide** — artinya sekali ditambah,
bisa dipakai di produk manapun.

## Kenapa Butuh Master Warna?

- Konsistensi: warna "Black" tidak akan jadi "BLACK" di produk A dan "black" di produk B.
- Hex code tersimpan → swatch warna yang konsisten di katalog.
- Gampang ditambah/dihapus tanpa ubah produk satu per satu.

## Halaman List Colors

Tampilan grid semua warna yang terdaftar. Setiap kartu warna menampilkan:
- **Swatch** (kotak warna)
- **Name** (nama warna, contoh: `Black`, `Tan`, `Ivory`)
- **Hex** (kode warna, contoh: `#000000`)
- Tombol **Delete**

## A. Tambah Warna Baru

1. Di kolom/form **Add Color**:
   - **Color Name**: nama warna (contoh: `Olive Green`).
     Gunakan **huruf kapital di awal kata** (Title Case).
   - **Hex Value**: kode warna dalam format `#RRGGBB` (contoh: `#556B2F`).
2. Klik **Save** atau tekan Enter.
3. Warna langsung muncul di grid.

### Cara Dapatkan Hex Code

**Kalau punya foto referensi:**
- Pakai tools online seperti `imagecolorpicker.com` — upload foto, klik titik warna,
  copy hex code.

**Kalau tahu nama warna umum:**
- Google: `black hex code` → `#000000`
- Google: `navy blue hex` → `#000080`

**Dari designer/owner:**
- Minta file brand guide, cari hex code di sana.

### Penamaan Warna yang Baik

| ✅ Bagus | ❌ Kurang Baik |
|----------|----------------|
| `Black` | `BLACK` (all caps) |
| `Tan` | `tan` (lowercase) |
| `Ivory White` | `Ivory/White` (pakai slash) |
| `Olive Green` | `Olive` (ambigu, olive bisa beda-beda) |
| `Navy Blue` | `Biru Dongker` (campur bahasa) |

## B. Hapus Warna

1. Klik tombol **Delete** di kartu warna.
2. Konfirmasi di popup.

### Warna Tidak Bisa Dihapus Kalau...

Sistem akan menolak dengan pesan:
> `Color is used by X active product(s).`

Artinya warna tersebut **masih dipakai di produk aktif**. Solusi:

1. Buka menu **Products**.
2. Cari produk yang pakai warna tersebut (filter / search).
3. Ubah warna produk ke warna lain, atau archive produknya.
4. Kembali ke halaman Colors → coba delete lagi.

## Aturan Penting

- **Jangan buat warna duplikat.** Cek dulu sebelum tambah (misal: `Tan` sudah ada,
  jangan tambah `Tan Brown` kalau warnanya sama).
- **Konsisten dengan nama yang standar**: English, Title Case, deskriptif tapi ringkas.
- **Hex code wajib ada** — tidak boleh kosong.
- **Delete warna = hati-hati** karena mempengaruhi tampilan swatch di produk.

## Troubleshooting

| Masalah | Solusi |
|---------|--------|
| "Color name and hex value are required" | Kedua field harus diisi |
| Warna sudah save tapi tidak muncul di form produk | Refresh halaman products/new |
| Swatch di katalog tidak sesuai warna asli | Edit hex code, cek ulang nilai RGB |
| Tidak bisa delete: "used by X products" | Ganti warna di produk terkait dulu |

## Catatan Teknis

- Warna disimpan di tabel `Color` dengan kolom `name` (unique) dan `hex`.
- Warna muncul sebagai dropdown di form **Create/Edit Product**.
- Perubahan warna di sini **tidak retroaktif** — produk yang sudah pakai warna lama
  tetap pakai nama warna versi lama (kecuali di-edit manual).
