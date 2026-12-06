# Component Architecture (C4 Level 3)

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — masih dapat berubah)  
**Dokumen terkait:** [002-container-architecture.md](./002-container-architecture.md), [004-data-flow.md](./004-data-flow.md)

---

## 1. Diagram Komponen Internal

```mermaid
flowchart TB
    subgraph Edge["HTTP & Security Middleware Layer"]
        MW1["HTTPS & Security Headers<br/>(HSTS, X-Frame-Options/CSP, Cache-Control)"]
        MW2["Origin / CSRF Guard<br/>(SR-035)"]
        MW3["Rate Limiter<br/>(SR-001, SR-016, SR-031, SR-041, SR-044)"]
        MW4["Auth & Session Resolver<br/>(DB-backed, tanpa cookieCache, SR-034)"]
        MW5["Structured JSON Logger<br/>(SR-008, SR-018..024)"]
    end

    subgraph Modules["Domain Modules"]
        M_Auth["Auth Module<br/>(US-101, US-102)"]
        M_Profile["Profile & Verification Module<br/>(US-103, US-104, US-105)"]
        M_Listing["Listing & Catalog Module<br/>(US-201..204, US-301..304)"]
        M_Order["Order & Escrow Module<br/>(US-401..407)"]
        M_Free["Free Request Module<br/>(US-501..503, US-505)"]
        M_Notif["Notification Module<br/>(US-408, US-504)"]
        M_File["File & Media Module<br/>(SR-025, SR-026, SR-059)"]
        M_Region["Region Master Module<br/>(SR-028)"]
    end

    subgraph Infra["Infrastructure Adapters"]
        DB[("Prisma 7 / PostgreSQL<br/>Repository & Tx Manager")]
        PGW["PaymentGateway Adapter<br/>(Webhook Verifier + Payout/Refund)"]
        OBJ["Object Storage Adapter<br/>(Private & Public Buckets)"]
    end

    Edge --> Modules
    M_Auth --> DB
    M_Profile --> DB
    M_Profile --> M_File
    M_Profile --> M_Region
    M_Listing --> DB
    M_Listing --> M_File
    M_Listing --> M_Region
    M_Order --> DB
    M_Order --> PGW
    M_Order --> M_Notif
    M_Free --> DB
    M_Free --> M_Notif
    M_Notif --> DB
    M_File --> OBJ
```

## 2. Tanggung Jawab Tiap Modul Domain

| Modul | Tanggung Jawab Utama | Story & SR Terkait |
|---|---|---|
| **Auth Module** | Registrasi (normalisasi email, paksa role `pemasok`/`peminta`), login/logout, manajemen sesi server-side, verifikasi ulang kata sandi (`SR-042`), provisioning Admin terkontrol (`SR-014`). | `US-101`, `US-102`, `SR-001`–`SR-017`, `SR-042` |
| **Profile & Verification Module** | Profil Pemasok & Peminta, kalkulasi kelengkapan profil Peminta di server, antrean verifikasi & revisi Pemasok, diff nilai lama vs baru untuk Admin, riwayat keputusan immutable. | `US-103`, `US-104`, `US-105`, `SR-026`–`SR-041` |
| **Listing & Catalog Module** | CRUD postingan oleh Pemasok terverifikasi, validasi data barang (`SR-058`), otorisasi kepemilikan (`SR-060`), *optimistic locking* stok (`SR-047`), penguncian `listing_type`/`unit` (`SR-057`), penutupan + penolakan otomatis permintaan `Menunggu` (`SR-046`, `SR-061`), katalog & filter publik daftar putih (`SR-062`, `SR-063`). | `US-201`–`US-204`, `US-301`–`US-304`, `SR-027`, `SR-046`, `SR-047`, `SR-054`, `SR-057`–`SR-063` |
| **Order & Escrow Module** | Pembuatan pesanan + pengurangan stok atomik, snapshot harga & profil Peminta, integrasi checkout & webhook penyedia pembayaran, state machine pesanan, pelacakan terpisah `payout`/`refund`, sengketa & keputusan final Admin, auto-confirm 7 hari, riwayat pesanan berpaginasi. | `US-401`–`US-407`, `SR-043`, `SR-045`, `SR-401-01`–`SR-407-01` |
| **Free Request Module** | Pengajuan permintaan barang gratis dengan pembatas perilaku & jeda pembatalan, evaluasi usia kedaluwarsa 14 hari pada runtime (`SR-053`), persetujuan/penolakan/pembatalan dengan stok atomik, riwayat status append-only (`SR-056`), endpoint kontak WhatsApp (`SR-050`, `SR-051`). | `US-501`–`US-503`, `US-505`, `SR-044`–`SR-053`, `SR-056` |
| **Notification Module** | Pembuatan notifikasi in-app idempoten untuk pesanan (`US-408`) dan agregasi notifikasi permintaan barang gratis per barang (`US-504`), status baca/belum baca, bebas WhatsApp & data pembayaran sensitif. | `US-408`, `US-504`, `SR-029`, `SR-051`, `SR-402-04`, `SR-404-01` |
| **File & Media Module** | Validasi *magic bytes*, ukuran, dan ekstensi berkas verifikasi (JPG/PNG/PDF, `SR-025`) dan foto barang (JPG/PNG saja, `SR-059`), penamaan UUID acak, penyimpanan bucket privat/publik, streaming unduhan terotorisasi (`SR-026`). | `US-103`, `US-105`, `US-201`, `US-203`, `SR-025`, `SR-026`, `SR-031`, `SR-059` |
| **Region Master Module** | Daftar referensi terpusat Kota/Kabupaten dan Kecamatan untuk validasi daftar putih profil, postingan, dan filter katalog. | `US-103`, `US-201`, `US-304`, `SR-028`, `SR-063` |
