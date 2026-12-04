# Security Requirements

**Nama project:** Swith  
**Status:** Draft  
**Dokumen terkait:** `001-product-backlog.md`, `002-user-story.md`, `003-acceptance-criteria.md`

Dokumen ini memuat syarat keamanan teknis lintas story. Acceptance criteria tetap berisi perilaku yang bisa dites tanpa pengetahuan teknis dan merujuk ke ID di dokumen ini. Cara implementasi (angka, konfigurasi, pilihan mekanisme) diputuskan di ADR.

---

## 1. Dasar dan Batas

- Rujukan utama: OWASP ASVS 5.0.0. Format rujukan: `v5.0.0-<bab>.<bagian>.<butir>`.
- Dasar: butir **Level 1**. Butir Level 2 atau 3 hanya dimasukkan bila sudah gratis lewat default Better Auth atau murah dikerjakan, dan selalu diberi label level.
- Dokumen ini **bukan klaim kepatuhan ASVS Level 1 penuh**. Cakupannya baru US-101 sampai US-105, pembatas penyalahgunaan di E4 dan E5 (SR-043 sampai SR-045), dan logging lintas story. Story lain ditambahkan satu per satu.
- Logging (bab V16 ASVS) tidak punya butir Level 1. Semua entri logging di bagian 3.4 berlabel L2 dan masuk karena murah dikerjakan.
- Verifikasi identitas oleh Admin hanya berlaku untuk Pemasok. Peminta tidak diverifikasi, sehingga gerbangnya diganti profil lengkap dan pembatas perilaku (lihat bagian 4).
- Threat modeling belum dimulai. Celah yang ditemukan di sana menambah entri baru di sini.

## 2. Aturan Dokumen

- Setiap entri memuat: ID, requirement, story terkait, rujukan ASVS, level, dan cara verifikasi.
- Acceptance criteria merujuk ID SR, tidak menyalin isinya.
- Angka batas ditulis hanya di acceptance criteria (dalam kurung siku bila masih sementara). SR merujuk ke AC dan tidak mengulang angkanya.
- Hanya butir yang terkait story yang sudah ada yang dimasukkan.
- Entri lintas story (misalnya logging) tidak diacu dari AC, karena bukan perilaku yang dites pengguna.

---

## 3. Requirement

### 3.1 Inti (ASVS Level 1)

