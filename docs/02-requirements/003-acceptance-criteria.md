# Acceptance Criteria

**Nama project:** Swith  
**Status:** Draft  
**Dokumen terkait:** `001-product-backlog.md`, `002-user-story.md`, `004-security-requirements.md`

Setiap bagian di bawah berisi acceptance criteria untuk satu user story, diurutkan per epic.

---

## Epic E1: Akun & Verifikasi

### US-101: Registrasi
- Pendaftaran memakai email dan kata sandi.
- Email dibandingkan tanpa membedakan huruf besar atau kecil, dan spasi di awal dan akhir diabaikan. Format email yang tidak valid ditolak. Email harus unik (SR-017).
- Pengguna memilih satu peran: hanya Pemasok atau Peminta yang bisa dipilih. Permintaan pendaftaran yang menyertakan peran lain (misalnya Admin) ditolak (SR-015).
- Status awal ditentukan oleh server. Akun Pemasok dimulai dengan status "menunggu verifikasi". Akun Peminta tidak memiliki status verifikasi. Permintaan pendaftaran yang menyertakan status apa pun ditolak atau diabaikan (SR-015).
- Kata sandi minimal 8 karakter. Kata sandi yang lebih pendek ditolak dengan pesan yang jelas.
- Kata sandi tidak dibatasi aturan komposisi (tidak wajib huruf besar, angka, atau simbol). Semua karakter, termasuk unicode dan spasi, boleh dipakai.
- Kata sandi sepanjang 64 sampai 128 karakter diterima. Kata sandi lebih dari 128 karakter ditolak dengan pesan yang jelas.
- Kata sandi tidak dipotong atau diubah (misalnya huruf besar/kecil) saat registrasi maupun login. Kata sandi yang sama persis dengan yang didaftarkan selalu berhasil login, termasuk yang 64 sampai 128 karakter dengan unicode dan spasi (SR-011).
- Kata sandi tidak pernah disimpan dalam bentuk aslinya, hanya sebagai hash (SR-012).
- Kolom kata sandi menyembunyikan karakter, mengizinkan paste, dan kompatibel dengan pengelola kata sandi (SR-013).
- Pendaftaran berulang dalam waktu singkat dari klien yang sama ditolak sementara. Angka batas ditentukan di ADR (SR-016).
- Tidak ada akun Admin dengan kredensial bawaan. Akun Admin pertama dibuat lewat proses terkontrol, bukan pendaftaran publik (SR-014).

### US-102: Login dan logout
- Login dengan kredensial valid mengembalikan pengguna ke halaman yang tadi dia akses, selama halaman itu boleh diakses oleh perannya (SR-009).
- Jika halaman tadi tidak boleh diakses oleh perannya, atau tidak ada halaman sebelumnya, pengguna diarahkan ke halaman default sesuai perannya:
  - Pemasok ke daftar postingan saya.
  - Peminta ke daftar barang publik.
  - Admin ke antrean verifikasi.
- Halaman tujuan hanya berupa halaman di dalam aplikasi. Alamat eksternal diabaikan (SR-009).
- Akun Pemasok berstatus menunggu atau ditolak tetap bisa login, tetapi hanya boleh mengakses halaman status verifikasi dan halaman profil usaha (US-103). Akses ke halaman lain dialihkan ke halaman status.
- Akun Peminta dapat login dan menjelajah daftar barang. Bila profil belum lengkap, aksi memesan dan meminta barang diarahkan ke halaman "lengkapi profil" (US-103).
- Login yang gagal menampilkan pesan yang sama, apa pun penyebabnya (email tidak terdaftar atau kata sandi salah). Pesan tidak menyebut mana yang salah (SR-005).
- Kata sandi yang sama persis dengan yang didaftarkan selalu berhasil login, tanpa pemotongan atau perubahan huruf (SR-011).
- Lebih dari [5] login gagal dalam [15] menit dari klien yang sama ditolak sementara. Pesan penolakan tidak bergantung pada apakah email terdaftar. Login valid bisa dilakukan lagi setelah jendela waktu berlalu, dan akun tidak terkunci permanen (SR-001).
- Setelah logout, sesi lama tidak bisa dipakai lagi, dan tombol back tidak memungkinkan aksi terautentikasi (SR-002).
- Sesi berakhir setelah [7] hari tanpa aktivitas, lalu pengguna diarahkan ke login (SR-006).
- Aplikasi hanya dapat diakses lewat HTTPS (SR-010).
- Sesi pengguna tidak dapat dibaca oleh skrip di halaman (SR-007).

