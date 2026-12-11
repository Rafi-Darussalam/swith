# Observability

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — masih dapat berubah)  
**Dokumen terkait:** [05-security/005-security-monitoring-and-audit.md](../05-security/005-security-monitoring-and-audit.md), [08-adr/ADR-007-auth-admin-provisioning-and-logging.md](../08-adr/ADR-007-auth-admin-provisioning-and-logging.md)

---

## 1. Logging Terstruktur (`SR-018`–`SR-024`)

- Seluruh Route Handler, middleware keamanan, webhook handler, dan cron job menulis log JSON terstruktur ke `stdout` (usulan `pino`) sehingga otomatis tertangkap log viewer platform hosting.
- Setiap request membawa `requestId` unik untuk korelasi antar log middleware, service domain, dan error handler.
- Redaksi otomatis aktif untuk `password`, `currentPassword`, `cookie`, `authorization`, dan token (`SR-022`).

## 2. Indikator Kesehatan & Pemantauan Kritis (MVP)

| Area | Sinyal yang Dipantau | Tujuan |
| --- | --- | --- |
| **Ketersediaan Web (`K2`)** | HTTP 5xx rate & latensi p95 pada `/listings` dan `/api/v1/*` | Memastikan aplikasi lancar saat dinilai juri. |
| **Webhook & Escrow (`E4`)** | Jumlah verifikasi webhook gagal (`SR-402-05`) & `escrow_settlements` berstatus `failed` berulang | Deteksi dini masalah integrasi sandbox atau percobaan pemalsuan callback. |
| **Cron Job (`ADR-009`)** | Status HTTP & durasi eksekusi `POST /api/internal/cron/tick` tiap 5 menit | Memastikan expiry pesanan 60m, auto-confirm 7h, dan retry settlement berjalan. |
| **Keamanan (`SR-019`, `SR-020`)** | Lonjakan event `429` (rate limit) dan kegagalan otorisasi `403`/`404` | Deteksi dini upaya brute-force atau enumerasi resource. |