| ID | Requirement | Story | Rujukan | Level | Cara verifikasi |
|---|---|---|---|---|---|
| SR-001 | Percobaan login gagal dibatasi, cara konfigurasinya didokumentasikan, dan akun tidak terkunci permanen | US-102 | v5.0.0-6.3.1 | L1 | Kirim [6] percobaan gagal beruntun dari klien yang sama: ditolak sementara. Setelah jendela waktu berlalu, login valid berhasil. |
| SR-002 | Logout dan expiry membuat sesi tidak dapat dipakai lagi (invalidasi di server) | US-102 | v5.0.0-7.4.1 | L1 | Simpan token sebelum logout, pakai lagi setelah logout: ditolak. |
| SR-003 | Login membuat sesi baru dan mengakhiri sesi sebelumnya | US-102 | v5.0.0-7.2.4 | L1 | Bandingkan token sebelum dan sesudah login: berbeda, dan token lama tidak terautentikasi. |
| SR-004 | Cookie sesi memakai atribut `Secure`, dan nama cookie memakai prefix `__Host-` atau `__Secure-` | US-102 | v5.0.0-3.3.1 | L1 | Periksa header `Set-Cookie` sesi: memuat `Secure`, dan nama cookie berawalan `__Host-` atau `__Secure-`. |
| SR-010 | Semua akses klien ke aplikasi lewat HTTPS, tanpa fallback ke koneksi tidak terenkripsi | US-102 | v5.0.0-12.2.1 | L1 | Akses lewat HTTP dialihkan ke HTTPS atau tidak dilayani. |
| SR-011 | Kata sandi diverifikasi persis seperti diterima, tanpa pemotongan atau perubahan huruf | US-101, US-102 | v5.0.0-6.2.8 | L1 | Daftar dengan kata sandi 64 sampai 128 karakter berisi unicode dan spasi, lalu login dengan kata sandi yang sama persis: berhasil. Login dengan variasi huruf besar/kecil atau versi terpotong: gagal. |
| SR-013 | Input kata sandi bertipe `password` dan mengizinkan paste serta pengelola kata sandi | US-101 | v5.0.0-6.2.6, 6.2.7 | L1 | Periksa kolom: bertipe `password`, paste berfungsi, dan pengelola kata sandi dapat mengisi otomatis. |
| SR-014 | Tidak ada akun default (misalnya "admin") dengan kredensial bawaan. Kata sandi awal akun Admin, bila dibuat sistem, acak, kedaluwarsa singkat atau sekali pakai, dan tidak menjadi kata sandi jangka panjang. | US-101, US-104 | v5.0.0-6.3.2, 6.4.1 | L1 | Periksa seed dan basis data pada deployment: tidak ada akun Admin berkredensial bawaan. Login dengan kredensial tebakan umum: gagal. Akun Admin pertama hanya dibuat lewat proses yang didokumentasikan. Kata sandi awal (jika ada) tidak dapat dipakai lagi setelah diganti atau kedaluwarsa. |
| SR-025 | Unggahan berkas Pemasok dibatasi sesuai AC US-103: ukuran dan jenis berkas dibatasi, ekstensi harus cocok dengan isi file (bukan hanya nama), path dan nama file di server dibuat sistem (bukan dari nama berkas pengguna), berkas tidak pernah dieksekusi, dan berkas disajikan sebagai unduhan (`Content-Disposition: attachment`). Peminta tidak mengunggah berkas. | US-103, US-105 | v5.0.0-5.2.1, 5.2.2, 5.3.1, 5.3.2, 3.2.1 | L1 | Unggah berkas melebihi batas ukuran: ditolak. Unggah file `.exe` yang diganti nama menjadi `.jpg`: ditolak. Unggah berkas bernama `../../x.pdf`: tersimpan dengan nama buatan sistem. Buka berkas lewat alamatnya: terunduh, tidak dirender di halaman. |
| SR-026 | Akses ke profil dan berkas dicek di server per data: hanya pemilik dan Admin. Pemasok dapat melihat nama, jenis, dan wilayah Peminta hanya pada pesanan atau permintaan yang menyangkut dirinya, dan WhatsApp Peminta hanya setelah pesanan "Dibayar". Pengguna lain ditolak walaupun sudah login dan tahu alamatnya. | US-103, US-404, US-502 | v5.0.0-8.2.1, 8.2.2, 8.3.1 | L1 | Login sebagai pengguna B, buka alamat profil dan berkas milik pengguna A: ditolak. Buka berkas tanpa login: ditolak. Akses sebagai Admin: berhasil. Login sebagai Pemasok, buka pesanan atau permintaan milik Pemasok lain: ditolak. Lihat daftar permintaan atau pesanan sebelum "Dibayar": respons tidak memuat WhatsApp Peminta. |
| SR-028 | Semua kolom profil (Pemasok dan Peminta) dan alasan penolakan divalidasi di server dengan daftar putih nilai, pola, dan batas panjang. Validasi di klien tidak diandalkan. | US-103, US-104, US-105 | v5.0.0-2.2.1, 2.2.2 | L1 | Kirim permintaan langsung ke server (tanpa formulir) dengan nilai di luar daftar, nomor WhatsApp tidak valid, nama lebih panjang dari batas, atau kolom kosong, untuk profil Pemasok maupun Peminta: ditolak. Kirim penolakan tanpa alasan atau dengan alasan lebih dari 500 karakter: ditolak. |
| SR-029 | Isi profil dan alasan penolakan ditampilkan sebagai teks dan di-encode sesuai konteks, tidak dirender sebagai HTML atau skrip | US-103, US-104, US-404, US-502 | v5.0.0-1.2.1, 3.2.2 | L1 | Isi nama usaha dengan `<script>alert(1)</script>` atau `<img src=x onerror=alert(1)>`: tampil sebagai teks di halaman publik dan di antrean Admin, tidak dijalankan. Isi nama Peminta dengan tag yang sama: tampil sebagai teks di daftar pesanan dan permintaan milik Pemasok. Isi alasan penolakan dengan tag yang sama: tampil sebagai teks di halaman status Pemasok. |
| SR-032 | Antrean verifikasi dan aksi setuju atau tolak hanya dapat diakses peran Admin, dicek di server (bukan hanya menu disembunyikan). Antrean hanya berisi Pemasok. | US-104 | v5.0.0-8.2.1, 8.3.1 | L1 | Login sebagai Pemasok atau Peminta, buka alamat antrean dan kirim keputusan langsung ke server: ditolak. Tanpa login: ditolak. Sebagai Admin: berhasil. |
| SR-033 | Keputusan verifikasi hanya diproses pada pengiriman profil Pemasok (pengajuan pertama atau revisi) yang berstatus "menunggu verifikasi", dan dijalankan sebagai satu operasi utuh. Keputusan kedua pada pengiriman yang sama ditolak tanpa mengubah hasil pertama. | US-104 | v5.0.0-2.3.1 (L1), 2.3.3 (L2) | L1 | Setujui pengiriman yang sudah disetujui atau ditolak: ditolak, status tetap. Putuskan akun yang belum mengirim profil: ditolak. Putuskan akun Peminta: ditolak. Kirim dua keputusan bersamaan pada pengiriman yang sama: satu berhasil, satu ditolak. |
| SR-035 | Permintaan yang mengubah data memakai metode non-GET dan divalidasi berasal dari aplikasi sendiri (header `Origin` dicocokkan dengan daftar origin tepercaya). Berlaku juga untuk rute buatan sendiri di luar handler Better Auth. Pengecekan CSRF bawaan tidak dimatikan. | Lintas story (US-101 sampai US-105, dan seluruh aksi yang mengubah data di E4 dan E5) | v5.0.0-3.5.1, 3.5.3 | L1 | Kirim permintaan kirim profil, ubah profil, setuju atau tolak, buat pesanan, dan buat permintaan dengan header `Origin` situs lain: ditolak. Panggil alamat aksi dengan GET: tidak mengubah data. Periksa konfigurasi: `disableCSRFCheck` dan `disableOriginCheck` tidak aktif, dan daftar origin tepercaya produksi tidak memuat `localhost`. |
| SR-037 | Perubahan profil (revisi Pemasok atau penyimpanan profil Peminta) dan akses ke revisi dicek di server per data: hanya pemilik profil. Identitas pemilik diambil dari sesi, bukan dari ID di body atau URL. Berkas yang direferensikan harus milik pengguna yang sama. | US-105 | v5.0.0-8.2.1, 8.2.2, 8.3.1 | L1 | Login sebagai pengguna B, ubah profil dengan ID profil atau pengguna A: ditolak. Sertakan ID berkas milik A pada revisi Pemasok B: ditolak. Tanpa login: ditolak. |
| SR-038 | Permintaan edit (revisi Pemasok dan penyimpanan profil Peminta) hanya memetakan field profil dari daftar putih. Field lain (peran, status, ID, tanggal, penanda verifikasi) ditolak atau diabaikan. Objek dari klien tidak diteruskan langsung ke model data. | US-105 | v5.0.0-2.2.1 (L1), 15.3.3 (L2, belum diverifikasi) | L1 | Kirim permintaan edit langsung ke server dengan tambahan `status`, `role`, `userId`, atau `verifiedAt`: tidak mengubah data apa pun. Kirim `null`, tipe salah (array untuk string), atau kolom kosong: ditolak. |
| SR-039 | Pembuatan revisi Pemasok dan keputusan Admin dijalankan sebagai satu operasi utuh. Hanya satu revisi menunggu per profil. Keputusan terikat ke ID revisi yang ditinjau, dan ditolak bila revisi itu sudah diputuskan atau diganti. | US-105, US-104 | v5.0.0-2.3.1 (L1), 2.3.3 (L2) | L1 | Kirim dua revisi bersamaan dari dua tab: satu berhasil, satu ditolak. Putuskan revisi yang sudah diputuskan: ditolak dan hasil pertama tetap. Kirim keputusan dengan ID revisi lama setelah ada revisi baru: ditolak. |

### 3.2 Di atas Level 1 (diberi label)

