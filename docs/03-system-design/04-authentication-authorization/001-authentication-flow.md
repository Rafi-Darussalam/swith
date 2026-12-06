# Authentication Flow and Password Management

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — konfigurasi Better Auth masih `Proposed` di [ADR-007](../08-adr/ADR-007-auth-admin-provisioning-and-logging.md))  
**Dokumen terkait:** [002-authorization-and-rbac.md](./002-authorization-and-rbac.md), [003-session-management.md](./003-session-management.md)

---

## 1. Registrasi (`US-101`)

1. Server menerapkan *rate limit* per IP (`SR-016`), menormalisasi email (`trim` + `lowercase`), dan memvalidasi format serta keunikan email (`SR-017`).
2. Server hanya menerima `role` = `pemasok` atau `peminta`; permintaan dengan `admin` atau field status ditolak/diabaikan (`SR-015`).
3. Kata sandi divalidasi panjang `8..128` karakter tanpa aturan komposisi, tanpa pemotongan, dan tanpa perubahan huruf (mendukung spasi & Unicode, `SR-011`). Input HTML bertipe `password`, mengizinkan paste dan *password manager* (`SR-013`).
4. Kata sandi di-hash dengan fungsi berbiaya tinggi (`scrypt`, `SR-012`); akun `pemasok` otomatis mendapat baris `supplier_profiles` berstatus `unsubmitted`.

## 2. Login, Logout, & Redirect Aman (`US-102`)

- **Rate Limit & Respons Generik:** Lebih dari `[5]` kegagalan dalam `[15]` menit dari klien yang sama ditolak sementara (`429`) tanpa mengunci akun permanen (`SR-001`). Respons gagal (status HTTP & pesan) identik untuk email tidak terdaftar maupun kata sandi salah (`SR-005`).
- **Rotasi & Invalidasi Sesi:** Login membuat sesi baru dan mengakhiri sesi lama (`SR-003`); logout menghapus sesi di server (`SR-002`) dan halaman terautentikasi mengirim `Cache-Control: no-store, private` + penanganan `pageshow` untuk mencegah *bfcache* pasca tombol Back (`US-102`).
- **Redirect Pasca Login (`SR-009`):** Hanya menerima *relative internal path* (`/…`) yang sesuai peran pengguna. Jika tidak valid/tidak berhak, arahkan ke halaman default:
  - `pemasok` terverifikasi → `/supplier/listings`
  - `pemasok` belum terverifikasi → `/supplier/verification-status`
  - `peminta` → `/listings`
  - `admin` → `/admin/verifications`
  - Kembali ke detail barang tidak pernah menjalankan aksi "Pesan" / "Minta barang" secara otomatis.

## 3. Verifikasi Ulang Kata Sandi & Provisioning Admin

- **Re-auth Edit Profil (`SR-042`):** Perubahan profil yang sudah ada (revisi Pemasok & edit profil Peminta di `US-105`) wajib memverifikasi ulang kata sandi di server tanpa membuat sesi baru; pengisian profil pertama (`US-103`) tidak memerlukannya.
- **Akun Admin (`SR-014`):** Tidak ada akun Admin bawaan di seed publik; Admin pertama dibuat lewat skrip CLI terkontrol (`scripts/create-admin.ts`).