### US-103: Profil usaha
Profil memiliki dua jalur menurut peran. Pemasok melalui verifikasi Admin. Peminta menyimpan profil langsung tanpa verifikasi.

**Berlaku untuk keduanya**
- Nama berupa teks sepanjang 2 sampai 100 karakter (nama usaha bagi Pemasok, nama usaha atau nama pengrajin bagi Peminta).
- Kota/kabupaten dan kecamatan dipilih dari daftar wilayah cakupan (Bandung dan sekitarnya). Pilihan kecamatan mengikuti kota/kabupaten yang dipilih. Daftar wilayah yang sama dipakai di US-201 dan filter US-304.
- Kontak berupa nomor WhatsApp Indonesia yang diawali 08, +62, atau 62. Spasi dan tanda hubung diabaikan, dan nomor disimpan dalam satu format seragam. Panjang nomor 10 sampai 14 digit, tidak termasuk spasi dan tanda hubung.
- Semua kolom divalidasi di server. Kolom kosong, nilai di luar daftar, dan format yang tidak valid ditolak dengan pesan yang jelas (SR-028).
- Isi profil yang berisi tag HTML atau skrip ditampilkan apa adanya sebagai teks dan tidak dijalankan, di semua tempat profil tampil, termasuk daftar pesanan dan permintaan milik Pemasok (SR-029).
- Profil dan berkas hanya dapat dibuka oleh pemiliknya dan Admin. Pengguna lain, walaupun sudah login dan mengetahui alamatnya, ditolak. Pengecualian: Pemasok melihat data Peminta sesuai aturan di US-404 dan US-502 (SR-026).
- Hanya Pemasok dan Peminta yang dapat mengirim profil. Admin tidak memiliki profil. Pengiriman profil tidak mengubah status verifikasi, yang ditentukan oleh server (SR-030).
- Permintaan yang mengubah data (misalnya kirim profil dan unggah berkas) hanya diterima dari aplikasi ini sendiri, bukan dari situs lain (SR-035).

**Pemasok**
- Semua field wajib: nama usaha, jenis usaha, kota/kabupaten dan kecamatan, kontak (WhatsApp), dan berkas pendukung identitas usaha.
- Jenis usaha dipilih dari daftar, tidak diketik bebas: Pabrik, Toko, Bengkel, Lainnya.
- Berkas pendukung berjumlah 1 sampai 3 per profil, berupa foto tempat usaha atau dokumen usaha (misalnya NIB). Jenis berkas yang diterima hanya JPG, PNG, atau PDF, dengan ukuran maksimal [5 MB] per berkas. Formulir menjelaskan jenis berkas yang diterima dan bahwa KTP pribadi tidak diminta (SR-025).
- Ekstensi berkas harus sesuai dengan isinya. Berkas yang tidak lolos ditolak dengan pesan yang jelas. Nama berkas di server dibuat oleh sistem, berkas tidak pernah dijalankan, dan berkas disajikan sebagai unduhan, bukan ditampilkan sebagai halaman (SR-025).
- Unggahan berulang dari klien yang sama dalam waktu singkat ditolak sementara. Angka batas [10] unggahan dalam [10] menit ditentukan di ADR (SR-031).
- Di halaman publik hanya nama usaha, jenis usaha, kota/kecamatan, dan lencana terverifikasi yang dapat tampil. WhatsApp dan berkas tidak pernah tampil di sana (SR-027).
- Profil hanya dapat dikirim jika belum pernah dikirim atau setelah ditolak. Pemasok yang sudah terverifikasi mengubah profil lewat revisi (US-105) (SR-030).
- Setelah dikirim, profil masuk ke antrean verifikasi Admin. Akun yang belum mengirim profil tidak muncul di antrean, dan halaman status verifikasinya menampilkan "lengkapi profil".
- Selama status "menunggu verifikasi" setelah profil dikirim, profil tidak dapat diubah.
- Pemasok yang ditolak dapat memperbaiki profil dan mengirim ulang. Profil masuk antrean lagi, dan alasan penolakan sebelumnya tetap terlihat.