| ID | Requirement | Story | Rujukan | Level | Alasan masuk | Cara verifikasi |
|---|---|---|---|---|---|---|
| SR-005 | Respons login gagal (isi pesan dan status HTTP) identik untuk semua penyebab. Berlaku untuk login, bukan registrasi. | US-102 | v5.0.0-6.3.8 | L3 | Murah dikerjakan | Bandingkan respons untuk email tidak terdaftar dan kata sandi salah: identik. |
| SR-006 | Sesi berakhir setelah [7] hari tanpa aktivitas. Batas absolut tidak ditetapkan di MVP. | US-102 | v5.0.0-7.3.1 | L2 | Default Better Auth | Sesi yang tidak aktif lebih dari [7] hari ditolak. |
| SR-007 | Cookie sesi memakai atribut `HttpOnly` dan `SameSite=Lax` | US-102 | v5.0.0-3.3.2, 3.3.4 | L2 | Default Better Auth | Periksa `Set-Cookie`: memuat `HttpOnly` dan `SameSite=Lax`. Cookie sesi tidak terbaca lewat `document.cookie`. |
| SR-012 | Kata sandi hanya disimpan sebagai hash dengan fungsi hashing kata sandi yang berbiaya komputasi tinggi, tidak pernah dalam bentuk asli | US-101 | v5.0.0-11.4.2 | L2 | Default Better Auth (scrypt, perlu verifikasi di docs) | Periksa basis data: kolom kata sandi berisi hash, bukan teks asli. |
| SR-027 | Halaman publik hanya menyerahkan field profil Pemasok yang ada di daftar putih (nama usaha, jenis usaha, kota/kecamatan, lencana). WhatsApp dan berkas tidak pernah ikut terkirim ke klien publik, termasuk di respons API. Profil Peminta tidak pernah tampil di halaman publik. | US-103, US-302 | v5.0.0-8.2.3 | L2 | Murah lewat daftar putih field pada respons | Buka halaman detail barang dan periksa respons yang diterima klien tanpa login: tidak memuat WhatsApp atau alamat berkas. Cari data profil Peminta di halaman dan respons publik: tidak ada. |
| SR-031 | Unggahan berkas dibatasi lajunya per klien dan jumlah berkas per profil dibatasi sesuai AC US-103 | US-103, US-105 | v5.0.0-2.4.1 (L2), 5.2.4 (L3) | L2 | Murah, sejalan dengan SR-016 | Kirim unggahan beruntun dari klien yang sama melebihi batas: ditolak sementara. Unggah berkas melebihi jumlah maksimal per profil: ditolak. |
| SR-034 | Persetujuan Pemasok atau revisi berlaku pada permintaan berikutnya tanpa login ulang. Status verifikasi Pemasok dan kelengkapan profil Peminta dibaca dari basis data pada setiap pemeriksaan hak, bukan dari cache cookie sesi. | US-104, US-105, US-401, US-501 | v5.0.0-8.3.2 | L3 | Murah jika status dibaca dari basis data per permintaan | Admin menyetujui Pemasok atau revisi: perubahan langsung berlaku tanpa login ulang. Peminta melengkapi profil: langsung dapat memesan tanpa login ulang. Peminta mengosongkan field wajib: langsung tidak dapat memesan. |
| SR-041 | Pengiriman revisi Pemasok dan penyimpanan perubahan profil Peminta dibatasi lajunya per akun, sesuai batas pada AC US-105 | US-105 | v5.0.0-2.4.1 | L2 | Murah, sejalan dengan SR-016 dan SR-031 | Kirim perubahan berulang melebihi batas AC dari akun yang sama: ditolak sementara. Setelah jendela waktu berlalu, perubahan berhasil lagi. |
| SR-042 | Perubahan pada profil yang sudah ada (revisi Pemasok atau perubahan profil Peminta) memerlukan masukan ulang kata sandi, diverifikasi di server. Pengisian profil pertama tidak memerlukannya. | US-105 | v5.0.0-7.5.1 (belum diverifikasi, level dan bunyi perlu dicek) | L2 | Murah, mengurangi dampak sesi yang dibajak tanpa MFA | Kirim perubahan tanpa kata sandi atau dengan kata sandi salah: ditolak. Dengan kata sandi benar: diterima. Isi profil pertama tanpa kata sandi ulang: berhasil. Kata sandi tidak muncul di log (SR-022). |
| SR-043 | Jumlah pesanan berstatus "menunggu pembayaran" dibatasi per akun dan per barang, dan pesanan menunggu pembayaran kedaluwarsa otomatis sesuai batas pada AC US-401 dan US-402. Stok yang ditahan dikembalikan saat kedaluwarsa. | US-401, US-402 | v5.0.0-2.4.1 (diperluas ke logika bisnis) | L2 | Mengganti gerbang verifikasi untuk Peminta, murah bila dibuat bersama E4 | Buat pesanan kedua pada barang yang sama saat pesanan pertama masih menunggu: ditolak. Buat pesanan menunggu melebihi batas per akun: ditolak. Biarkan pesanan melewati batas waktu: status "Dibatalkan" dan stok kembali. |
| SR-044 | Jumlah permintaan barang gratis berstatus "menunggu" dibatasi per akun dan per barang, dan pengajuan permintaan dibatasi lajunya per akun, sesuai AC US-501 | US-501 | v5.0.0-2.4.1 | L2 | Murah, sejalan dengan SR-041 | Ajukan permintaan kedua pada barang yang sama saat permintaan pertama menunggu: ditolak. Ajukan permintaan melebihi batas per akun atau laju: ditolak sementara. |

### 3.3 Keputusan proyek (di luar ASVS)

