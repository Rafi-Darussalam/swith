# ADR-004: Usulan Integrasi iPaymu (Sandbox), Adapter Escrow, & Rekening Pencairan Pemasok

- **Status:** `Proposed` (Draft — belum disetujui tim, masih dapat berubah)
- **Konteks:** `003-project-scope.md` mewajibkan pembayaran barang berbayar memakai konsep _escrow_ lewat penyedia pembayaran berlisensi (sandbox) dan platform tidak memegang uang sendiri. Epic E4 membutuhkan checkout, webhook terverifikasi, _payout_ ke Pemasok (`US-403`, `US-406`), dan _refund_ ke Peminta (`US-402`, `US-405`).
- **Pernyataan Masalah:** Penyedia pembayaran sandbox mana yang dipilih dan bagaimana menangani tujuan pencairan dana Pemasok yang belum didefinisikan di `US-103`/`US-105`?
- **Keputusan (Usulan):**
  1. Menggunakan **iPaymu (sandbox)** melalui antarmuka terisolasi `PaymentGatewayAdapter` di modul `Order & Escrow` agar penyedia tetap mudah diganti bila tim memilih vendor lain.
  2. **Checkout & Webhook Notify:** Memanggil API iPaymu sandbox sesuai `total_amount` terkunci (`SR-401-02`), dan memverifikasi callback notify secara _fail-closed_ + idempotensi `webhook_events` (`SR-402-03`, `SR-402-04`, `SR-402-05`).
  3. **Payout & Refund:** Memanggil endpoint iPaymu sandbox bila tersedia; jika endpoint payout/refund sandbox terbatas, adapter dapat memakai **mode simulasi teraudit (_sandbox mock_)** yang tetap menjalankan state machine `escrow_settlements` dan _idempotency key_.
  4. **Tujuan Pencairan Dana Pemasok:** Mengusulkan penambahan field privat `payout_channel`, `payout_account_number`, dan `payout_account_holder` pada `supplier_profile_submissions` (hanya dilihat pemilik & Admin, tidak tampil di halaman publik per `SR-027`).
- **Alternatif yang Dipertimbangkan:** _Xendit Sandbox_ atau _Midtrans Sandbox_; _akun tujuan simulasi tetap_ tanpa penambahan field rekening di profil Pemasok.
- **Konsekuensi:** Bila usulan field rekening Pemasok disetujui tim, `003-acceptance-criteria.md` (`US-103`, `US-105`) perlu disinkronkan pada pembaruan dokumen persyaratan berikutnya.
- **Persyaratan Terkait:** `003-project-scope.md`, `US-103`, `US-105`, `US-402`, `US-403`, `US-405`, `US-406`, `SR-027`, `SR-402-03`, `SR-402-04`, `SR-402-05`.