**Peminta**
- Semua field wajib: nama, jenis, kota/kabupaten dan kecamatan, dan kontak (WhatsApp). Jenis dipilih dari daftar, tidak diketik bebas: UMKM, Pengrajin, Pengepul, Lainnya. Tidak ada berkas dan tidak ada review Admin.
- Profil tersimpan langsung. Profil dianggap lengkap bila semua field wajib terisi dan valid. Kelengkapan dihitung server, bukan dikirim klien.
- Hanya Peminta dengan profil lengkap yang dapat memesan (US-401) dan meminta barang gratis (US-501). Peminta tanpa profil lengkap diarahkan ke halaman "lengkapi profil".
- Profil Peminta tidak tampil di halaman publik (SR-027).
- Permintaan Peminta yang menyertakan berkas atau status verifikasi ditolak atau diabaikan (SR-030).

### US-104: Verifikasi oleh Admin
- Antrean verifikasi dan aksi setuju atau tolak hanya dapat diakses Admin. Pemasok, Peminta, dan pengunjung yang membuka antrean atau mengirim keputusan ditolak (SR-032).
- Antrean hanya berisi Pemasok. Admin melihat daftar pengiriman profil Pemasok (pengajuan pertama atau revisi dari US-105) yang berstatus "menunggu verifikasi", diurutkan dari yang paling lama dikirim. Setiap baris menampilkan nama usaha, jenis usaha, kota/kabupaten, tanggal kirim, dan penanda "pengajuan pertama" atau "revisi". Bila tidak ada, tampil pesan "Tidak ada pengguna yang menunggu verifikasi".
- Admin dapat membuka profil lengkap beserta berkasnya (berkas dibuka sebagai unduhan, SR-025) dan riwayat keputusan sebelumnya pada profil itu. Untuk revisi, Admin juga melihat perbandingan nilai lama dan baru sebagai teks (SR-029).
- Admin dapat menyetujui, atau menolak. Penolakan wajib disertai alasan sepanjang 10 sampai 500 karakter. Alasan ditampilkan kepada Pemasok sebagai teks, bukan dijalankan sebagai HTML atau skrip (SR-028, SR-029).
- Keputusan hanya dapat diberikan pada pengiriman yang berstatus "menunggu verifikasi" dan terikat ke ID pengiriman yang dibuka Admin. Keputusan kedua pada pengiriman yang sama (oleh Admin lain atau karena tombol diklik dua kali) ditolak dengan pesan "sudah diputuskan", dan hasil pertama tidak berubah (SR-033, SR-039).
- Setiap keputusan tercatat beserta Admin, waktu, hasil, dan alasannya. Riwayat dapat dilihat Admin dan tidak dapat diubah atau dihapus lewat aplikasi. Pemilik profil hanya melihat hasil dan alasan (SR-036).
- Pemasok dapat melihat status verifikasinya (menunggu, terverifikasi, ditolak) dan status revisinya bila ada. Bila ditolak, alasannya tampil.
- Persetujuan dan penolakan, baik pengajuan pertama maupun revisi (US-105), berlaku pada permintaan berikutnya tanpa perlu login ulang (SR-034).
- Permintaan yang mengubah data hanya diterima dari aplikasi ini sendiri, bukan dari situs lain (SR-035).

### US-105: Edit profil