| ID | Requirement | Story | Rujukan | Cara verifikasi |
|---|---|---|---|---|
| SR-009 | Redirect setelah login hanya ke jalur internal. Kecocokan peran dengan halaman tujuan dicek di server. Kembali ke halaman tidak menjalankan aksi otomatis (misalnya "Pesan"). | US-102 | Tidak ada rujukan ASVS yang ditemukan (inferensi) | Login dengan parameter tujuan berupa alamat eksternal: diabaikan. Login dengan tujuan yang tidak boleh diakses perannya: ke halaman default. Tujuan berupa aksi tidak dijalankan. |
| SR-015 | Peran dan status awal akun ditentukan server. Pendaftaran hanya menerima peran Pemasok atau Peminta, dan nilai dari klien untuk peran lain (Admin) atau status ditolak atau diabaikan. Pemasok dimulai dengan status "menunggu verifikasi". Peminta tidak memiliki status verifikasi. | US-101 | Tidak ada rujukan ASVS yang diverifikasi (inferensi) | Kirim permintaan pendaftaran dengan peran Admin: ditolak. Kirim dengan status "terverifikasi" (peran apa pun): diabaikan, akun Pemasok tetap "menunggu verifikasi" dan akun Peminta tidak memiliki status verifikasi. |
| SR-016 | Pendaftaran dibatasi lajunya per klien. Angka ditentukan di ADR. | US-101 | Perluasan v5.0.0-6.3.1 (bukan bunyi butirnya) | Kirim pendaftaran beruntun dari klien yang sama melebihi batas: ditolak sementara. Setelah jendela waktu berlalu, pendaftaran berhasil lagi. |
| SR-017 | Email dinormalisasi (huruf besar/kecil disamakan, spasi tepi dibuang) dan divalidasi formatnya sebelum dicek keunikan | US-101 | Tidak ada rujukan ASVS yang diverifikasi (inferensi) | Daftar `a@x.com`, lalu daftar `  A@X.com `: ditolak sebagai duplikat. Email berformat tidak valid ditolak. |
| SR-030 | Alur pengiriman profil ditegakkan di server: hanya peran Pemasok yang dapat mengirim profil untuk diverifikasi. Profil Pemasok hanya dapat dikirim jika belum pernah dikirim atau setelah ditolak (Pemasok terverifikasi mengirim revisi, US-105), terkunci selama menunggu verifikasi, dan pengirimannya tidak dapat mengubah status verifikasi. Peminta menyimpan profil langsung tanpa status verifikasi dan tanpa berkas. | US-103, US-105 | Terkait v5.0.0-2.3.1 (L1) untuk urutan langkah, selebihnya inferensi | Kirim profil Pemasok sebagai Admin: ditolak. Kirim ulang saat status menunggu: ditolak. Sertakan status "terverifikasi" pada permintaan dari Pemasok atau Peminta: diabaikan atau ditolak, tidak ada status yang berubah. Setelah ditolak, kirim ulang: berhasil dan masuk antrean. Peminta mengirim berkas identitas: ditolak. |
| SR-036 | Setiap keputusan Admin pada pengiriman profil Pemasok (pengajuan pertama maupun revisi) disimpan sebagai data aplikasi (Admin, waktu, hasil, alasan), dapat dilihat Admin pada riwayat profil, dan tidak dapat diubah atau dihapus lewat aplikasi. Pemilik profil hanya melihat hasil dan alasan. | US-104 | Terkait v5.0.0-16.3.3 (L2), selebihnya keputusan proyek | Setujui lalu tolak (setelah kirim ulang) beberapa pengiriman: riwayat memuat semua keputusan dengan Admin, waktu, hasil, dan alasan. Tidak ada fungsi untuk mengubah atau menghapus riwayat. Pemilik profil tidak melihat identitas Admin. |
| SR-040 | Revisi Pemasok yang menunggu tidak mengubah profil aktif, status akun, lencana, postingan, pesanan, atau data yang tampil kepada pihak lain. Halaman publik dan kontak lawan transaksi dibaca dari profil aktif. Persetujuan revisi menggantikan profil aktif pada permintaan berikutnya. | US-105, US-302, US-303, US-404, US-503 | Tidak ada rujukan ASVS (keputusan proyek, menutup risiko pencucian verifikasi dan pemblokiran akun sah) | Kirim revisi berisi nama usaha dan WhatsApp baru: halaman publik, lencana, dan kontak di pesanan tetap menampilkan nilai lama. Setujui revisi: nilai baru langsung tampil tanpa login ulang. Tolak revisi: nilai lama tetap. |
| SR-045 | Nama dan WhatsApp Peminta disalin ke pesanan atau permintaan saat dibuat. Pemasok melihat salinan itu, bukan profil Peminta yang berlaku sekarang. Perubahan profil Peminta sesudahnya tidak mengubah salinan. | US-401, US-404, US-501, US-502, US-105 | Tidak ada rujukan ASVS (keputusan proyek, pengganti verifikasi Admin untuk Peminta) | Peminta membuat pesanan lalu mengganti nama dan WhatsApp: Pemasok masih melihat nilai lama pada pesanan itu. Pesanan baru memakai nilai baru. |

### 3.4 Logging (lintas story, ASVS V16, semua L2)

Bab V16 tidak punya butir Level 1, sehingga semua entri di bagian ini berlabel L2 dan masuk karena murah dikerjakan.

| ID | Requirement | Story | Rujukan | Level | Alasan masuk | Cara verifikasi |
|---|---|---|---|---|---|---|
| SR-008 | Semua operasi autentikasi, berhasil dan gagal, dicatat | Lintas story | v5.0.0-16.3.1 | L2 | Disetujui sebagai kebutuhan proyek | Lakukan login berhasil dan gagal: ada entri log untuk masing-masing. |
| SR-018 | Setiap entri log memuat waktu (UTC), komponen, pelaku (id pengguna atau klien), kejadian, dan hasil | Lintas story | v5.0.0-16.2.1, 16.2.2 | L2 | Murah, cukup logger berformat JSON | Periksa entri log: semua kolom terisi, waktu dalam UTC atau berzona waktu eksplisit. |
| SR-019 | Otorisasi gagal dicatat (akses halaman atau aksi yang tidak sesuai peran, termasuk akses ke profil, berkas, pesanan, atau permintaan milik pengguna lain) | Lintas story | v5.0.0-16.3.2 | L2 | Murah, sejalan dengan SR-009 dan SR-026 | Akses halaman Admin sebagai Peminta, atau berkas atau pesanan milik pengguna lain: ditolak dan ada entri log. |
| SR-020 | Percobaan melewati kontrol keamanan dicatat: kena rate limit, pendaftaran dengan peran atau status terlarang, redirect eksternal ditolak, unggahan berkas ditolak (jenis, ukuran, atau isi tidak sesuai), keputusan verifikasi pada pengiriman yang tidak berstatus menunggu ditolak, revisi kedua saat sudah ada revisi menunggu ditolak, permintaan edit dengan field terlarang ditolak, pesanan atau permintaan melebihi batas ditolak, dan permintaan dari origin tidak tepercaya ditolak | Lintas story | v5.0.0-16.3.3 | L2 | Murah, kejadiannya sudah ada di SR-001, 009, 015, 016, 025, 031, 033, 035, 038, 039, 041, 043, 044 | Picu masing-masing kejadian: ada entri log. |
| SR-021 | Error tak terduga dan kegagalan kontrol keamanan dicatat | Lintas story | v5.0.0-16.3.4 | L2 | Murah | Picu error tak terduga di lingkungan uji: ada entri log dengan detail error. |
| SR-022 | Kata sandi tidak pernah masuk log. Token sesi hanya muncul dalam bentuk hash atau masking. | Lintas story | v5.0.0-16.2.5 | L2 | Murah, tapi mudah terlewat | Lakukan registrasi dan login, lalu cari kata sandi dan token sesi di semua log: tidak ditemukan utuh. |
| SR-023 | Data yang masuk log di-encode untuk mencegah log injection | Lintas story | v5.0.0-16.4.1 | L2 | Murah lewat logger terstruktur (JSON) | Kirim input berisi baris baru atau karakter kontrol: tercatat sebagai satu entri, tidak memecah log. |
| SR-024 | Klien hanya menerima pesan error generik, tanpa stack trace, query, atau rahasia | Lintas story | v5.0.0-16.5.1 | L2 | Murah | Picu error tak terduga: respons ke klien generik, detail hanya ada di log. |

