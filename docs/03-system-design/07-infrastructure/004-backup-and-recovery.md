# Backup and Recovery

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — masih dapat berubah)  
**Dokumen terkait:** [02-database/005-data-lifecycle.md](../02-database/005-data-lifecycle.md), [05-security/004-data-protection.md](../05-security/004-data-protection.md)

---

## 1. Strategi Backup

- **Relational Database (PostgreSQL):** Mengaktifkan _automated daily backup_ dan _Point-in-Time Recovery_ (PITR) bawaan penyedia managed PostgreSQL (usulan Supabase/Neon). Sebelum demo/penilaian lomba, buat _manual snapshot_ setelah seed data demo selesai.
- **Object Storage:** Mengaktifkan _object versioning_ bila tersedia pada tier yang dipilih agar berkas verifikasi dan foto barang tidak hilang karena penghapusan tidak sengaja.
- **Kode & Skema:** Tersimpan di repositori GitHub beserta seluruh riwayat migrasi Prisma 7 dan skrip seed master wilayah.

## 2. Prosedur Pemulihan (Recovery)

1. **Kegagalan Migrasi / Korupsi Data:** Pulihkan database dari snapshot/PITR terakhir ke instance/branch baru, arahkan `DATABASE_URL` ke instance hasil pemulihan, lalu verifikasi konsistensi saldo/status pesanan (`orders` vs `escrow_settlements`) sebelum membuka trafik.
2. **Verifikasi Backup:** Uji _restore_ minimal 1 kali pada database staging sebelum batas waktu pengumpulan lomba (17 Desember 2026) untuk memastikan backup benar-benar dapat dipulihkan.