**Pemasok**
- Edit profil hanya tersedia bagi Pemasok yang sudah terverifikasi (punya profil aktif). Pemasok berstatus lain mengikuti US-103: belum kirim mengisi profil pertama, menunggu terkunci, ditolak mengirim ulang pengajuan pertama.
- Edit tidak mengubah profil aktif. Edit membuat revisi berstatus "menunggu verifikasi". Selama revisi menunggu, lencana, halaman publik, postingan, dan pesanan tetap memakai profil aktif, dan status akun tetap "terverifikasi" (SR-040).
- Semua field profil Pemasok (nama usaha, jenis usaha, kota/kabupaten dan kecamatan, WhatsApp, berkas pendukung) dapat direvisi. Perubahan pada field mana pun membutuhkan persetujuan Admin. Revisi yang isinya sama persis dengan profil aktif ditolak dengan pesan "tidak ada perubahan".
- Hanya satu revisi menunggu per profil. Selama revisi menunggu, revisi tidak dapat diubah dan revisi kedua ditolak. Dua revisi yang dikirim bersamaan (misalnya dari dua tab): satu berhasil, satu ditolak (SR-039).
- Berkas pada revisi harus milik pemilik profil, berjumlah 1 sampai 3. Berkas pada profil aktif tidak dihapus atau diganti sampai revisi disetujui (SR-025, SR-037).
- Formulir menjelaskan sebelum pengiriman bahwa perubahan menunggu persetujuan Admin dan profil lama tetap berlaku sampai saat itu.
- Admin melihat revisi di antrean dengan penanda "revisi" dan perbandingan nilai lama dan baru per field, ditampilkan sebagai teks (SR-029). Keputusan Admin terikat ke revisi yang dia buka. Bila revisi itu sudah diputuskan atau diganti, keputusan ditolak (SR-033, SR-039).
- Revisi yang disetujui menggantikan profil aktif pada permintaan berikutnya, tanpa login ulang. Revisi yang ditolak membuat profil aktif tetap berlaku, dan alasan penolakan tampil kepada pemilik. Pemilik dapat memperbaiki lalu mengirim revisi baru (SR-034).
- Pemilik melihat status revisinya (menunggu, disetujui, ditolak) terpisah dari status akunnya.

**Peminta**
- Peminta mengubah profilnya langsung. Perubahan tersimpan tanpa review Admin.
- Profil harus tetap lengkap dan valid setelah perubahan. Mengosongkan field wajib ditolak.
- Perubahan tidak memengaruhi pesanan atau permintaan yang sudah berjalan, karena nama dan WhatsApp Peminta pada pesanan atau permintaan itu disalin saat dibuat (SR-045).

**Berlaku untuk keduanya**
- Perubahan memakai aturan isian dan validasi yang sama dengan US-103 (SR-028, SR-029).
- Hanya pemilik profil yang dapat mengubahnya. Identitas pemilik ditentukan dari sesi, bukan dari data yang dikirim klien. Pengguna lain, walaupun sudah login dan mengetahui alamat atau ID-nya, ditolak (SR-037).
- Permintaan edit hanya menerima field profil yang diizinkan. Peran, status, ID pengguna, ID profil, ID revisi, dan tanggal yang dikirim klien ditolak atau diabaikan (SR-038).
- Sebelum menyimpan perubahan pada profil yang sudah ada, pengguna memasukkan ulang kata sandinya. Kata sandi yang salah membuat perubahan ditolak. Pengisian profil pertama tidak memerlukan ini (SR-042).
- Lebih dari [3] perubahan (revisi atau simpan profil) dalam [24] jam dari akun yang sama ditolak sementara dengan pesan yang jelas. Setelah jendela waktu berlalu, perubahan dapat dikirim lagi. Angka ditentukan di ADR (SR-041).
- Permintaan yang mengubah data hanya diterima dari aplikasi ini sendiri, bukan dari situs lain (SR-035).

---

## Epic E2: Pengelolaan Barang

### US-201: Posting barang
- Data barang: jenis (bahan sisa produksi, barang berlebih, atau barang bekas layak pakai), pilihan jual atau gratis, nama, deskripsi, foto (minimal satu), jumlah dan satuan, harga per satuan (jika dijual), dan lokasi (kota/kecamatan).
- Hanya Pemasok terverifikasi yang dapat memposting.
- Barang yang diposting muncul di daftar barang publik.