---

## 4. Deviasi Sadar

- **Registrasi dan respons generik.** v5.0.0-6.3.8 meminta registrasi dan lupa password juga tidak membocorkan keberadaan akun. US-101 menolak email yang sudah terdaftar, jadi registrasi dikecualikan dari SR-005. Mitigasi parsialnya adalah SR-016 (pembatasan laju pendaftaran).
- **Waktu respons.** v5.0.0-6.3.8 juga mencakup waktu respons. SR-005 hanya mencakup isi pesan dan status HTTP, dan waktu respons tidak diuji.
- **Batas absolut masa sesi.** v5.0.0-7.3.2 (L2) tidak diterapkan di MVP.
- **Daftar kata sandi umum.** v5.0.0-6.2.4 (L1) tidak diterapkan. Kata sandi seperti "password123" lolos selama memenuhi panjang minimum. Alasan: batas waktu MVP (14 hari) dan butuh kerja tambahan (daftar kata sandi dan hook pengecekan). Risiko yang diterima: akun dengan kata sandi lemah masih bisa ditebak di bawah batas SR-001. Ditinjau ulang jika ada waktu tersisa.
- **Kepemilikan email.** US-101 tidak membuktikan kepemilikan email, sehingga siapa pun bisa mendaftar dengan email orang lain. Mitigasi di MVP: Pemasok melalui verifikasi Admin (US-104). Peminta tidak diperiksa siapa pun, tetapi dampaknya kecil karena tidak ada email transaksional dan notifikasi hanya di dalam aplikasi.
- **Peminta tanpa verifikasi identitas.** Peminta tidak diverifikasi Admin dan tidak mengunggah berkas identitas, karena risiko transaksinya ditanggung escrow dan verifikasi dipusatkan pada Pemasok. Risiko yang diterima: akun Peminta anonim bisa menyalahgunakan stok (menahan stok tanpa membayar) atau membanjiri permintaan barang gratis. Mitigasi: SR-043, SR-044, SR-045, dan profil ringan wajib sebelum memesan atau meminta.
- **Pemindaian antivirus pada unggahan.** v5.0.0-5.4.3 (L2) tidak diterapkan di MVP, karena butuh layanan tambahan dan waktu. Risiko yang diterima: Admin membuka berkas dari pihak asing yang belum dipindai. Mitigasi parsial: SR-025 (jenis berkas dibatasi, isi dicek, berkas disajikan sebagai unduhan).
- **Metadata berkas.** v5.0.0-14.2.8 (L3) tidak diterapkan. Metadata foto, misalnya lokasi GPS, tidak dibuang. Dampak dibatasi oleh SR-026 (hanya pemilik dan Admin yang dapat membuka berkas).
- **Retensi dan klasifikasi data sensitif.** v5.0.0-14.1.1, 14.1.2 (L2), dan 14.2.7 (L3) tidak diterapkan. Lama penyimpanan dan penghapusan berkas identitas (hanya dari Pemasok) belum ditetapkan. Risiko yang diterima: data sensitif menumpuk dan memperbesar dampak kebocoran. Dapat diterima untuk MVP lomba dengan data demo.
- **Autentikasi Admin satu faktor dan tanpa lapisan tambahan.** v5.0.0-6.3.3 (L2, MFA), 7.5.3 (L3, verifikasi ulang sebelum aksi sensitif), 2.3.5 (L3, persetujuan lebih dari satu orang), dan 8.4.2 (L3, lapisan keamanan antarmuka Admin) tidak diterapkan di MVP. Alasan: batas waktu 14 hari, dan waktu lebih baik dipakai untuk Epic E4. Risiko yang diterima: satu akun Admin yang dibobol dapat menyetujui identitas palsu dan membuka berkas identitas (SR-026). Mitigasi: SR-014 (akun Admin dibuat lewat proses terkontrol dengan kata sandi awal acak), SR-001 (login dibatasi lajunya), SR-008 (login dicatat), dan SR-036 (riwayat keputusan). Ditinjau ulang jika E4 sudah selesai dan waktu tersisa. Jika diterapkan, MFA Admin memakai TOTP lewat plugin Two-Factor Better Auth, bukan OTP lewat email, karena v5.0.0-6.3.6 (L3) tidak membolehkan email sebagai faktor autentikasi.
- **MFA untuk Pemasok dan Peminta, dan pemberitahuan perubahan kontak lewat kanal lain.** v5.0.0-6.3.3 (L2) tidak diterapkan untuk pengguna selain Admin, dan tidak ada notifikasi perubahan kontak lewat email, karena batas waktu 14 hari dan layanan email belum ada. Notifikasi di dalam aplikasi tidak melindungi dari pembajak sesi. Risiko yang diterima: sesi pengguna yang dibajak dapat mengubah kontak. Mitigasi: untuk Pemasok, SR-040 (data baru tidak tampil sebelum Admin menyetujui) dan perbandingan nilai di antrean Admin. Untuk Peminta, SR-045 (salinan kontak di pesanan yang sudah berjalan). Untuk keduanya, SR-042 (kata sandi ulang) dan SR-041 (batas laju). Ditinjau ulang bersama MFA Admin bila waktu tersisa.
- **Pengelolaan dan perlindungan log.** Butir v5.0.0-16.1.1 (inventaris log termasuk retensi), 16.2.3 (log hanya ke tujuan yang terdokumentasi), 16.4.2 (log tidak bisa diubah dan dilindungi dari akses tanpa izin), dan 16.4.3 (log dikirim ke sistem terpisah) tidak diterapkan di MVP. Alasan: batas waktu dan bergantung pada hosting. Risiko yang diterima: jika aplikasi dibobol, log bisa ikut diubah.
- **Penanganan error lanjutan.** v5.0.0-16.5.2 sampai 16.5.4 tidak diterapkan di MVP. Butir 16.5.3 (jangan fail-open) ditinjau ulang saat mengerjakan Epic E4 (escrow).

## 5. Diserahkan ke ADR

