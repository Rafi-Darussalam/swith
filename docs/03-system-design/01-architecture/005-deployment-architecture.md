# Deployment Architecture

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — pilihan hosting masih `Proposed` di [ADR-002](../08-adr/ADR-002-web-framework-and-hosting.md))  
**Dokumen terkait:** [002-container-architecture.md](./002-container-architecture.md), [07-infrastructure/003-deployment-and-ci-cd.md](../07-infrastructure/003-deployment-and-ci-cd.md)

---

## 1. Topologi Deployment Usulan (Single-Region Asia Tenggara)

```mermaid
flowchart LR
    Client["Browser Pengguna<br/>(Desktop / Mobile)"]
    Proxy["Edge TLS / Reverse Proxy<br/>(Usulan: Vercel Edge — TLS 1.2/1.3, HSTS)"]
    App["Next.js App Router<br/>(RSC + Route Handlers + Prisma 7 + Better Auth)"]
    Cron["Cron Trigger tiap 5 menit<br/>(Usulan: Supabase pg_cron / cron-job.org)"]
    DB[("Managed PostgreSQL<br/>(Usulan: Supabase / alt. Neon — TLS + Backup)")]
    Obj["Object Storage<br/>(Usulan: Supabase Storage Private & Public)"]
    PGW["Payment Provider Sandbox<br/>(Usulan: iPaymu)"]

    Client -- "HTTPS (SR-010)" --> Proxy
    Proxy -- "Internal Invoke" --> App
    App -- "TLS SQL" --> DB
    App -- "HTTPS API" --> Obj
    App -- "HTTPS API" --> PGW
    PGW -- "HTTPS Webhook" --> Proxy
    Cron -- "HTTPS + X-Cron-Secret" --> Proxy
```

## 2. Persyaratan Keamanan Deployment

- **HTTPS Wajib (`SR-010`):** Seluruh lalu lintas HTTP dialihkan otomatis ke HTTPS; header HSTS aktif di produksi.
- **Trusted Origins (`SR-035`):** `trustedOrigins` di produksi hanya berisi domain produksi (tanpa `localhost`).
- **Trusted Proxy IP (`ADR-008`):** Pembacaan IP klien untuk _rate limiter_ hanya mempercayai header yang diinjeksi oleh reverse proxy/edge platform hosting.
- **Kesesuaian Batas Body Request (`SR-025`, `SR-059`):** Jika hosting di Vercel (batas body serverless 4,5 MB), batas unggahan berkas disesuaikan ke 4 MB (usulan [ADR-005](../08-adr/ADR-005-file-storage-and-upload-limits.md)). Jika hosting di container (Railway/Render/VPS), batas 5 MB dapat dipertahankan.

## 3. Pertimbangan Skalabilitas & Reliabilitas

- **Stateless App Layer:** Sesi dan _rate limit_ disimpan di PostgreSQL, sehingga aplikasi aman diskalakan secara horizontal/serverless tanpa ketergantungan memori lokal.
- **Runtime Expiry Fallback (`SR-053`):** Kedaluwarsa pesanan (60 menit) dan permintaan gratis (14 hari) tetap akurat meski cron job sempat tertunda karena dievaluasi langsung di server saat akses/mutasi.
- **Cache Isolation (`SR-054`):** Halaman katalog publik dapat di-cache aman di edge/CDN, sementara seluruh endpoint terautentikasi mengirim `Cache-Control: no-store, private`.