### US-202: Daftar postingan saya
- Daftar menampilkan setiap postingan beserta statusnya (aktif, ditutup, habis) dan sisa stok.
- Untuk postingan gratis, daftar juga menampilkan jumlah permintaan berstatus "Menunggu". Jumlah ini hanya dapat dilihat Pemasok pemilik dan tidak pernah muncul di halaman publik (SR-052).

### US-203: Edit postingan
- Pemasok dapat mengubah data barang pada postingannya sendiri, kecuali pilihan jual atau gratis dan satuan selama ada permintaan "Menunggu" atau "Disetujui" pada barang itu. Perubahan tersebut ditolak dengan pesan yang jelas (SR-057).
- Perubahan tidak memengaruhi pesanan atau permintaan yang sudah berjalan. Nama barang dan satuan pada permintaan disalin saat permintaan dibuat (SR-045).
- Jumlah pada postingan adalah stok tersisa. Mengubah stok memakai nilai yang terlihat saat formulir dibuka. Bila stok sudah berubah sejak itu (misalnya karena persetujuan permintaan), perubahan ditolak dan formulir dimuat ulang dengan stok terbaru (SR-047).

### US-204: Tutup postingan
- Postingan yang ditutup tidak tampil di daftar publik.
- Postingan yang stoknya habis otomatis berstatus "habis" dan tidak dapat dipesan atau diminta. Bila stok kembali (misalnya persetujuan permintaan dibatalkan), status kembali "aktif" selama postingan tidak ditutup. Postingan yang ditutup tidak berubah oleh pengembalian stok.
- Saat postingan gratis ditutup, semua permintaan "Menunggu" pada postingan itu otomatis menjadi "Ditolak" dengan alasan sistem, dalam satu operasi dengan penutupan. Permintaan "Disetujui" tetap berlaku (SR-046).
- Permintaan "Menunggu" pada postingan yang berstatus "habis" tetap "Menunggu" sampai kedaluwarsa atau dibatalkan. Pemasok tidak dapat menyetujui permintaan yang jumlahnya melebihi stok tersisa (US-502).

---

## Epic E3: Pencarian & Penemuan

### US-301: Daftar barang publik
- Daftar menampilkan foto, nama, kategori, jual/gratis, harga, dan lokasi.
- Hanya postingan aktif yang tampil.
- Tampilan responsif di layar ponsel dan desktop.

### US-302: Detail barang
- Halaman memuat semua data barang dan informasi pemasok.
- Informasi pemasok hanya memuat nama usaha, jenis usaha, kota/kecamatan, dan lencana terverifikasi. WhatsApp dan berkas profil tidak tampil (SR-027).
- Tombol aksi menyesuaikan jenis barang ("Pesan" untuk berbayar, "Minta barang" untuk gratis).
- Pengunjung yang belum login diarahkan ke login saat menekan tombol aksi, lalu kembali ke halaman barang tanpa aksi yang berjalan otomatis (SR-009).
- Untuk barang gratis: Peminta berprofil belum lengkap diarahkan ke "lengkapi profil". Peminta yang sudah memiliki permintaan "Menunggu" pada barang itu melihat status permintaannya sebagai pengganti tombol. Pemasok dan Admin tidak melihat tombol, dan server menolak permintaan yang dikirim langsung (SR-049).
- Halaman detail barang tidak memuat data per pengguna. Status permintaan Peminta dimuat terpisah setelah login (SR-054).

### US-303: Lencana terverifikasi
- Lencana "terverifikasi" tampil pada pemasok di detail barang dan, jika memungkinkan, di daftar barang.
- Lencana hanya tampil untuk pemasok yang sudah diverifikasi Admin.

### US-304: Pencarian dan filter
- Pencarian kata kunci pada nama dan deskripsi barang.
- Filter: kategori (3 jenis), jual/gratis, dan kota/kecamatan. Semua filter dapat dikombinasikan.
- Jika tidak ada hasil, tampil pesan "tidak ada barang yang sesuai".