- Dasar rate limit (IP atau per akun), penanganan header IP di balik proxy, dan penyimpanan data rate limit.
- Angka final: jumlah percobaan dan jendela waktu (SR-001), masa sesi (SR-006), batas laju pendaftaran (SR-016), batas ukuran berkas dan laju unggahan (SR-025, SR-031, angka sementara ada di AC US-103), batas perubahan profil (SR-041), serta batas pesanan dan permintaan (SR-043, SR-044). Batas ukuran berkas perlu dicek terhadap batas body request pada hosting yang dipilih.
- Konfigurasi Better Auth untuk SR-003, SR-004, SR-007, SR-012. Prefix `__Secure-` dan atribut `Secure` aktif otomatis bila `baseURL` berawalan https atau `useSecureCookies` aktif, sehingga produksi harus memakai https. Cache cookie sesi (`session.cookieCache`) tidak diaktifkan (SR-034).
- Cara membuat akun Admin pertama (SR-014).
- Cara memastikan peran dan status tidak bisa diisi klien, misalnya opsi `input: false` pada field tambahan Better Auth (SR-015, SR-030, SR-038, perlu diverifikasi di docs).
- Pengecekan `Origin` pada rute buatan sendiri yang mengubah data, karena pengecekan bawaan Better Auth hanya berjalan untuk permintaan lewat handler-nya (SR-035). Daftar `trustedOrigins` hanya berisi domain produksi.
- Struktur data pengiriman profil Pemasok: pengajuan pertama dan revisi sebagai satu tabel, dengan profil aktif sebagai pengiriman disetujui terbaru. Tabel ini sekaligus menjadi riwayat keputusan dan bahan perbandingan nilai untuk Admin (SR-036, SR-039, SR-040).
- Cara menjamin satu revisi menunggu per profil secara atomik, misalnya indeks unik parsial pada status menunggu atau kunci di dalam transaksi (SR-039).
- Cara menghitung "profil lengkap" Peminta sebagai nilai turunan di server, bukan kolom yang bisa dikirim klien (SR-034).
- Mekanisme kedaluwarsa pesanan menunggu pembayaran (pengecekan saat akses atau tugas terjadwal) dan pengembalian stok yang atomik (SR-043).
- Struktur salinan data Peminta pada pesanan dan permintaan (SR-045).
- Cara memverifikasi ulang kata sandi di server untuk SR-042 (perlu dicek apakah Better Auth menyediakan verifikasi kata sandi tanpa membuat sesi baru).
- Nasib berkas profil aktif lama setelah revisi disetujui (dihapus atau diarsipkan), terkait deviasi retensi data sensitif.
- Pembuatan perbandingan nilai lama dan baru untuk Admin sebagai teks yang di-encode (SR-029).
- Struktur data riwayat keputusan Admin dan cara memastikannya tidak dapat diubah lewat aplikasi (SR-036).
- Mekanisme normalisasi email (SR-017).
- Penyimpanan berkas (SR-025, SR-026): lokasi penyimpanan yang tidak dapat diakses publik, cara berkas disajikan hanya lewat pemeriksaan akses di server, dan cara memeriksa isi file (magic bytes atau menulis ulang gambar).
- Sumber data daftar wilayah (kota/kabupaten dan kecamatan) yang dipakai bersama di US-103, US-201, dan US-304 (SR-028).
- Mekanisme daftar putih field pada respons publik (SR-027).
- Mekanisme logging (pustaka logger, format JSON, tujuan penyimpanan) untuk SR-008 dan SR-018 sampai SR-023.
- Penanganan email pada log login gagal (SR-008): pengguna kadang salah mengetik kata sandi di kolom email, jadi email mentah bisa memuat kata sandi. Putuskan apakah email di-mask, di-hash, atau dicatat utuh, selaras dengan SR-022.
- Retensi log.
- Tujuan pencairan dana Pemasok (rekening atau e-wallet) untuk US-403, karena penyedia pembayaran biasanya meminta data penerima dana (perlu dicek per penyedia).

## 6. Catatan Verifikasi Sumber

- Teks dan level semua butir ASVS yang dirujuk di dokumen ini dicek ke berkas resmi ASVS 5.0.0 (JSON di repositori OWASP/ASVS): 1.2.1, 2.2.1, 2.2.2, 2.3.1, 2.3.3, 2.3.5, 2.4.1, 3.2.1, 3.2.2, 3.3.1, 3.3.2, 3.3.4, 3.5.1, 3.5.3, 5.2.1, 5.2.2, 5.2.4, 5.3.1, 5.3.2, 5.4.3, 6.2.4 sampai 6.2.9, 6.3.1, 6.3.2, 6.3.3, 6.3.6, 6.3.8, 6.4.1, 7.2.4, 7.3.1, 7.3.2, 7.4.1, 7.5.3, 8.2.1, 8.2.2, 8.2.3, 8.3.1, 8.3.2, 8.4.2, 11.4.2, 12.2.1, 14.1.1, 14.1.2, 14.2.7, 14.2.8, dan seluruh butir V16.
- V16 tidak memiliki butir Level 1. Tidak ada butir L1 di bab lain yang menyebut logging.
- 5.2.2 (L1) berlaku pada file yang dipakai untuk keputusan bisnis atau keamanan. Berkas identitas dipakai Admin untuk memverifikasi, sehingga masuk. Untuk L2 ke atas butir ini berlaku untuk semua file.
- Perilaku Better Auth yang sudah dicek ke docs dan kode sumber (branch `main`, 3 Desember 2026): cookie memakai `HttpOnly`, `SameSite=Lax`, serta `Secure` dan prefix `__Secure-` bila https atau `useSecureCookies` aktif. Pengecekan CSRF bawaan hanya untuk permintaan lewat handler Better Auth, bukan rute buatan sendiri. `cookieCache` tidak aktif secara default, dan bila aktif data sesi bisa basi sampai `maxAge` habis. Sesi berlaku 7 hari dan diperpanjang saat dipakai setelah `updateAge` (1 hari). Plugin Two-Factor mendukung TOTP dan OTP.
- Perilaku Better Auth yang belum diverifikasi: scrypt sebagai default hashing, opsi `input: false`, hook sebelum sign-up, rate limit `/sign-up`, dan apakah field tambahan seperti status ikut basi saat `cookieCache` aktif (kesimpulan, belum dites). Versi yang dipakai belum dikunci (npm terbaru saat dicek: 1.7.29).
- Batas ukuran body request pada hosting belum dicek. Angka [5 MB] di AC US-103 adalah angka awal.
- Metadata gambar ikut terbuang saat gambar ditulis ulang belum dicek pada pustaka yang akan dipakai.
- Rujukan sumber lain untuk logging (misalnya OWASP Logging Cheat Sheet) belum dibuka.
- Perilaku tombol back pada AC US-102 berasal dari ASVS 4.0.3 butir 3.3.1, bukan dari 5.0.
- Belum diverifikasi ke berkas resmi ASVS 5.0.0: butir 15.3.3 (SR-038) dan 7.5.1 (SR-042). Level dan bunyinya perlu dicek sebelum dokumen dianggap final.

---

## 7. Epic E4: Transaksi Berbayar (Escrow)

