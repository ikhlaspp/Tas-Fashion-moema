# 09. Security Deployment & Verification

Dokumen ini untuk developer/deployer, bukan staff operasional harian.

## Urutan deployment wajib

1. Backup database Supabase.
2. Jalankan migration `005_fix_decrement_stock_rpc_id_cast.sql` jika belum pernah diterapkan.
3. Jalankan migration `006_secure_order_pipeline.sql` melalui Supabase SQL Editor.
4. Pastikan seluruh statement selesai tanpa error.
5. Deploy aplikasi dari `main`.
6. Jalankan smoke test satu order kecil di environment QA/staging.

Migration database harus dijalankan sebelum deploy supaya checkout memakai satu
transaksi, idempotency, shared rate limit, dan pengurangan stok saat payment `paid`.
Aplikasi sengaja fail-closed: checkout dan perubahan status order tidak akan menulis
data sampai migration tersedia. Ini mencegah order parsial, duplikat, dan status stok
yang ambigu selama rollout.

## Checklist setelah deploy

- Order baru berstatus `pending` dan tidak langsung mengurangi stok.
- Mengulangi request dengan idempotency key yang sama tidak membuat order kedua.
- Harga `OrderItem` sama dengan harga database, bukan harga dari browser.
- Quantity `0`, pecahan, negatif, lebih dari 20, dan product ID invalid ditolak.
- Mengubah payment ke `paid` mengurangi stok tepat satu kali.
- Mengubah order paid yang belum dikirim ke `failed` mengembalikan stok tepat satu kali.
- Admin route tanpa session redirect ke `/admin/login`.
- Response HTML memiliki header `Content-Security-Policy` dengan nonce.
- `pnpm audit --prod` tidak memiliki advisory High/Critical.

## Rollback

Jika aplikasi perlu di-rollback, jangan hapus kolom atau function migration 006.
Kolom tambahan bersifat backward-compatible. Rollback aplikasi saja, lalu audit
order yang dibuat selama window rollback sebelum mengubah stok manual.
