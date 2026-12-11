# Component Architecture (C4 Level 3)

**Nama project:** Swith  
**Status:** Draft Terkonsolidasi (`ADR-011`, `ADR-012`, `ADR-013` berstatus `Accepted`)  
**Dokumen terkait:** [002-container-architecture.md](./002-container-architecture.md), [004-data-flow.md](./004-data-flow.md), [09-frontend/001-ui-component-architecture.md](../09-frontend/001-ui-component-architecture.md), [09-frontend/002-data-fetching-and-state-management.md](../09-frontend/002-data-fetching-and-state-management.md)

---

## 1. Diagram Komponen Internal

```mermaid
flowchart TB
    subgraph UI["Presentation & Client State Layer"]
        UI_RSC["Next.js Server Components (RSC)<br/>(Initial Load & Halaman Publik Bebas Sesi)"]
        UI_Client["Client Components (shadcn/ui + Tailwind v4)<br/>+ React Hook Form (Zod) + TanStack Query"]
    end

    subgraph Transport["Transport & Security Guard Layer (ADR-011)"]
        T_SA["Server Actions + Guard Wrapper<br/>(Mutasi Internal: Origin/CSRF, DB Session/Role,<br/>Rate Limit, Zod strict(), ActionResult)"]
        T_RH["Selective Route Handlers<br/>(Auth, Webhook, Cron, File Upload/Stream,<br/>Selective GET untuk TanStack Query)"]
        MW["Edge / Security Middleware<br/>(HTTPS, HSTS, X-Frame-Options/CSP,<br/>Cache-Control, Structured Logger)"]
    end

    subgraph Modules["Domain Services Layer (Bebas Transport & UI)"]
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
        PGW["PaymentGateway Adapter<br/>(Live Sandbox / Mock Test — ADR-004)"]
        OBJ["Object Storage Adapter<br/>(Private & Public Buckets — ADR-005)"]
    end

    UI_RSC --> Modules
    UI_Client -- "Mutasi Internal" --> T_SA
    UI_Client -- "Dynamic GET / Upload / Auth" --> T_RH
    MW --> T_SA
    MW --> T_RH
    T_SA --> Modules
    T_RH --> Modules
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
| --- | --- | --- |
| **Auth Module** | Registrasi (normalisasi email, paksa role `pemasok`/`peminta`), login/logout, manajemen sesi server-side, verifikasi ulang kata sandi (`SR-042`), provisioning Admin terkontrol (`SR-014`). | `US-101`, `US-102`, `SR-001`–`SR-017`, `SR-042` |
| **Profile & Verification Module** | Profil Pemasok & Peminta, kalkulasi kelengkapan profil Peminta di server, antrean verifikasi & revisi Pemasok, diff nilai lama vs baru untuk Admin, riwayat keputusan immutable. | `US-103`, `US-104`, `US-105`, `SR-026`–`SR-041` |
| **Listing & Catalog Module** | CRUD postingan oleh Pemasok terverifikasi, validasi data barang (`SR-058`), otorisasi kepemilikan (`SR-060`), _optimistic locking_ stok (`SR-047`), penguncian `listing_type`/`unit` (`SR-057`), penutupan + penolakan otomatis permintaan `Menunggu` (`SR-046`, `SR-061`), katalog & filter publik daftar putih (`SR-062`, `SR-063`). | `US-201`–`US-204`, `US-301`–`US-304`, `SR-027`, `SR-046`, `SR-047`, `SR-054`, `SR-057`–`SR-063` |
| **Order & Escrow Module** | Pembuatan pesanan + pengurangan stok atomik, snapshot harga & profil Peminta, integrasi checkout & webhook penyedia pembayaran, state machine pesanan, pelacakan terpisah `payout`/`refund`, sengketa & keputusan final Admin, auto-confirm 7 hari, riwayat pesanan berpaginasi. | `US-401`–`US-407`, `SR-043`, `SR-045`, `SR-401-01`–`SR-407-01` |
| **Free Request Module** | Pengajuan permintaan barang gratis dengan pembatas perilaku & jeda pembatalan, evaluasi usia kedaluwarsa 14 hari pada runtime (`SR-053`), persetujuan/penolakan/pembatalan dengan stok atomik, riwayat status append-only (`SR-056`), endpoint kontak WhatsApp (`SR-050`, `SR-051`). | `US-501`–`US-503`, `US-505`, `SR-044`–`SR-053`, `SR-056` |
| **Notification Module** | Pembuatan notifikasi in-app idempoten untuk pesanan (`US-408`) dan agregasi notifikasi permintaan barang gratis per barang (`US-504`), status baca/belum baca, bebas WhatsApp & data pembayaran sensitif. | `US-408`, `US-504`, `SR-029`, `SR-051`, `SR-402-04`, `SR-404-01` |
| **File & Media Module** | Validasi _magic bytes_, ukuran, dan ekstensi berkas verifikasi (JPG/PNG/PDF, `SR-025`) dan foto barang (JPG/PNG saja, `SR-059`), penamaan UUID acak, penyimpanan bucket privat/publik, streaming unduhan terotorisasi (`SR-026`). | `US-103`, `US-105`, `US-201`, `US-203`, `SR-025`, `SR-026`, `SR-031`, `SR-059` |
| **Region Master Module** | Daftar referensi terpusat Kota/Kabupaten dan Kecamatan untuk validasi daftar putih profil, postingan, dan filter katalog. | `US-103`, `US-201`, `US-304`, `SR-028`, `SR-063` |
