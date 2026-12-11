# Entity Relationship Diagram (ERD)

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — ORM Prisma 7 sudah pasti; penyedia PostgreSQL masih `Proposed` di [ADR-003](../08-adr/ADR-003-orm-and-database-selection.md))  
**Dokumen terkait:** [002-database-schema.md](./002-database-schema.md), [003-data-integrity-and-constraints.md](./003-data-integrity-and-constraints.md)

---

## 1. Diagram ERD

```mermaid
erDiagram
    users ||--o{ sessions : "has"
    users ||--o{ accounts : "has"
    users ||--o| supplier_profiles : "owns (role=pemasok)"
    users ||--o| requester_profiles : "owns (role=peminta)"
    users ||--o{ verification_files : "uploads"
    users ||--o{ listings : "publishes (verified pemasok)"
    users ||--o{ orders : "buys (peminta)"
    users ||--o{ free_requests : "requests (peminta)"
    users ||--o{ notifications : "receives"

    regencies ||--o{ districts : "contains"
    regencies ||--o{ supplier_profile_submissions : "locates"
    districts ||--o{ supplier_profile_submissions : "locates"
    regencies ||--o{ requester_profiles : "locates"
    districts ||--o{ requester_profiles : "locates"
    regencies ||--o{ listings : "locates"
    districts ||--o{ listings : "locates"

    supplier_profiles ||--o{ supplier_profile_submissions : "has history"
    supplier_profiles |o--o| supplier_profile_submissions : "active_submission_id"
    supplier_profile_submissions ||--o{ submission_files : "attaches"
    verification_files ||--o{ submission_files : "referenced_by"

    listings ||--o{ listing_photos : "has"
    listings ||--o{ orders : "ordered_in"
    listings ||--o{ free_requests : "requested_in"

    orders ||--o{ payment_transactions : "paid_via"
    orders ||--o| escrow_settlements : "settled_by"
    orders ||--o| order_disputes : "disputed_in"

    free_requests ||--o{ free_request_status_history : "logs"
```

## 2. Ringkasan Relasi dan Kardinalitas

| Relasi | Kardinalitas | Keterangan Bisnis |
| --- | --- | --- |
| `users` → `supplier_profiles` | `1 : 0..1` | Hanya pengguna ber-role `pemasok`. Admin tidak punya profil (`SR-030`). |
| `users` → `requester_profiles` | `1 : 0..1` | Hanya pengguna ber-role `peminta`. |
| `supplier_profiles` → `supplier_profile_submissions` | `1 : 0..N` | Riwayat seluruh pengajuan pertama & revisi; maksimal 1 berstatus `pending` (`SR-039`). |
| `supplier_profile_submissions` ↔ `verification_files` | `N : M` (via `submission_files`) | 1–3 berkas per pengiriman; revisi dapat memakai ulang berkas milik Pemasok yang sama (`SR-037`). |
| `users` (Pemasok) → `listings` | `1 : 0..N` | Hanya Pemasok terverifikasi yang dapat membuat postingan (`SR-060`). |
| `listings` → `listing_photos` | `1 : 1..N` | Minimal 1, usulan maks 5 foto JPG/PNG per postingan (`US-201`, `SR-059`). |
| `listings` → `orders` | `1 : 0..N` | Hanya untuk barang dengan `listing_type = 'paid'`. |
| `orders` → `escrow_settlements` | `1 : 0..1` | Maksimal 1 proses payout atau refund per pesanan (`SR-401-04`). |
| `orders` → `order_disputes` | `1 : 0..1` | Maksimal 1 laporan masalah per pesanan (`US-405`). |
| `listings` → `free_requests` | `1 : 0..N` | Hanya untuk barang dengan `listing_type = 'free'`. |
| `free_requests` → `free_request_status_history` | `1 : 1..N` | Append-only audit trail setiap perubahan status (`SR-056`). |