---

## Epic E4: Transaksi Berbayar (Escrow)

### US-401: Membuat pesanan
- Jumlah pesanan tidak boleh melebihi stok tersisa.
- Total harga dihitung otomatis (harga per satuan × jumlah).
- Pesanan dibuat dengan status "Menunggu pembayaran" dan stok berkurang.
- Hanya Peminta dengan profil lengkap (US-103) yang dapat memesan. Peminta dengan profil belum lengkap diarahkan ke "lengkapi profil". Pengecekan dilakukan di server.
- Satu Peminta hanya dapat memiliki satu pesanan "Menunggu pembayaran" per barang, dan paling banyak [3] pesanan "Menunggu pembayaran" sekaligus. Melebihi batas ditolak dengan pesan yang jelas (SR-043).
- Nama dan WhatsApp Peminta disalin ke pesanan saat dibuat (SR-045).

### US-402: Pembayaran escrow (sandbox)
- Peminta diarahkan ke pembayaran lewat penyedia pembayaran berlisensi (sandbox).
- Pembayaran berhasil mengubah status menjadi "Dibayar" dan dana tertahan.
- Pembayaran gagal atau kedaluwarsa mengubah status menjadi "Dibatalkan" dan stok dikembalikan.
- Pesanan "Menunggu pembayaran" yang tidak dibayar dalam [60] menit otomatis menjadi "Dibatalkan" dan stok dikembalikan (SR-043).

### US-403: Konfirmasi barang diterima
- Tombol konfirmasi hanya tersedia untuk pesanan berstatus "Dibayar".
- Setelah konfirmasi, status menjadi "Selesai" dan dana dilepas ke Pemasok.

### US-404: Pesanan masuk (Pemasok)
- Pemasok melihat daftar pesanan beserta detail, jumlah, dan statusnya.
- Setelah status "Dibayar", kontak Peminta (dari salinan pada pesanan, SR-045) terlihat oleh Pemasok, dan kontak Pemasok terlihat oleh Peminta, agar pengambilan barang dapat diatur. Sebelum "Dibayar", Pemasok hanya melihat nama dan jenis Peminta, tanpa WhatsApp (SR-026).

### US-405: Laporkan masalah
- Laporan dapat dibuat pada pesanan berstatus "Dibayar", dengan alasan tertulis.
- Status menjadi "Dilaporkan", dana tetap tertahan, dan konfirmasi otomatis berhenti.
- Admin melihat laporan dan memutuskan: dana dilepas ke Pemasok atau dikembalikan ke Peminta.
- Kedua pihak dapat melihat hasil keputusan.

### US-406: Konfirmasi otomatis
- Jika pesanan berstatus "Dibayar" selama 7 hari tanpa konfirmasi atau laporan, status menjadi "Selesai" dan dana dilepas ke Pemasok.

### US-407: Riwayat pesanan
- Daftar pesanan Peminta menampilkan barang, jumlah, total, dan status.

### US-408: Notifikasi status pesanan
- Pemasok mendapat notifikasi saat ada pesanan masuk dan saat pesanan dibayar.
- Peminta mendapat notifikasi saat status pesanannya berubah.
- Notifikasi tampil sebagai daftar di dalam aplikasi.

---

## Epic E5: Barang Gratis

