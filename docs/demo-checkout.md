# Demo login dan pembayaran

## Menjalankan preview

Dengan konfigurasi environment proyek yang biasa dipakai (termasuk `AUTH_SECRET`), jalankan `npm run dev:demo`, lalu buka `/login` atau lanjutkan checkout dari keranjang. Gunakan tombol **Continue with Demo Account** atau isi form dengan data contoh. Konfigurasi Supabase proyek tetap diperlukan untuk katalog produk asli.

Untuk preview deployment, set `COMMERCE_DEMO=true` di environment server. Tanpa flag ini, halaman demo mengembalikan 404, ikon akun demo disembunyikan, dan checkout tetap menggunakan WhatsApp. Flag tersebut bukan aktivasi gateway produksi.

## Fitur

- Login dan daftar simulasi; tidak membuat akun atau menyimpan/memeriksa kata sandi.
- Keranjang tetap ada setelah diarahkan ke login, lalu kembali ke checkout.
- Checkout menggunakan form, layout, ringkasan, dan tombol mobile lama.
- Pembayaran QRIS/virtual account berupa ilustrasi tanpa rekening/QR pembayaran nyata.
- Simulasi menunggu, berhasil, gagal, kedaluwarsa, serta pembayaran ulang.
- Daftar/detail pesanan, refresh halaman, dan logout.
- Identitas dan pesanan contoh disimpan dalam `sessionStorage` per tab. Ini bukan autentikasi atau penyimpanan transaksi yang aman untuk produksi.
- Data demo tidak masuk ke server, tabel pesanan, stok, atau dashboard admin.

Navbar, footer, font global, warna, Input dan Button memakai komponen lama. Tidak ada perubahan tema global.

## Pengujian

- `npm run typecheck`
- `npm run lint`
- `npm test`
- `npm run test:e2e:demo`

Suite demo menjalankan server terpisah di port 3100 dengan keranjang contoh lokal, tanpa backend Supabase. Pada Windows menggunakan Edge yang sudah terpasang; sistem lain menggunakan Chromium Playwright (`npx playwright install chromium`). Channel dapat ditentukan melalui `PLAYWRIGHT_CHANNEL`.

Screenshot desktop/mobile tersimpan di folder `test-results/commerce-demo-checkout-*/`. Suite memeriksa alur pembayaran ulang, refresh, pergantian akun, keranjang kosong setelah checkout, redirect login, dan tidak adanya request POST.

Gateway, login pelanggan asli, webhook, ongkir nyata, serta perubahan database masih merupakan tahap berikutnya.

## Hasil verifikasi — 28 Oktober 2026

- TypeScript: lolos.
- Unit test: 98 lolos, 16 file.
- Lint seluruh proyek: tanpa error; empat warning pada form admin yang sudah ada.
- Browser demo: empat pengujian lolos, desktop dan emulasi mobile di Edge.
- Screenshot login, checkout, pembayaran, dan detail pesanan diperiksa. Komponen serta layout checkout lama digunakan kembali.
- Build produksi dan transaksi gateway asli belum diuji; pekerjaan ini adalah preview UI.
