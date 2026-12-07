# Workflow: Account, Profile, and Admin Verification (Epic E1)

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — masih dapat berubah)  
**Story & SR:** `US-101`–`US-105`, `SR-001`–`SR-017`, `SR-025`–`SR-042`

---

## 1. Alur Verifikasi & Revisi Pemasok

```mermaid
sequenceDiagram
    actor Pemasok
    participant API as Next.js Route Handler
    participant DB as PostgreSQL
    participant Storage as Private Bucket
    actor Admin

    Pemasok->>API: POST /api/v1/files/verification (JPG/PNG/PDF)
    API->>API: Validasi magic bytes, ukuran, rate limit (SR-025, SR-031)
    API->>Storage: Simpan dengan key UUID acak
    API->>DB: Insert verification_files (owner = Pemasok)
    API-->>Pemasok: 201 Created (fileId)

    Pemasok->>API: submitSupplierProfileAction (Server Action: data + fileIds)
    API->>DB: BEGIN TX: Cek tidak ada pending submission (SR-039), cek kepemilikan file (SR-037)
    Note right of API: Jika revisi (US-105): wajib verifikasi currentPassword (SR-042) & cek diff != kosong
    API->>DB: Insert supplier_profile_submissions (status='pending') + COMMIT
    API-->>Pemasok: 201 Created (status: pending; profil aktif tidak berubah, SR-040)

    Admin->>API: RSC /admin/verifications (Domain Service, terlama dulu)
    API-->>Admin: 200 OK (daftar pending + diff jika revisi)

    Admin->>API: decideSupplierVerificationAction (Server Action)
    API->>DB: BEGIN TX: Lock submission WHERE status='pending' (SR-033, SR-039)
    alt Approve
        API->>DB: Update status='approved', update supplier_profiles.active_submission_id & verification_status='verified'
    else Reject (alasan 10-500 karakter)
        API->>DB: Update status='rejected', simpan rejection_reason
    end
    API->>DB: COMMIT
    API-->>Admin: 200 OK (berlaku langsung di request berikutnya, SR-034)
```

## 2. Alur Profil Peminta (`US-103`, `US-105`)

1. Peminta mengisi nama (2–100 char), jenis (`umkm`|`pengrajin`|`pengepul`|`lainnya`), wilayah, dan WhatsApp → disimpan langsung tanpa berkas dan tanpa review Admin (`SR-030`).
2. Kelengkapan profil dihitung di server (`SR-034`). Edit profil selanjutnya memerlukan masukan ulang kata sandi (`SR-042`) dan dibatasi `3` perubahan / `24` jam (`SR-041`), tanpa mengubah salinan profil pada pesanan/permintaan yang sudah dibuat (`SR-045`).
