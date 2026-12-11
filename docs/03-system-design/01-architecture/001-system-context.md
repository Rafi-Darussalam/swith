# System Context (C4 Level 1)

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — masih dapat berubah)  
**Dokumen terkait:** [001-project-vision.md](../../01-initiation/001-project-vision.md), [003-project-scope.md](../../01-initiation/003-project-scope.md), [002-container-architecture.md](./002-container-architecture.md)

---

## 1. Tujuan Sistem

Swith adalah aplikasi web marketplace B2B/UMKM yang mempertemukan **Pemasok** (pabrik, toko, bengkel/usaha pemilik bahan sisa produksi, overstock, dan barang bekas layak pakai) dengan **Peminta** (UMKM, pengrajin, pengepul).

Batasan cakupan utama (`003-project-scope.md`):

- **In-Scope:** Penawaran barang dijual (escrow via penyedia pembayaran berlisensi sandbox) dan gratis, verifikasi Pemasok oleh Admin, profil dasar Peminta, serta notifikasi in-app.
- **Non-Goals:** Logistik/pengiriman (diatur di luar platform), platform memegang uang sendiri, konsumen rumah tangga individu, limbah berbahaya (B3), dan chat dalam aplikasi.

## 2. Diagram Konteks Sistem

```mermaid
flowchart TB
    subgraph Actors["Pengguna (Actors)"]
        guest["Pengunjung<br/>Jelajah & cari katalog publik (US-301..304)"]
        supplier["Pemasok<br/>Pabrik/toko/bengkel pemilik surplus"]
        requester["Peminta<br/>UMKM/pengrajin/pengepul"]
        admin["Admin<br/>Verifikasi Pemasok & putus sengketa E4"]
    end

    swith["Swith Web Application<br/>(Marketplace B2B/UMKM)"]

    subgraph External["Sistem Eksternal"]
        payment_gw["Penyedia Pembayaran Sandbox<br/>(Usulan: iPaymu — ADR-004)<br/>Escrow, Webhook, Payout/Refund"]
        storage["Object Storage<br/>(Usulan: Supabase Storage — ADR-005)<br/>Berkas verifikasi (privat) & foto barang (publik)"]
        whatsapp["WhatsApp (Luar Platform)<br/>Koordinasi pengambilan via tautan wa.me"]
    end

    guest -- "HTTPS: Cari & lihat barang" --> swith
    supplier -- "HTTPS: Profil, postingan, pesanan, permintaan gratis" --> swith
    requester -- "HTTPS: Pesanan berbayar & permintaan gratis" --> swith
    admin -- "HTTPS: Review verifikasi & sengketa E4" --> swith

    swith -- "HTTPS REST API: Checkout, Payout, Refund" --> payment_gw
    payment_gw -- "HTTPS Webhook + Signature" --> swith
    swith -- "HTTPS / Storage API" --> storage
    supplier -. "Tautan wa.me (setelah Dibayar / Disetujui)" .-> whatsapp
    requester -. "Tautan wa.me (setelah Dibayar / Disetujui)" .-> whatsapp
```

## 3. Integrasi Eksternal

| Integrasi | Tujuan | Pengamanan | Status |
| --- | --- | --- | --- |
| **Penyedia Pembayaran Sandbox (Usulan: iPaymu)** | Pembayaran masuk escrow, webhook konfirmasi, payout ke Pemasok, refund ke Peminta (`US-402`–`US-406`). | HTTPS, verifikasi signature _fail-closed_, _idempotency key_ (`SR-402-03`–`SR-402-05`). | `Proposed` ([ADR-004](../08-adr/ADR-004-payment-gateway-and-escrow.md)) |
| **Object Storage (Usulan: Supabase Storage)** | Bucket privat untuk berkas verifikasi Pemasok (`SR-025`, `SR-026`) dan bucket publik untuk foto barang (`US-201`, `SR-059`). | Akses bucket privat hanya via proxy server terotorisasi + `Content-Disposition: attachment`. | `Proposed` ([ADR-005](../08-adr/ADR-005-file-storage-and-upload-limits.md)) |
| **WhatsApp (`wa.me`)** | Koordinasi pengambilan barang di luar platform (`US-404`, `US-503`). | Bukan API; host tetap `https://wa.me/<digit>`, teks di-encode, `rel="noopener noreferrer"` (`SR-050`). | Mengacu Requirements |