### US-501: Ajukan permintaan barang gratis
- Peminta mengisi jumlah yang dibutuhkan dan catatan singkat (opsional). Satuan barang ditampilkan di samping isian jumlah. Formulir menyatakan bahwa Pemasok berhak menyetujui atau menolak permintaan. Tidak ada verifikasi penggunaan barang.
- Jumlah berupa bilangan bulat positif dan tidak boleh melebihi stok tersisa saat pengajuan. Nol, negatif, desimal, notasi lain (misalnya `1e3`), dan nilai bukan angka ditolak dengan pesan yang jelas (SR-049).
- Catatan boleh dikosongkan. Bila diisi, panjangnya 2 sampai 300 karakter dan berupa teks biasa. Catatan tampil apa adanya sebagai teks, tanpa tautan aktif, dan tidak dijalankan (SR-029).
- Permintaan dibuat dengan status "Menunggu" dan stok tidak berkurang. Total jumlah permintaan "Menunggu" pada satu barang boleh melebihi stok tersisa, karena stok dicek ulang saat persetujuan.
- Hanya Peminta dengan profil lengkap (US-103) yang dapat meminta. Pemasok, Admin, dan pengunjung ditolak. Barang harus berjenis gratis, berstatus aktif, dan milik Pemasok terverifikasi. Semua pengecekan dilakukan di server (SR-049).
- Pembatas: satu permintaan "Menunggu" per barang untuk satu Peminta, paling banyak [5] permintaan "Menunggu" sekaligus untuk satu Peminta, dan paling banyak [20] permintaan "Menunggu" pada satu barang dari semua Peminta. Pengajuan lebih dari [10] kali dalam [10] menit dari akun yang sama ditolak sementara. Melebihi batas ditolak dengan pesan yang jelas (SR-044).
- Setelah Peminta membatalkan permintaan, pengajuan ulang pada barang yang sama ditolak sementara selama [10] menit (SR-044).
- Permintaan "Menunggu" yang tidak diputuskan dalam [14] hari menjadi "Kedaluwarsa". Permintaan kedaluwarsa tidak dihitung pada pembatas dan tidak dapat disetujui. Pengecekan usia dilakukan server dan tidak bergantung pada tugas terjadwal (SR-053).
- Setelah permintaan berstatus "Ditolak", "Kedaluwarsa", atau "Dibatalkan Pemasok", Peminta boleh mengajukan lagi pada barang yang sama tanpa jeda. Setelah "Disetujui", Peminta boleh mengajukan lagi selama tidak ada permintaan "Menunggu" lain pada barang itu.
- Nama dan WhatsApp Peminta serta nama barang dan satuan disalin ke permintaan saat dibuat (SR-045).
- Nilai dari klien selain barang, jumlah, dan catatan (misalnya status atau ID Peminta) ditolak atau diabaikan (SR-049).
- Setiap perubahan status permintaan tercatat sebagai riwayat (SR-056).
- Permintaan yang mengubah data hanya diterima dari aplikasi ini sendiri, bukan dari situs lain (SR-035).

### US-502: Setujui atau tolak permintaan
- Pemasok melihat daftar permintaan pada setiap barang gratis miliknya, diurutkan dari yang paling lama. Setiap permintaan menampilkan nama, jenis, dan wilayah Peminta (dari salinan, SR-045), label "Peminta belum diverifikasi", jumlah beserta satuan, catatan, tanggal kirim, dan status. WhatsApp Peminta tidak tampil sebelum permintaan disetujui (SR-026, SR-051). Hanya Pemasok pemilik barang yang dapat melihat daftar ini (SR-048).
- Admin dan pengguna lain tidak memiliki akses ke permintaan barang gratis (SR-048).
- Pemasok dapat menyetujui atau menolak permintaan "Menunggu", satu per satu. Persetujuan hanya untuk jumlah penuh yang diminta. Keputusan pada satu permintaan tidak membatalkan permintaan lain.
- Tombol "Setujui" tidak aktif bila jumlah permintaan melebihi stok tersisa. Server mengecek ulang stok saat persetujuan dan menolak bila stok tidak mencukupi (SR-047).
- Persetujuan mengurangi stok sebesar jumlah permintaan dalam satu operasi dengan perubahan status. Stok tidak pernah negatif. Dua persetujuan yang dikirim bersamaan dan melebihi stok: yang melebihi ditolak (SR-046, SR-047). Bila stok menjadi nol, postingan berstatus "habis" (US-204).
- Permintaan yang sudah melewati batas waktu tidak dapat disetujui dan berstatus "Kedaluwarsa" (SR-053).
- Penolakan boleh disertai alasan (opsional, 2 sampai 300 karakter, teks biasa). Alasan tampil kepada Peminta sebagai teks, bukan dijalankan sebagai HTML atau skrip (SR-029). Tidak ada catatan pengambilan pada persetujuan. Pengambilan dibahas lewat kontak (US-503).
- Pemasok dapat membatalkan persetujuan. Status menjadi "Dibatalkan Pemasok", stok dikembalikan sebesar jumlah permintaan (hanya sekali), dan kontak tidak tampil lagi (SR-046, SR-047, SR-051). Bila postingan sebelumnya "habis" dan tidak ditutup, status kembali "aktif".
- Keputusan kedua pada permintaan yang sama (klik dua kali, atau bersamaan dengan pembatalan oleh Peminta atau kedaluwarsa) ditolak dengan pesan "sudah diputuskan", dan hasil pertama tidak berubah (SR-046).
- Peminta dapat melihat status permintaannya (US-505).
- Peminta di semua wilayah cakupan boleh meminta. Wilayah Peminta ditampilkan jelas kepada Pemasok.
- Setiap perubahan status tercatat sebagai riwayat (SR-056).
- Permintaan yang mengubah data hanya diterima dari aplikasi ini sendiri, bukan dari situs lain (SR-035).

