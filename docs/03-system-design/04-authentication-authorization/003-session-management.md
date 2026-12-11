# Session Management and Account Lifecycle

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — konfigurasi Better Auth masih `Proposed` di [ADR-007](../08-adr/ADR-007-auth-admin-provisioning-and-logging.md))  
**Dokumen terkait:** [001-authentication-flow.md](./001-authentication-flow.md), [05-security/003-application-security.md](../05-security/003-application-security.md)

---

## 1. Konfigurasi Sesi & Cookie

| Properti | Konfigurasi | Rujukan |
| --- | --- | --- |
| **Penyimpanan Sesi** | Server-side di tabel `sessions` (PostgreSQL). `session.cookieCache` **dinonaktifkan** agar perubahan status verifikasi Pemasok & kelengkapan profil Peminta langsung berlaku pada request berikutnya. | `SR-002`, `SR-034` |
| **Idle Timeout** | `[7]` hari (_sliding window_ dengan `updateAge: 1` hari). Batas absolut tidak diterapkan di MVP (deviasi sadar). | `SR-006`, `US-102` |
| **Atribut Cookie** | `HttpOnly`, `Secure`, `SameSite=Lax`, prefix `__Secure-` (aktif via HTTPS / `useSecureCookies: true`). | `SR-004`, `SR-007`, `SR-010` |
| **Rotasi & Invalidasi** | Login membuat sesi baru dan mengakhiri sesi lama; logout menghapus sesi di server. | `SR-002`, `SR-003` |
| **Redaksi Log** | Token sesi tidak pernah masuk log secara utuh. | `SR-022` |

## 2. Siklus Hidup Akun

```mermaid
stateDiagram-v2
    state "Akun Pemasok" as Supplier {
        [*] --> unsubmitted: Registrasi (role=pemasok)
        unsubmitted --> pending: Kirim profil pertama (US-103)
        pending --> verified: Admin Approve (US-104)
        pending --> rejected: Admin Reject + alasan
        rejected --> pending: Perbaiki & kirim ulang (US-103)
        verified --> verified: Kirim revisi -> active profile tetap berlaku (US-105, SR-040)
    }

    state "Akun Peminta" as Requester {
        [*] --> incomplete: Registrasi (role=peminta)
        incomplete --> complete: Simpan profil valid (US-103)
        complete --> complete: Edit profil + re-auth password (US-105)
    }

    state "Akun Admin" as Admin {
        [*] --> active_admin: Provisioning CLI terkontrol (SR-014)\nTidak lewat registrasi publik
    }
```
