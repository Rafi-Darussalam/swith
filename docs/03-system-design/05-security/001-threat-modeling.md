# Threat Modeling

**Nama project:** Swith  
**Status:** Accepted (Desain disetujui — seluruh kontrol berstatus _Unverified_ sampai diuji)  
**Dokumen terkait:** [004-security-requirements.md](../../02-requirements/004-security-requirements.md), [002-security-architecture.md](./002-security-architecture.md)

---

## 1. Permukaan Serangan (Attack Surface)

1. **Autentikasi & Sesi (`/api/auth/*`):** Brute-force login, enumerasi akun, session fixation, open redirect (`SR-001`, `SR-003`, `SR-005`, `SR-009`).
2. **Unggahan Berkas (`/api/v1/files/*`):** Path traversal, _polyglot_/ekstensi palsu, DoS ukuran file, akses tidak sah ke berkas Pemasok lain (`SR-025`, `SR-026`, `SR-059`).
3. **API Bisnis & State Machine (`/api/v1/listings/*`, `/orders/*`, `/free-requests/*`, `/admin/*`):** IDOR, mass assignment (`role`, `status`, `owner`), manipulasi harga/total, _race condition_ stok dan keputusan ganda (`SR-033`, `SR-038`, `SR-046`–`049`, `SR-058`–`061`, `SR-401-02`, `SR-401-04`).
4. **Webhook Pembayaran (`/api/v1/webhooks/payment`):** Pemalsuan callback, replay attack, _late payment_ setelah pembatalan (`SR-402-03`–`05`).
5. **Katalog & Pencarian Publik (`/api/v1/listings`):** Stored XSS, injeksi/manipulasi parameter filter, kebocoran data privat/per pengguna di cache (`SR-027`, `SR-029`, `SR-054`, `SR-062`, `SR-063`).

## 2. Analisis Ancaman (STRIDE)

| Ancaman | Skenario Risiko | Kontrol Mitigasi | Rujukan |
| --- | --- | --- | --- |
| **Spoofing** | Brute-force kata sandi atau registrasi sebagai `admin`. | Rate limit (`SR-001`), respons gagal identik (`SR-005`), blokir `role=admin` (`SR-015`), CLI provisioning Admin (`SR-014`). | OWASP A07, ASVS 6.3.1, 6.3.2 |
| **Tampering** | Manipulasi harga, mass assignment `status`/`owner`, manipulasi filter kueri, pemalsuan webhook. | Total dihitung server (`SR-401-02`), whitelist field (`SR-038`, `SR-049`, `SR-058`, `SR-063`), verifikasi signature webhook _fail-closed_ (`SR-402-03`, `SR-402-05`). | OWASP A04, ASVS 2.2.1, 16.5.3 |
| **Repudiation** | Penyangkalan keputusan verifikasi, keputusan sengketa, atau perubahan status permintaan gratis. | Riwayat keputusan Admin immutable (`SR-036`), riwayat permintaan append-only (`SR-056`), structured JSON audit log (`SR-008`, `SR-018`–`SR-023`). | OWASP A09, ASVS V16 |
| **Information Disclosure** | Kebocoran WhatsApp, berkas verifikasi, barang non-aktif, atau status privat di cache publik. | Whitelist field (`SR-027`, `SR-052`, `SR-062`, `SR-404-01`), endpoint kontak terpisah (`SR-051`), proxy unduhan (`SR-026`), `Cache-Control: no-store, private` (`SR-054`). | OWASP A01, ASVS 8.2.1–8.2.3 |
| **Denial of Service / Abuse** | Menahan stok tanpa bayar, spam permintaan gratis, spam unggahan. | Kuota & expiry pesanan (`SR-043`), kuota/jeda permintaan gratis (`SR-044`), rate limit unggahan & edit profil (`SR-031`, `SR-041`). | OWASP A04, ASVS 2.4.1 |
| **Elevation of Privilege** | _Verification laundering_ lewat edit profil, atau non-Admin mengakses antrean Admin / barang Pemasok lain. | Revisi terpisah dari profil aktif (`SR-040`), cek peran & kepemilikan di server (`SR-032`, `SR-060`, `SR-405-01`), tanpa `cookieCache` (`SR-034`). | OWASP A01, ASVS 8.3.1, 8.3.2 |

## 3. Ancaman Terbuka & Residual Risk MVP (`004-security-requirements.md` §7.6)

Untuk fase MVP, ketiga butir berikut diterima sebagai _accepted residual risk_ dengan pemantauan log audit (`SR-020`, audit E4) dan SOP eskalasi manual Admin:

- **Kolusi Peminta–Pemasok** pada sengketa/refund sandbox belum dimodelkan penuh; dipantau melalui jejak audit keputusan sengketa Admin.
- **Kegagalan berulang layanan payout** penyedia pembayaran melewati batas retry ditangani melalui SOP eskalasi manual Admin berdasarkan log audit E4.
- **Pola pembatalan manual berulang** pada banyak barang oleh satu Peminta untuk mengganggu stok sementara (di bawah batas kuota `SR-043`) dipantau lewat log keamanan `SR-020`.