### US-503: Kontak terbuka setelah disetujui
- Pada permintaan "Disetujui", Peminta melihat kontak Pemasok (tautan WhatsApp) dan Pemasok melihat kontak Peminta. Kontak hanya tampil selama status "Disetujui". Setelah persetujuan dibatalkan, kontak tidak tampil lagi (SR-051).
- Kontak Pemasok dibaca dari profil aktif (SR-040). Kontak Peminta dibaca dari salinan pada permintaan (SR-045).
- Kontak tidak pernah tampil bagi Peminta atau Pemasok lain, dan tidak ikut dikirim pada daftar permintaan sebelum disetujui (SR-051).
- Tautan WhatsApp dibangun hanya dari nomor yang tersimpan, dengan teks bawaan yang di-encode, dan dibuka dengan atribut keamanan untuk tautan eksternal (SR-050).
- Pengambilan barang diatur sendiri di luar platform. Tidak ada status "Selesai" di dalam aplikasi.

### US-504: Notifikasi permintaan
- Pemasok mendapat notifikasi saat ada permintaan masuk. Permintaan baru pada barang yang sama digabung menjadi satu notifikasi beserta jumlah permintaan barunya, supaya Pemasok tidak dibanjiri.
- Peminta mendapat notifikasi saat permintaannya disetujui, ditolak (termasuk penolakan otomatis karena postingan ditutup), kedaluwarsa, atau persetujuannya dibatalkan.
- Notifikasi tampil di dalam aplikasi sebagai teks dan tidak memuat WhatsApp (SR-029, SR-051).

### US-505: Permintaan saya
- Peminta melihat daftar permintaannya: barang, jumlah beserta satuan, status, tanggal kirim, dan alasan penolakan bila ada. Daftar diurutkan dari yang terbaru dan hanya memuat permintaan miliknya (SR-048, SR-052). Daftar tidak disimpan bersama pengguna lain (SR-054).
- Permintaan "Disetujui" menampilkan kontak Pemasok (US-503).
- Peminta dapat membatalkan permintaan "Menunggu". Status menjadi "Dibatalkan", jatah permintaan kembali, dan pengajuan ulang pada barang yang sama ditolak sementara sesuai US-501 (SR-044).
- Permintaan tidak dapat diubah. Peminta membatalkannya lalu mengajukan ulang. Permintaan yang sudah diputuskan tidak dapat dibatalkan Peminta, dan upayanya ditolak dengan pesan "sudah diputuskan" (SR-046).
- Permintaan yang sudah melewati batas waktu tampil "Kedaluwarsa" walaupun tugas terjadwal belum berjalan (SR-053).
- Bila belum ada permintaan, tampil pesan "Anda belum mengajukan permintaan".
- Permintaan yang mengubah data hanya diterima dari aplikasi ini sendiri, bukan dari situs lain (SR-035).