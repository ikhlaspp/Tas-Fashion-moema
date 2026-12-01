# Pembayaran Midtrans Sandbox

Checkout pada folder `Tas-Fashion-moema` sekarang memakai Midtrans Snap Redirect. Pilihan QRIS/VA lokal, tombol konfirmasi lunas, dan checkout WhatsApp sudah diganti. Metode pembayaran dipilih di halaman Midtrans. Data pesanan lama tidak dihapus.

## Konfigurasi

1. Pada Supabase SQL Editor, jalankan `supabase/migrations/007_midtrans_sandbox.sql` setelah migrasi `006_secure_order_pipeline.sql`. Migrasi menambah tabel privat MidtransPayment dan fungsi pembaruan status/pengiriman.
2. Pada Midtrans Dashboard, pilih **Sandbox**, lalu **Settings > Access Keys**. Masukkan Server Key Sandbox ke `.env.local`:

```dotenv
MIDTRANS_SERVER_KEY=SB-Mid-server-ISI_KEY_ANDA
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Konfigurasi Supabase dan `AUTH_SECRET` yang sudah ada juga diperlukan. Jangan menaruh Server Key pada variabel `NEXT_PUBLIC_*`. Snap Redirect tidak memerlukan Client Key atau Snap.js di browser.

3. Jalankan `npm run dev:demo` untuk mempertahankan login presentasi yang sudah ada, atau `npm run dev` untuk checkout tamu. Mulai ulang server setelah mengubah env.
4. Untuk webhook, gunakan domain HTTPS publik/tunnel ke aplikasi lokal. Atur **Payment Notification URL** pada Midtrans menjadi `https://DOMAIN/api/payments/midtrans/notification`. Sesuaikan `NEXT_PUBLIC_APP_URL` dengan domain tersebut agar pengguna kembali ke browser/origin yang menyimpan cookie pesanan. Localhost tidak dapat menerima webhook Midtrans.
5. Checkout produk yang ada di database, klik **Bayar dengan Midtrans**, lalu selesaikan pembayaran menggunakan simulator Sandbox resmi. Setelah kembali, klik **Periksa status pembayaran**. Pemeriksaan ini juga bekerja tanpa webhook selama aplikasi dapat mengakses Midtrans.

## Perilaku dan batas pengujian

- Harga dan jumlah akhir dihitung oleh RPC database, bukan dari harga yang dikirim browser.
- Pesanan dan tautan Snap disimpan di server. Percobaan ulang memakai ID pesanan yang sama; Midtrans menolak charge duplikat untuk ID yang sama.
- Status dari callback/browser tidak dipercaya. Server mengambil status langsung dari Midtrans, mencocokkan ID dan nominal, lalu memperbarui pesanan dalam transaksi database. Notifikasi berulang tidak memotong stok dua kali.
- Status lunas tidak dapat diubah dari UI pelanggan atau formulir admin. Admin tetap dapat memperbarui pengiriman.
- Akses detail pesanan menggunakan cookie HttpOnly bertanda tangan selama 30 hari. Riwayat pada browser lain belum didukung. Login presentasi lama masih merupakan login lokal, bukan autentikasi pelanggan produksi.
- Stok mengikuti pipeline lama: dipotong saat lunas. Jika stok habis ketika pembayaran dikonfirmasi, sinkronisasi gagal dan perlu penyelesaian admin; reservasi stok dan refund otomatis tidak termasuk integrasi Sandbox ini.
- Jika Midtrans berhasil membuat transaksi tetapi penyimpanan tautannya gagal, ID yang sama tetap mencegah charge ganda. Periksa transaksi di dashboard Midtrans; jangan mengubah status menjadi lunas secara manual.
- Tidak ada transaksi nyata. Endpoint Sandbox dikunci pada kode.

Dokumentasi: https://docs.midtrans.com/docs/snap-snap-integration-guide dan https://docs.midtrans.com/docs/access-keys. Implementasi memverifikasi status lewat API langsung, sehingga tidak bergantung pada kesamaan Server Key dan Signature Secret Key.

## Validasi implementasi (22 November 2026)

- 112 tes unit lulus, termasuk nominal tidak sesuai, status capture/fraud challenge, sandbox-only key, dan URL tujuan pembayaran.
- TypeScript dan ESLint pada perubahan lulus.
- Empat tes UI pembayaran dengan respons API tiruan lulus pada desktop/mobile: status berasal dari server, kontrol pembayaran lama hilang, refresh status, dan penolakan akses. Dua tes login lama juga lulus pada pengujian awal. Proses Playwright dihentikan setelah hasil tes keluar karena teardown server lokal Windows tidak selesai.
- Migrasi belum dijalankan pada database dan transaksi belum diuji ke Midtrans langsung. Server Key Sandbox belum tersedia.
