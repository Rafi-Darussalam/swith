# ADR-004: Integrasi iPaymu (Sandbox), Adapter Escrow, & Tujuan Pencairan Dana Pemasok

- **Status:** `Superseded` (digantikan oleh [ADR-019](./ADR-019-xendit-payment-gateway-and-escrow.md))
- **Tanggal diterima:** 10 Desember 2026
- **Konteks:** `003-project-scope.md` mewajibkan pembayaran barang berbayar memakai konsep *escrow* lewat penyedia pembayaran berlisensi (sandbox) dan platform tidak memegang uang sendiri. Epic E4 membutuhkan checkout, webhook terverifikasi, *payout* ke Pemasok (`US-403`, `US-406`), dan *refund* ke Peminta (`US-402`, `US-405`).
- **Pernyataan Masalah:** Penyedia pembayaran sandbox mana yang dipilih dan bagaimana menangani tujuan pencairan dana Pemasok yang belum didefinisikan di `US-103`/`US-105`?
- **Keputusan:**
  1. Menggunakan **iPaymu (sandbox)** melalui antarmuka terisolasi `PaymentGatewayAdapter` di modul `order` (`ADR-001`), agar penyedia mudah diganti bila diperlukan.
  2. **Checkout dan webhook notify:** Memanggil API iPaymu sandbox sesuai `total_amount` yang terkunci (`SR-401-02`). Callback notify diverifikasi dengan tanda tangan, lalu status pembayaran dicek ke API iPaymu sebelum status pesanan berubah. Verifikasi bersifat *fail-closed* dan idempoten lewat `webhook_events` (`SR-402-03`, `SR-402-04`, `SR-402-05`).
  3. **Payout dan refund:** Memanggil endpoint iPaymu sandbox bila tersedia. Bila endpoint sandbox terbatas, adapter boleh memakai **mode simulasi teraudit (*sandbox mock*)** yang tetap menjalankan state machine `escrow_settlements` dan *idempotency key* (`SR-401-04`, `SR-402-04`). Bagian simulasi dijelaskan di video demo.
  4. **Tujuan pencairan dana Pemasok:** Memakai **akun tujuan simulasi tetap**. Tidak ada field rekening di profil Pemasok, sehingga `US-103` dan `US-105` tidak berubah.
- **Syarat Sebelum Implementasi:** Tim mengecek bahwa sandbox iPaymu mendukung pembayaran dan webhook notify. Belum dicek saat ADR ini diterima. Bila tidak mendukung, gunakan mode simulasi atau ganti penyedia lewat adapter.
- **Alternatif yang Dipertimbangkan:**
  1. *Xendit Sandbox* atau *Midtrans Sandbox:* Tidak dipilih.
  2. *Field rekening Pemasok di profil* (`payout_channel`, `payout_account_number`, `payout_account_holder`): Tidak dipilih untuk MVP karena mengubah `US-103`, `US-105`, dan aturan keamanannya.
- **Konsekuensi:** Pencairan dana di MVP berupa simulasi ke akun tujuan tetap, bukan ke rekening Pemasok sebenarnya. Pada versi berikutnya, field rekening Pemasok perlu ditambahkan dan disetujui Admin lewat revisi profil.
- **Persyaratan Terkait:** `003-project-scope.md`, `US-402`, `US-403`, `US-405`, `US-406`, `SR-401-02`, `SR-401-04`, `SR-402-03`, `SR-402-04`, `SR-402-05`.
