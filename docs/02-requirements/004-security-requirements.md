# Security Requirements

**Nama project:** Swith  
**Status:** Draft  
**Dokumen terkait:** `001-product-backlog.md`, `002-user-story.md`, `003-acceptance-criteria.md`

Dokumen ini memuat syarat keamanan teknis lintas story. Acceptance criteria tetap berisi perilaku yang bisa dites tanpa pengetahuan teknis dan merujuk ke ID di dokumen ini. Cara implementasi (angka, konfigurasi, pilihan mekanisme) diputuskan di ADR.

---

## 1. Dasar dan Batas

- Rujukan utama: OWASP ASVS 5.0.0. Format rujukan: `v5.0.0-<bab>.<bagian>.<butir>`.
- Dasar: butir **Level 1**. Butir Level 2 atau 3 hanya dimasukkan bila sudah gratis lewat default Better Auth atau murah dikerjakan, dan selalu diberi label level.
- Dokumen ini **bukan klaim kepatuhan ASVS Level 1 penuh**. Cakupannya baru US-102. Story lain ditambahkan satu per satu.
- Threat modeling belum dimulai. Celah yang ditemukan di sana menambah entri baru di sini.

## 2. Aturan Dokumen

- Setiap entri memuat: ID, requirement, story terkait, rujukan ASVS, level, dan cara verifikasi.
- Acceptance criteria merujuk ID SR, tidak menyalin isinya.
- Hanya butir yang terkait story yang sudah ada yang dimasukkan.

---

## 3. Requirement

### 3.1 Inti (ASVS Level 1)

| ID | Requirement | Story | Rujukan | Level | Cara verifikasi |
|---|---|---|---|---|---|
| SR-001 | Percobaan login gagal dibatasi, cara konfigurasinya didokumentasikan, dan akun tidak terkunci permanen | US-102 | v5.0.0-6.3.1 | L1 | Kirim [6] percobaan gagal beruntun dari klien yang sama: ditolak sementara. Setelah jendela waktu berlalu, login valid berhasil. |
| SR-002 | Logout dan expiry membuat sesi tidak dapat dipakai lagi (invalidasi di server) | US-102 | v5.0.0-7.4.1 | L1 | Simpan token sebelum logout, pakai lagi setelah logout: ditolak. |
| SR-003 | Login membuat sesi baru dan mengakhiri sesi sebelumnya | US-102 | v5.0.0-7.2.4 | L1 | Bandingkan token sebelum dan sesudah login: berbeda, dan token lama tidak terautentikasi. |
| SR-004 | Cookie sesi memakai atribut `Secure` | US-102 | v5.0.0-3.3.1 | L1 | Periksa header `Set-Cookie` sesi: memuat `Secure`. |

### 3.2 Di atas Level 1 (diberi label)

| ID | Requirement | Story | Rujukan | Level | Alasan masuk | Cara verifikasi |
|---|---|---|---|---|---|---|
| SR-005 | Respons login gagal (isi pesan dan status HTTP) identik untuk semua penyebab. Berlaku untuk login, bukan registrasi. | US-102 | v5.0.0-6.3.8 | L3 | Murah dikerjakan | Bandingkan respons untuk email tidak terdaftar dan kata sandi salah: identik. |
| SR-006 | Sesi berakhir setelah [7] hari tanpa aktivitas. Batas absolut tidak ditetapkan di MVP. | US-102 | v5.0.0-7.3.1 | L2 | Default Better Auth | Sesi yang tidak aktif lebih dari [7] hari ditolak. |
| SR-007 | Cookie sesi memakai atribut `HttpOnly` dan `SameSite=Lax` | US-102 | v5.0.0-3.3.2, 3.3.4 | L2 | Default Better Auth | Periksa `Set-Cookie`: memuat `HttpOnly` dan `SameSite=Lax`. Cookie sesi tidak terbaca lewat `document.cookie`. |
| SR-008 | Login berhasil dan gagal dicatat (waktu, akun yang dicoba, asal klien, hasil). Kata sandi tidak pernah muncul di log. | US-102 | v5.0.0-16.3.1 | L2 | Disetujui sebagai kebutuhan proyek | Lakukan login berhasil dan gagal: ada entri log, dan log tidak memuat kata sandi. |

### 3.3 Keputusan proyek (di luar ASVS)

| ID | Requirement | Story | Rujukan | Cara verifikasi |
|---|---|---|---|---|
| SR-009 | Redirect setelah login hanya ke jalur internal. Kecocokan peran dengan halaman tujuan dicek di server. Kembali ke halaman tidak menjalankan aksi otomatis (misalnya "Pesan"). | US-102 | Tidak ada rujukan ASVS yang ditemukan (inferensi) | Login dengan parameter tujuan berupa alamat eksternal: diabaikan. Login dengan tujuan yang tidak boleh diakses perannya: ke halaman default. Tujuan berupa aksi tidak dijalankan. |

### 3.4 Rujukan ASVS, level belum terkonfirmasi

| ID | Requirement | Story | Rujukan | Cara verifikasi |
|---|---|---|---|---|
| SR-010 | Semua akses klien ke aplikasi lewat HTTPS, tanpa fallback ke koneksi tidak terenkripsi | US-102 | v5.0.0-12.2.1 | Akses lewat HTTP dialihkan ke HTTPS atau tidak dilayani. |

---

## 4. Deviasi Sadar

- **Registrasi dan respons generik.** v5.0.0-6.3.8 meminta registrasi dan lupa password juga tidak membocorkan keberadaan akun. US-101 menolak email yang sudah terdaftar, jadi registrasi dikecualikan dari SR-005. Pembatasan sign-up yang ketat diputuskan di ADR.
- **Waktu respons.** v5.0.0-6.3.8 juga mencakup waktu respons. SR-005 hanya mencakup isi pesan dan status HTTP, dan waktu respons tidak diuji.
- **Batas absolut masa sesi.** v5.0.0-7.3.2 (L2) tidak diterapkan di MVP.

## 5. Diserahkan ke ADR

- Dasar rate limit (IP atau per akun), penanganan header IP di balik proxy, dan penyimpanan data rate limit.
- Angka final: jumlah percobaan dan jendela waktu (SR-001), masa sesi (SR-006).
- Konfigurasi Better Auth untuk SR-003, SR-004, SR-007.
- Mekanisme logging untuk SR-008.
- Pembatasan sign-up (lihat deviasi registrasi).

## 6. Catatan Verifikasi Sumber

- Teks dan level butir 7.2.4, 7.3.1, 7.4.1, 3.3.1, 3.3.2, 3.3.4, 16.3.1, dan 6.3.8 dicek ke sumber OWASP (berkas di repositori ASVS atau taksonomi Cornucopia).
- Level L1 untuk butir 6.3.1 berasal dari sumber pihak ketiga, bukan dari berkas resmi. Perlu dicek ke daftar resmi (CSV ASVS 5.0.0).
- Level butir 12.2.1 belum terkonfirmasi.
- Perilaku tombol back pada AC US-102 berasal dari ASVS 4.0.3 butir 3.3.1, bukan dari 5.0.