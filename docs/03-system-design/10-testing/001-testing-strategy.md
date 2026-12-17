# Testing Strategy Overview

**Nama project:** Swith  
**Status:** Confirmed (`ADR-014` & `ADR-015` berstatus `Accepted`)  
**Dokumen terkait:** [002-unit-and-integration-testing-vitest.md](./002-unit-and-integration-testing-vitest.md), [003-e2e-testing-playwright.md](./003-e2e-testing-playwright.md), [07-infrastructure/003-deployment-and-ci-cd.md](../07-infrastructure/003-deployment-and-ci-cd.md), [08-adr/ADR-014-unit-testing-vitest.md](../08-adr/ADR-014-unit-testing-vitest.md), [08-adr/ADR-015-e2e-testing-playwright.md](../08-adr/ADR-015-e2e-testing-playwright.md)

---

## 1. Piramida Pengujian & Pemisahan Tanggung Jawab

Strategi pengujian Swith memisahkan tanggung jawab secara tegas antara **Vitest** dan **Playwright** agar umpan balik cepat, tidak ada duplikasi skenario, dan seluruh kontrol keamanan kritis (`SR-001`–`SR-063`, `SR-401-01`–`SR-407-01`) terverifikasi sebelum merge ke `master`.

```mermaid
flowchart TB
    E2E["End-to-End Tests (Playwright)<br/>Alur lintas peran E1–E5 di browser nyata<br/>Chromium Desktop + Mobile, Mock PaymentAdapter + Signed Webhook"]
    INT["Service & Security Integration Tests (Vitest + Test PostgreSQL)<br/>Transaksi ACID, SELECT FOR UPDATE, partial unique index,<br/>optimistic locking, RBAC/ownership, idempotensi webhook & cron"]
    UNIT["Unit Tests (Vitest — Tanpa DB)<br/>Skema Zod strict(), state machine, magic bytes,<br/>WhatsApp URL builder, kalkulasi harga/snapshot, error mapper"]

    E2E --> INT --> UNIT
```

| Lapisan | Framework | Target Utama | Ketergantungan DB / Browser | Waktu Eksekusi di CI |
| --- | --- | --- | --- | --- |
| **Unit Testing** | **Vitest** | Skema Zod `strict()`, fungsi murni, state machine, validator file, error mapper, domain service dg mock. | Tanpa DB, tanpa browser. | Sangat cepat (detik) — setiap PR. |
| **Integration Testing** | **Vitest** | Domain Services + Prisma 7 + PostgreSQL constraint (`CHECK`, _partial unique index_, _row lock_), kontrol keamanan `SR-*`, webhook & cron idempotency. | PostgreSQL uji terisolasi (tanpa browser). | Cepat (< 1 menit) — setiap PR. |
| **End-to-End Testing** | **Playwright** | _Critical user journeys_ lintas peran (`US-101`–`US-505`), cookie sesi `HttpOnly`, upload berkas, alur pembayaran/escrow + webhook, isolasi akses antar peran. | Aplikasi Next.js ter-build + PostgreSQL uji + Chromium (Desktop & Mobile). | Menengah (1–3 menit) — setiap PR ke `master`. |

## 2. Prinsip Anti-Duplikasi & Cakupan Realistis (MVP 14 Hari)

1. **Jangan menguji ulang detail validasi di Playwright:** Kasus tepi validasi input (misal jumlah `0`, desimal, `1e3`, karakter ilegal `SR-049`/`SR-063`, _mass assignment_ `SR-038`/`SR-058`) diuji tuntas di **Vitest** — bukan dengan mengulang puluhan submission form di Playwright.
2. **Jangan menguji transaksi SQL dengan mock:** Konkurensi stok (`SR-046`, `SR-047`, `SR-401-04`), _partial unique index_ (`SR-039`, `SR-043`, `SR-044`), dan `CHECK (stock_quantity >= 0)` wajib diuji di **Vitest Integration** terhadap PostgreSQL uji nyata.
3. **Jangan memaksa unit test untuk komponen presentasional `shadcn/ui`:** Primitif di `src/components/ui/` tidak wajib memiliki unit test; perilaku interaktif nyata diuji melalui **Playwright**.
4. **Keterlacakan Persyaratan:** Setiap suite pengujian diberi referensi eksplisit ke ID `US-*` atau `SR-*` pada deskripsi `describe`/`test` agar status verifikasi kontrol di [05-security/003-application-security.md](../05-security/003-application-security.md) dapat dilacak dari _Unverified_ menjadi _Verified_.

## 3. Lingkungan Uji & Isolasi

- **Database Uji Terdedikasi:** Menggunakan `TEST_DATABASE_URL` (instance PostgreSQL terpisah melalui Docker Compose lokal atau _service container_ di GitHub Actions) — **tidak pernah** menyentuh database staging atau produksi.
- **Adapter Eksternal Terisolasi:**
  - `PAYMENT_ADAPTER=sandbox` mengaktifkan implementasi deterministik dari `PaymentGatewayAdapter` (`ADR-004`).
  - `STORAGE_ADAPTER=local-test` (atau bucket uji terisolasi) untuk verifikasi upload/download berkas tanpa ketergantungan jaringan eksternal.
- **Pemisahan Rahasia Uji:** Menggunakan nilai `.env.test` khusus CI (`TEST_WEBHOOK_SECRET`, `TEST_CRON_SECRET`, `TEST_AUTH_SECRET`), terpisah total dari rahasia produksi (`07-infrastructure/002-environment-configuration.md`).