Bagian ini menambahkan persyaratan keamanan khusus Epic E4 (`US-401` sampai `US-408`) yang melengkapi aturan yang sudah ada di bagian 3 (`SR-026`, `SR-029`, `SR-034`, `SR-035`, `SR-040`, `SR-043`, `SR-045`, serta logging `SR-018` sampai `SR-024`). Format ID `SR-4xx-nn` mengikuti usulan pembagian per-epic agar tidak bentrok dan siap diselaraskan dengan format final tim sebelum PR.

### 7.1 Inti (ASVS Level 1)

| ID | Requirement | Story | Rujukan | Level | Cara verifikasi |
|---|---|---|---|---|---|
| SR-401-01 | Hanya akun dengan peran Peminta yang profilnya lengkap (`US-103`) yang dapat membuat pesanan pada barang berbayar berstatus "aktif", ditegakkan di server | US-401 | v5.0.0-8.2.1, 8.3.1 | L1 | Kirim permintaan pesan tanpa login, sebagai Peminta berprofil belum lengkap, sebagai Pemasok atau Admin, dan pada barang gratis/ditutup/habis: semua ditolak di server. |
| SR-401-02 | Jumlah pesanan dan status barang divalidasi di server sesuai aturan AC US-401. Total harga dihitung di server dari harga tersimpan saat pesanan dibuat × jumlah dan dikunci (snapshot) pada pesanan sehingga perubahan harga barang sesudahnya tidak memengaruhi pesanan berjalan maupun pembayaran; referensi harga dari klien hanya dipakai untuk menolak pesanan bila harga di server sudah berubah sebelum pesanan dibuat, bukan untuk menentukan total | US-401, US-402 | v5.0.0-2.2.1, 2.2.2 | L1 | Kirim jumlah `0`, `-1`, desimal, melebihi stok, atau manipulasi harga/total pada payload request: input tidak valid ditolak dan total tidak pernah mengikuti harga klien. Ubah harga barang sebelum submit pesanan: ditolak dengan harga terbaru. Ubah harga setelah pesanan "Menunggu pembayaran": nominal pesanan dan pembayaran tetap memakai harga saat pesanan dibuat. |
| SR-402-01 | Akses dan aksi atas data E4 dicek di server per objek: hanya Peminta pemilik pesanan (bayar, batal, konfirmasi, lapor, riwayat), Pemasok pemilik barang (pesanan masuk), Admin (daftar & putus laporan), Peminta/Pemasok terkait + Admin (hasil keputusan), dan penerima notifikasi (daftar & status baca). Tidak mengandalkan penyembunyian tombol UI | US-402, US-403, US-404, US-405, US-407, US-408 | v5.0.0-8.2.2, 8.3.1 | L1 | Login sebagai pengguna B dan akses/ubah pesanan, laporan, hasil keputusan, atau notifikasi milik pengguna A, serta panggil aksi Admin sebagai non-Admin: semua ditolak di server. |
| SR-402-02 | Perubahan status pesanan hanya mengikuti urutan state machine di AC US-402 sampai US-406, tanpa melompati langkah atau memproses ulang status final | US-402, US-403, US-405, US-406 | v5.0.0-2.3.1 | L1 | Kirim konfirmasi/lapor pada status "Menunggu pembayaran", bayar ulang pada "Dibayar"/"Dibatalkan", lapor kedua pada "Dilaporkan", atau putus ulang laporan final: semua ditolak. |
| SR-404-01 | Respons data pesanan dan notifikasi hanya mengembalikan field yang diperlukan sesuai peran dan status; kontak WhatsApp kedua pihak tidak ikut dikirim sebelum status "Dibayar" atau saat "Dibatalkan", dan notifikasi tidak memuat token transaksi atau detail instrumen pembayaran | US-404, US-407, US-408 | v5.0.0-15.3.1 | L1 | Periksa respons server untuk detail pesanan "Menunggu pembayaran"/"Dibatalkan" dan payload notifikasi: kontak WhatsApp tidak terkirim dan tidak ada token/data sensitif pembayaran. |
| SR-405-01 | Alasan laporan tertulis divalidasi di server agar tidak kosong/hanya spasi dan sesuai batas panjang di AC US-405, serta daftar seluruh laporan dan keputusan sengketa dibatasi khusus peran Admin di server | US-405 | v5.0.0-2.2.1, 8.2.1, 8.3.1 | L1 | Kirim laporan dengan teks kosong/spasi atau melebihi batas panjang, dan akses antrean/keputusan laporan sebagai Peminta atau Pemasok: semua ditolak di server. |

### 7.2 Di atas Level 1 (diberi label)

| ID | Requirement | Story | Rujukan | Level | Alasan masuk | Cara verifikasi |
|---|---|---|---|---|---|---|
| SR-401-04 | Pembuatan pesanan + pengurangan stok, pembatalan + pemulihan stok, serta penyelesaian/refund berjalan secara transaksi atomik dengan penguncian logika bisnis sehingga stok tidak pernah negatif dan pelepasan/pengembalian dana maupun pemulihan stok tidak terjadi lebih dari sekali | US-401, US-402, US-403, US-405, US-406 | v5.0.0-2.3.3, 2.3.4 | L2 | Murah lewat transaksi dan penguncian basis data; menutup risiko bug fatal K2 | Kirim dua permintaan pesan bersamaan pada stok tersisa 1 dan dua permintaan konfirmasi/keputusan/auto-confirm bersamaan: hanya satu berhasil, stok tidak negatif, dana hanya diproses satu kali. |
| SR-404-02 | Pembatasan akses tingkat field (kontak WhatsApp kedua pihak) ditegakkan di server berdasarkan status pesanan sesuai AC US-404 | US-404, US-407 | v5.0.0-8.2.3 | L2 | Murah (proyeksi field bersyarat di server), sejalan dengan SR-027 | Ambil respons pesanan pada status "Menunggu pembayaran" dan "Dibatalkan": field WhatsApp tidak dikembalikan oleh server. |
| SR-402-05 | Validasi konfirmasi penyedia pembayaran dan proses pelepasan/pengembalian dana tidak fail-open: bila verifikasi signature/status atau permintaan ke penyedia pembayaran gagal atau error, status pesanan/refund/pelepasan dana tidak berubah menjadi berhasil | US-402, US-403, US-405, US-406 | v5.0.0-16.5.3 | L2 | Ditinjau khusus untuk Epic E4 sesuai catatan deviasi penanganan error (bagian 4) | Simulasikan error verifikasi signature atau kegagalan/timeout penyedia pembayaran saat pelepasan/pengembalian dana: status pesanan tidak berubah ke "Dibayar"/"Selesai"/"Dikembalikan". |

