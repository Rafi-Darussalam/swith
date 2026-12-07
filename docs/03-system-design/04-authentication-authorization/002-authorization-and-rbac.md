# Authorization, RBAC, and Protected Resource Policies

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — masih dapat berubah)  
**Dokumen terkait:** [001-authentication-flow.md](./001-authentication-flow.md), [004-access-control-matrix.md](./004-access-control-matrix.md)

---

## 1. Pipeline Otorisasi Berlapis di Server

```mermaid
sequenceDiagram
    actor User
    participant FE as Next.js Client
    participant Guard as Auth & AuthZ Middleware
    participant DB as PostgreSQL
    participant Service as Domain Service

    User->>FE: Aksi mutasi terproteksi (misal createOrderAction — Server Action)
    FE->>Guard: Server Action / Selective Route Handler (Cookie sesi + Origin)
    Guard->>Guard: 1. Validasi Origin vs trustedOrigins (SR-035)
    alt Origin tidak valid
        Guard-->>FE: ActionResult { ok: false, code: INVALID_ORIGIN } / 403 (+ Log SR-020)
    end
    Guard->>DB: 2. Validasi sesi di tabel sessions (tanpa cookieCache, SR-034)
    alt Sesi tidak valid
        Guard-->>FE: ActionResult { ok: false, code: UNAUTHENTICATED } / 401
    end
    Guard->>DB: 3. Baca role & state terbaru (verified / profil lengkap)
    alt Role/state tidak memenuhi
        Guard-->>FE: ActionResult { ok: false, code: FORBIDDEN } / 403 (+ Log SR-019)
    end
    Guard->>Service: Teruskan request dengan ctx.user terpercaya + input Zod strict()
    Service->>DB: 4. Cek kepemilikan objek & jalankan transaksi atomik
    Service-->>FE: ActionResult { ok: true, data } (+ revalidatePath / invalidateQueries)
```

## 2. Empat Lapisan Otorisasi

1. **Authentication Guard:** Memvalidasi cookie sesi terhadap tabel `sessions` di DB (tanpa `cookieCache`).
2. **Role Guard (RBAC):** Membedakan `pengunjung`, `pemasok`, `peminta`, dan `admin` (`SR-032`, `SR-405-01`).
3. **Account State Gate (DB-backed, `SR-034`):**
   - `requireVerifiedSupplier`: `supplier_profiles.verification_status === 'verified'` (`SR-060`).
   - `requireCompleteRequesterProfile`: seluruh field wajib `requester_profiles` terisi valid (dihitung server, `SR-401-01`, `SR-049`).
4. **Object-Level Ownership Guard:** Memeriksa kepemilikan berdasarkan `session.userId` (profil, berkas, postingan `SR-060`, pesanan `SR-402-01`, permintaan gratis `SR-048`, notifikasi). Respons untuk ID tidak ada dan milik orang lain dibuat identik (`404`) + dicatat di log (`SR-019`).

## 3. Kebijakan Resource Terproteksi

- **Berkas Verifikasi & Rekening Pencairan (`SR-025`, `SR-026`, `SR-027`):** Hanya dapat diakses pemilik & Admin; berkas di-stream lewat proxy dengan `Content-Disposition: attachment`.
- **Kontak WhatsApp (`SR-027`, `SR-051`, `SR-404-02`):** Tidak pernah tampil di katalog publik atau notifikasi; hanya terbuka di E4 pada status `paid`..final dan di E5 lewat `GET /api/v1/free-requests/{id}/contact` saat `status === 'approved'`.
- **Isolasi Admin dari Epic E5 (`SR-048`):** Admin tidak memiliki akses baca maupun tulis terhadap permintaan barang gratis.