### 7.3 Keputusan proyek (di luar ASVS)

| ID | Requirement | Story | Rujukan | Cara verifikasi |
|---|---|---|---|---|
| SR-402-03 | Status "Dibayar", hasil refund, dan hasil pelepasan dana hanya berubah berdasarkan verifikasi server-to-server atau tanda tangan sah penyedia pembayaran berlisensi, bukan dari parameter redirect browser. Pembayaran terlambat setelah "Dibatalkan" dicatat dan memicu refund tanpa mengaktifkan kembali pesanan | US-402, US-403, US-405 | Tidak ada butir ASVS L1 khusus verifikasi webhook/status gateway (keputusan proyek; bila memakai HMAC/signature, fungsi hash mengikuti v5.0.0-11.4.1 L1) | Ubah parameter URL redirect di browser tanpa verifikasi sah gateway: status tetap "Menunggu pembayaran". Kirim konfirmasi bayar untuk pesanan "Dibatalkan": status tetap "Dibatalkan" dan proses refund tercatat. |
| SR-402-04 | Penanganan callback pembayaran/pembatalan berulang, retry refund/pelepasan dana saat gagal/tertunda, dan pemicu notifikasi perubahan status bersifat idempoten sehingga tidak memulihkan stok ganda, tidak memproses dana ganda, dan tidak membuat notifikasi duplikat | US-402, US-403, US-405, US-406, US-408 | Tidak ada butir ASVS L1 khusus idempotency webhook/notifikasi (keputusan proyek, komplementer dengan v5.0.0-2.3.4 L2) | Kirim payload callback yang sama dua kali, jalankan retry refund/payout dan auto-confirm berulang: stok hanya kembali 1×, dana diproses 1×, notifikasi dibuat 1×. |
| SR-405-02 | Keputusan Admin pada sengketa bersifat satu kali dan final; pada pesanan berakhir "Dikembalikan", stok barang tidak dikembalikan secara otomatis | US-405 | Tidak ada rujukan ASVS (keputusan logika bisnis proyek, komplementer dengan v5.0.0-2.3.1 L1) | Putuskan laporan satu kali lalu kirim keputusan kedua: ditolak. Cek stok barang setelah status "Dikembalikan": stok tidak bertambah. |

### 7.4 Deviasi Sadar (Epic E4)

- **Persetujuan multi-pihak untuk transaksi bernilai tinggi (`v5.0.0-2.3.5`, L3):** Pelepasan atau pengembalian dana sengketa diputus oleh satu Admin tanpa persetujuan dua Admin, konsisten dengan deviasi autentikasi Admin di bagian 4 karena batas waktu MVP.
- **Anti-otomasi khusus pembuatan pesanan (`v5.0.0-2.4.1`, L2):** Pembatasan laju (*rate limiting*) tambahan per menit pada pembuatan pesanan tidak ditambahkan terpisah di E4 karena pembatas penyalahgunaan sudah ditegakkan lewat `SR-043` (batas per barang dan per akun) serta kewajiban profil lengkap Peminta (`SR-401-01`, `SR-034`). Dapat ditinjau ulang di ADR/threat modeling bila diperlukan.

### 7.5 Diserahkan ke ADR (Epic E4)

- Pemilihan penyedia pembayaran berlisensi (sandbox) serta mekanisme penahanan/pelepasan dana (disbursement/payout) dan pengembalian dana (refund).
- Mekanisme verifikasi keaslian callback/webhook penyedia pembayaran (verifikasi HMAC/signature sesuai `v5.0.0-11.4.1` dan/atau verifikasi status ke API penyedia pembayaran).
- Angka final rentang panjang karakter alasan laporan (`US-405`) dan konfirmasi durasi `[7]` hari (`US-406`).
- Mekanisme penguncian atomik stok dan status pesanan (misalnya transaksi basis data dengan *row locking* atau pembaruan bersyarat `stok >= jumlah`) serta penyimpanan *idempotency key* untuk callback, retry payout/refund, dan notifikasi (`SR-401-04`, `SR-402-04`).
- Mekanisme penjadwalan (*scheduler/cron*) konfirmasi otomatis `US-406` dan antrean retry untuk status `FAILED`/`PENDING` pada payout/refund.
- Penambahan kejadian audit khusus E4 (pembayaran masuk, kegagalan verifikasi webhook, sengketa, keputusan Admin, pelepasan/pengembalian dana) ke daftar logging lintas story `SR-018`–`SR-023` (diajukan ke pemilik bagian lintas story).

### 7.6 Catatan Threat Modeling (Epic E4)

- **Kolusi Peminta–Pemasok:** Skenario dua akun bersekongkol untuk mengeksploitasi fitur sengketa atau refund sandbox belum dianalisis menyeluruh.
- **Penyaluran dana gagal berulang:** Dampak bila layanan payout penyedia pembayaran tidak tersedia melewati batas waktu tertentu perlu ditinjau pada tahap threat modeling.
- **Pembatalan berulang pada banyak barang:** Meskipun `SR-043` membatasi maksimal `[3]` pesanan menunggu bayar sekaligus per akun, pola pembatalan manual berulang yang terus mengosongkan stok sementara perlu dievaluasi pada tahap threat modeling.

### 7.7 Catatan Verifikasi Sumber (Epic E4)

- Teks dan level seluruh butir ASVS yang dirujuk di bagian 7 dicek langsung ke berkas resmi `OWASP/ASVS` tag `v5.0.0` (`5.0/en/0x11-V2-Validation-and-Business-Logic.md`, `0x17-V8-Authorization.md`, `0x20-V11-Cryptography.md`, `0x24-V15-Secure-Coding-and-Architecture.md`, dan `0x25-V16-Security-Logging-and-Error-Handling.md`): `2.2.1`, `2.2.2`, `2.3.1`, `2.3.3`, `2.3.4`, `2.3.5`, `2.4.1`, `8.2.1`, `8.2.2`, `8.2.3`, `8.3.1`, `11.4.1`, `15.3.1`, dan `16.5.3`.
- Catatan cakupan `v5.0.0-2.3.1` (L1): teks asli menyebut *"for the same user"*; penerapannya di `SR-402-02` diperluas ke transisi status lintas aktor (Peminta, Admin, dan sistem/callback) sebagai aturan state machine pesanan.
- Aturan lintas story dan pembatas E4 yang dirujuk ulang di AC Epic E4 (`SR-026`, `SR-029`, `SR-034`, `SR-035`, `SR-040`, `SR-043`, `SR-045`) sudah ada dan diverifikasi di bagian 3.1–3.3 dokumen ini.