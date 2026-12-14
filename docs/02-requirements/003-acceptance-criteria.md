# Acceptance Criteria

**Nama project:** Swith  
**Status:** Dikonfirmasi  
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
- Lebih dari 5 login gagal dalam 15 menit dari klien yang sama ditolak sementara. Pesan penolakan tidak bergantung pada apakah email terdaftar. Login valid bisa dilakukan lagi setelah jendela waktu berlalu, dan akun tidak terkunci permanen (SR-001).
- Setelah logout, sesi lama tidak bisa dipakai lagi, dan tombol back tidak memungkinkan aksi terautentikasi (SR-002).
- Sesi berakhir setelah 7 hari tanpa aktivitas, lalu pengguna diarahkan ke login (SR-006).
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
- Berkas pendukung berjumlah 1 sampai 3 per profil, berupa foto tempat usaha atau dokumen usaha (misalnya NIB). Jenis berkas yang diterima hanya JPG, PNG, atau PDF, dengan ukuran maksimal 4 MB per berkas. Formulir menjelaskan jenis berkas yang diterima dan bahwa KTP pribadi tidak diminta (SR-025).
- Ekstensi berkas harus sesuai dengan isinya. Berkas yang tidak lolos ditolak dengan pesan yang jelas. Nama berkas di server dibuat oleh sistem, berkas tidak pernah dijalankan, dan berkas disajikan sebagai unduhan, bukan ditampilkan sebagai halaman (SR-025).
- Unggahan berulang dari klien yang sama dalam waktu singkat ditolak sementara. Angka batas 10 unggahan dalam 10 menit ditentukan di ADR (SR-031).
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
- Lebih dari 3 perubahan (revisi atau simpan profil) dalam 24 jam dari akun yang sama ditolak sementara dengan pesan yang jelas. Setelah jendela waktu berlalu, perubahan dapat dikirim lagi. Angka ditentukan di ADR (SR-041).
- Permintaan yang mengubah data hanya diterima dari aplikasi ini sendiri, bukan dari situs lain (SR-035).

---

# Epic E2: Pengelolaan Barang

### US-201: Posting barang

- Data barang: jenis (bahan sisa produksi, barang berlebih, atau barang bekas layak pakai), pilihan jual atau gratis, nama, deskripsi, foto (minimal satu, maksimal 5), jumlah dan satuan, harga per satuan (jika dijual), dan lokasi (kota/kecamatan).
- Validasi seluruh data barang dilakukan di server, termasuk nilai pilihan, format, dan kolom wajib (SR-058).
- Foto barang hanya berupa JPG atau PNG, maksimal 4 MB per foto. Jenis dan isi berkas serta ukuran divalidasi; nama dan lokasi penyimpanan dibuat oleh sistem (SR-059).
- Hanya Pemasok terverifikasi yang dapat memposting. Pemeriksaan status verifikasi dilakukan di server, bukan hanya dengan menyembunyikan tombol posting (SR-060).
- Permintaan yang mengubah data hanya diterima dari aplikasi ini sendiri, bukan dari situs lain (SR-035).
- Barang yang diposting muncul di daftar barang publik.

### US-202: Daftar postingan saya

- Daftar menampilkan setiap postingan beserta statusnya (aktif, ditutup, habis) dan sisa stok.
- Pemasok hanya dapat melihat data postingan miliknya sendiri. Akses terhadap postingan milik Pemasok lain ditolak meskipun pengguna mengetahui alamat atau ID postingan (SR-060).

### US-203: Edit postingan

- Pemasok dapat mengubah data barang pada postingannya sendiri. Pemeriksaan kepemilikan dilakukan di server; postingan milik Pemasok lain tidak dapat diubah (SR-060).
- Pilihan jual atau gratis dan satuan tidak dapat diubah selama ada permintaan "Menunggu" atau "Disetujui" pada barang itu. Setelah semua permintaan berakhir, perubahan dapat dilakukan (SR-057).
- Data barang yang diubah tetap melewati validasi server (SR-058). Unggahan foto baru atau penggantian foto mengikuti kontrol keamanan unggahan foto barang (SR-059). Setelah perubahan, jumlah foto tetap 1 sampai 5 per postingan.
- Perubahan stok ditolak bila stok sudah berubah sejak formulir dimuat; formulir menampilkan stok terbaru (SR-047).
- Perubahan barang tidak mengubah salinan barang pada permintaan yang sudah dibuat atau harga pesanan yang sudah berjalan (SR-045, SR-401-02).
- Permintaan yang mengubah data hanya diterima dari aplikasi ini sendiri, bukan dari situs lain (SR-035).

### US-204: Tutup postingan

- Pemasok hanya dapat menutup postingan miliknya sendiri. Permintaan untuk menutup postingan milik Pemasok lain ditolak oleh server (SR-060).
- Postingan yang ditutup tidak tampil di daftar publik dan tidak menerima pesanan atau permintaan baru (SR-061, SR-062).
- Postingan yang stoknya habis otomatis berstatus "habis" dan tidak dapat dipesan atau diminta. Jika stok kembali, status menjadi "aktif" kecuali postingan sudah ditutup; perubahan stok dan status dijaga konsisten (SR-061).
- Saat postingan gratis ditutup, semua permintaan "Menunggu" otomatis menjadi "Ditolak" dengan alasan sistem dalam satu operasi dengan penutupan. Permintaan "Disetujui" tetap berlaku (SR-046).
- Permintaan yang mengubah data hanya diterima dari aplikasi ini sendiri, bukan dari situs lain (SR-035).

---

# Epic E3: Pencarian & Penemuan

### US-301: Daftar barang publik

- Daftar menampilkan foto, nama, kategori, jual/gratis, harga, dan lokasi.
- Hanya postingan aktif yang tampil; postingan berstatus ditutup atau habis tidak disertakan. Data respons publik hanya memuat informasi barang yang boleh ditampilkan (SR-062).
- Tampilan responsif di layar ponsel dan desktop.

### US-302: Detail barang

- Halaman memuat foto, nama, jenis, kategori, pilihan jual/gratis, deskripsi, jumlah beserta satuan, harga per satuan bila dijual, dan lokasi; respons hanya mengirim field tersebut serta informasi Pemasok yang boleh ditampilkan (SR-062).
- Informasi pemasok hanya memuat nama usaha, jenis usaha, kota/kecamatan, dan lencana terverifikasi. WhatsApp dan berkas profil tidak tampil (SR-027).
- Tombol aksi menyesuaikan jenis barang ("Pesan" untuk berbayar, "Minta barang" untuk gratis). Pengunjung yang belum login diarahkan ke login saat menekan tombol aksi (SR-009).
- Revisi profil Pemasok yang masih menunggu verifikasi tidak mengubah informasi pemasok maupun lencana yang tampil pada halaman detail barang. Informasi mengikuti profil aktif yang telah disetujui Admin (SR-040).

### US-303: Lencana terverifikasi

- Lencana "terverifikasi" tampil pada pemasok di detail barang dan, jika memungkinkan, di daftar barang.
- Lencana hanya tampil untuk Pemasok yang status verifikasinya ditentukan server dan sudah disetujui Admin (SR-027, SR-030).
- Status lencana mengikuti profil aktif. Revisi yang masih menunggu verifikasi tidak mengubah lencana yang sedang tampil (SR-040).

### US-304: Pencarian dan filter

- Pencarian kata kunci pada nama dan deskripsi barang. Filter kategori (3 jenis), jual/gratis, dan kota/kecamatan dari daftar wilayah yang sama dengan US-103 dan US-201 dapat dikombinasikan. Parameter pencarian dan filter divalidasi di server dan hanya memakai field filter yang diizinkan (SR-028, SR-063).
- Hasil pencarian hanya memuat postingan aktif (SR-063).
- Jika tidak ada hasil, tampil pesan "tidak ada barang yang sesuai".

---

## Epic E4: Transaksi Berbayar (Escrow)

### US-401: Membuat pesanan

- Hanya pengguna dengan peran Peminta yang memiliki profil lengkap (US-103) yang dapat membuat pesanan. Peminta dengan profil belum lengkap diarahkan ke halaman "lengkapi profil". Kelengkapan profil dihitung di server dan perubahan profil berlaku pada permintaan berikutnya tanpa perlu login ulang. Pengguna belum login, Pemasok, dan Admin ditolak (SR-401-01, SR-034).
- Pesanan hanya dapat dibuat untuk barang berbayar yang berstatus "aktif" (bukan barang gratis, "ditutup", atau "habis") (SR-401-01, SR-401-02).
- Jumlah pesanan harus berupa bilangan bulat minimal 1 dan tidak melebihi stok tersisa. Permintaan dengan jumlah kurang dari 1, bukan bilangan bulat, atau melebihi stok tersisa ditolak dengan keterangan penyebabnya tanpa membuat pesanan (SR-401-02).
- Satu Peminta hanya dapat memiliki maksimal 1 pesanan berstatus "Menunggu pembayaran" untuk barang yang sama, dan paling banyak `[3]` pesanan "Menunggu pembayaran" sekaligus; permintaan yang melebihi batas ditolak dengan keterangan batas pesanan terlampaui (SR-043).
- Total harga dihitung oleh sistem berdasarkan harga per satuan barang di server saat pesanan dibuat × jumlah pesanan; nilai harga atau total yang dikirim dari halaman pengguna tidak digunakan untuk menentukan total (SR-401-02).
- Jika harga barang di server berubah saat Peminta masih berada di halaman pemesanan sebelum pesanan dibuat, permintaan pembuatan pesanan ditolak dengan pemberitahuan dan menampilkan harga terbaru agar Peminta mengonfirmasi ulang (SR-401-02).
- Harga per satuan dan total harga disalin dan dikunci pada pesanan saat pesanan dibuat ("Menunggu pembayaran"), sehingga perubahan harga barang oleh Pemasok setelahnya (US-203) tidak mengubah harga pesanan yang sudah dibuat dan hanya berlaku untuk pesanan baru berikutnya (SR-401-02).
- Nama, jenis, wilayah, dan WhatsApp Peminta disalin ke pesanan saat pesanan dibuat sehingga perubahan profil Peminta sesudahnya tidak mengubah salinan tersebut (SR-045).
- Ketika dua Peminta memesan stok terakhir pada saat bersamaan, hanya pesanan yang stoknya mencukupi yang berhasil dibuat dan pesanan lainnya ditolak karena stok tidak mencukupi; stok tersisa tidak pernah menjadi negatif (SR-401-04).
- Pesanan yang berhasil dibuat berstatus "Menunggu pembayaran", stok barang langsung berkurang sejumlah pesanan dalam satu operasi utuh, dan jika stok tersisa menjadi 0, status barang otomatis berubah menjadi "habis" (SR-401-04).
- Permintaan yang mengubah data hanya diterima dari aplikasi ini sendiri, bukan dari situs lain (SR-035).

### US-402: Pembayaran escrow (sandbox)

- Hanya Peminta pemilik pesanan yang dapat memulai pembayaran atau membatalkan pesanan, dan hanya ketika pesanan berstatus "Menunggu pembayaran". Permintaan dari pengguna lain atau pada status selain "Menunggu pembayaran" ditolak tanpa mengubah status pesanan (SR-402-01, SR-402-02).
- Saat memulai pembayaran, Peminta diarahkan ke halaman pembayaran penyedia pembayaran berlisensi (sandbox) dengan nominal sesuai total harga yang terkunci saat pesanan dibuat; perubahan harga barang setelah pesanan dibuat tidak mengubah nominal pembayaran tersebut (SR-401-02).
- Status pesanan hanya berubah menjadi "Dibayar" (dengan dana tertahan) setelah konfirmasi keberhasilan diterima secara sah dari penyedia pembayaran, bukan dari perubahan alamat atau parameter di browser pengguna; bila verifikasi konfirmasi gagal atau error, status tidak berubah (SR-402-03, SR-402-05).
- Peminta dapat membatalkan pesanan secara manual selama status masih "Menunggu pembayaran".
- Pembatalan manual oleh Peminta, pembayaran gagal, atau pesanan "Menunggu pembayaran" yang tidak dibayar dalam `[60]` menit otomatis mengubah status pesanan menjadi "Dibatalkan", mengembalikan stok sejumlah pesanan dalam satu operasi utuh, dan mengembalikan status barang dari "habis" menjadi "aktif" kecuali barang tersebut sudah ditutup oleh Pemasok (SR-043, SR-402-02, SR-401-04).
- Pemberitahuan pembayaran atau pembatalan yang diterima lebih dari sekali untuk pesanan yang sama hanya diproses satu kali (tidak mengubah status ulang dan tidak mengembalikan stok lebih dari satu kali) (SR-402-04).
- Jika konfirmasi pembayaran berhasil diterima setelah pesanan berstatus "Dibatalkan", status pesanan tetap "Dibatalkan" (tidak diaktifkan kembali), pembayaran tersebut dicatat sebagai pembayaran terlambat, dan proses pengembalian dana dibuat (SR-402-02, SR-402-03).
- Proses pengembalian dana memiliki status pelacakan terpisah (Menunggu, Diproses, Gagal, Berhasil) sesuai kondisi aktual di penyedia pembayaran; status pengembalian dana hanya menjadi "Berhasil" setelah dikonfirmasi penyedia pembayaran, dan percobaan ulang saat gagal atau tertunda tidak menyebabkan pengembalian dana lebih dari satu kali (SR-402-03, SR-402-04, SR-402-05, SR-401-04).
- Permintaan pengguna yang mengubah data (memulai pembayaran dan membatalkan pesanan) hanya diterima dari aplikasi ini sendiri, bukan dari situs lain (SR-035).

### US-403: Konfirmasi barang diterima

- Hanya Peminta pemilik pesanan yang dapat mengonfirmasi penerimaan barang, dan hanya ketika pesanan berstatus "Dibayar". Permintaan dari pihak lain (termasuk Pemasok atau Peminta lain) maupun pada status selain "Dibayar" ditolak tanpa mengubah status pesanan atau melepas dana (SR-402-01, SR-402-02).
- Setelah dikonfirmasi, sistem memproses pelepasan dana ke Pemasok melalui penyedia pembayaran; status pelepasan dana dilacak terpisah sesuai kondisi aktual (Menunggu, Diproses, Gagal, Berhasil).
- Status pesanan berubah menjadi "Selesai" hanya setelah pelepasan dana terkonfirmasi berhasil oleh penyedia pembayaran; apabila proses pelepasan dana gagal atau tertunda, status pesanan tetap "Dibayar" agar dapat dicoba ulang secara aman (SR-402-02, SR-402-03, SR-402-05).
- Pengiriman konfirmasi manual yang berulang, bersamaan, atau setelah proses pelepasan dana dimulai oleh konfirmasi otomatis tidak menyebabkan pelepasan dana lebih dari satu kali; pelepasan dana yang tertunda atau gagal hanya diselesaikan melalui percobaan ulang idempoten dari proses yang sudah dimulai (SR-401-04, SR-402-04).
- Permintaan yang mengubah data hanya diterima dari aplikasi ini sendiri, bukan dari situs lain (SR-035).

### US-404: Pesanan masuk (Pemasok)

- Pemasok hanya dapat melihat daftar dan detail pesanan untuk barang miliknya sendiri; akses terhadap pesanan milik Pemasok lain ditolak (SR-402-01, SR-026).
- Pesanan tampil di daftar pesanan masuk Pemasok sejak berstatus "Menunggu pembayaran" dengan informasi barang, jumlah, total harga, status pesanan, serta nama, jenis, dan wilayah Peminta dari salinan pada pesanan (ditampilkan sebagai teks, bukan HTML atau skrip), tanpa informasi sensitif pembayaran (SR-045, SR-026, SR-029, SR-404-01).
- Kontak (WhatsApp) Peminta dan Pemasok disembunyikan (tidak dikirimkan ke halaman pengguna) selama pesanan berstatus "Menunggu pembayaran" dan tetap tersembunyi jika pesanan menjadi "Dibatalkan" (SR-026, SR-404-01, SR-404-02).
- Setelah status "Dibayar" hingga transaksi berakhir ("Selesai" atau "Dikembalikan"), kontak WhatsApp Peminta (dari salinan pada pesanan) terlihat oleh Pemasok dan kontak WhatsApp Pemasok (dari profil aktif Pemasok) terlihat oleh Peminta, agar pengambilan barang dapat dikoordinasikan (SR-045, SR-040, SR-026, SR-404-02).

### US-405: Laporkan masalah

- Hanya Peminta pemilik pesanan yang dapat mengirim laporan, dan hanya pada pesanan berstatus "Dibayar" yang belum memulai proses pelepasan dana. Pengajuan dari pihak lain, pada status selain "Dibayar", saat pelepasan dana sudah dimulai (status pelepasan dana Menunggu, Diproses, Gagal, atau Berhasil), atau laporan ganda untuk pesanan yang sama ditolak (SR-402-01, SR-402-02, SR-401-04).
- Alasan tertulis wajib diisi (tidak kosong atau hanya berisi spasi) dengan batas panjang sesuai ketentuan (`[N]`–`[M]` karakter), tanpa kewajiban melampirkan foto, dan ditampilkan sebagai teks bukan HTML atau skrip (SR-405-01, SR-029).
- Setelah laporan dikirim, status pesanan menjadi "Dilaporkan", dana tetap tertahan, dan penghitungan konfirmasi otomatis berhenti (SR-402-02).
- Hanya Admin yang dapat melihat daftar seluruh laporan dan menetapkan keputusan: melepas dana ke Pemasok atau mengembalikan dana ke Peminta, dengan catatan keputusan bersifat opsional (bila diisi ditampilkan sebagai teks, bukan HTML atau skrip). Permintaan daftar laporan maupun keputusan dari non-Admin ditolak (SR-405-01, SR-029).
- Keputusan Admin bersifat satu kali dan final; pengajuan keputusan ulang pada laporan yang sudah diputus ditolak sehingga dana tidak dapat dilepas sekaligus dikembalikan atau diproses ganda (SR-402-02, SR-405-02, SR-401-04).
- Status pesanan berubah menjadi "Selesai" setelah pelepasan dana ke Pemasok terkonfirmasi berhasil, atau menjadi "Dikembalikan" setelah pengembalian dana ke Peminta terkonfirmasi berhasil; apabila proses di penyedia pembayaran gagal atau tertunda, status pesanan dan pelacakan pelepasan/pengembalian dana mengikuti kondisi aktual agar dapat dicoba ulang tanpa proses ganda (SR-402-02, SR-402-03, SR-402-04, SR-402-05, SR-401-04).
- Pada pesanan yang berakhir "Dikembalikan", stok barang tidak dikembalikan secara otomatis (SR-405-02).
- Hasil keputusan Admin (dan catatan jika diisi) hanya dapat dilihat oleh Peminta dan Pemasok yang terlibat pada pesanan tersebut serta Admin (SR-402-01).
- Permintaan yang mengubah data (kirim laporan dan penetapan keputusan Admin) hanya diterima dari aplikasi ini sendiri, bukan dari situs lain (SR-035).

### US-406: Konfirmasi otomatis

- Pesanan yang tetap berstatus "Dibayar" selama `[7]` hari sejak waktu pembayaran berhasil dikonfirmasi, tanpa konfirmasi penerimaan, laporan masalah, maupun proses pelepasan dana yang sudah berjalan, otomatis memproses pelepasan dana ke Pemasok dan mengubah status pesanan menjadi "Selesai" setelah pelepasan dana berhasil dikonfirmasi (SR-402-02, SR-402-03, SR-402-05).
- Konfirmasi otomatis tidak berjalan apabila pesanan sudah berstatus "Dilaporkan", "Selesai", atau "Dikembalikan", maupun apabila konfirmasi manual (termasuk saat pelepasan dana masih berstatus Menunggu, Diproses, atau Gagal) atau laporan masalah sudah masuk dan mengunci pesanan lebih dulu (SR-402-02, SR-401-04).
- Begitu proses pelepasan dana dari konfirmasi otomatis dimulai (status pelepasan dana Menunggu, Diproses, atau Gagal), pengajuan laporan masalah maupun pemicu pelepasan dana baru ditolak meskipun status pesanan masih "Dibayar"; pelepasan dana yang tertunda atau gagal hanya diselesaikan melalui percobaan ulang idempoten dan tidak pernah melepas dana lebih dari satu kali (SR-401-04, SR-402-02, SR-402-04).

### US-407: Riwayat pesanan

- Peminta hanya dapat melihat daftar dan detail riwayat pesanan miliknya sendiri; akses terhadap detail pesanan milik Peminta lain ditolak (SR-402-01).
- Daftar riwayat pesanan diurutkan dari pesanan terbaru dan menampilkan maksimal `[30]` data per halaman; jika jumlah riwayat melebihi `[30]` data, sisa riwayat tersedia pada halaman berikutnya melalui navigasi halaman (_pagination_) (SR-407-01).
- Batas maksimal `[30]` data per halaman dan parameter halaman divalidasi di server: permintaan ukuran halaman melebihi `[30]` atau nomor halaman kurang dari 1 (atau bukan bilangan bulat) ditolak atau dibatasi ke maksimal `[30]` di server, sedangkan permintaan halaman yang melebihi total halaman menampilkan daftar kosong atau halaman terakhir tanpa error (SR-407-01).
- Setiap entri menampilkan nama barang, jumlah, total harga, status pesanan, serta status pelepasan atau pengembalian dana jika ada, tanpa informasi sensitif pembayaran dan hanya menampilkan kontak Pemasok sesuai aturan status pada US-404 (SR-404-01, SR-404-02).
- Jika Peminta belum memiliki pesanan, ditampilkan keterangan bahwa belum ada riwayat pesanan.

### US-408: Notifikasi status pesanan

- Pemasok menerima notifikasi di dalam aplikasi saat ada pesanan masuk ("Menunggu pembayaran") dan saat status pesanan berubah menjadi "Dibayar", "Dibatalkan", "Dilaporkan", "Selesai", atau "Dikembalikan".
- Peminta menerima notifikasi di dalam aplikasi setiap kali status pesanannya berubah (termasuk "Dibayar", "Dibatalkan", "Dilaporkan", "Selesai", dan "Dikembalikan") serta saat proses pengembalian dana berhasil.
- Pengulangan pemicu perubahan status yang sama tidak menghasilkan notifikasi duplikat (SR-402-04).
- Setiap notifikasi memiliki status baca (belum dibaca / sudah dibaca); daftar notifikasi dan perubahan status baca hanya dapat diakses oleh pengguna pemilik notifikasi tersebut, dan akses milik pengguna lain ditolak (SR-402-01).
- Isi notifikasi tidak menampilkan informasi sensitif pembayaran (seperti token transaksi atau detail instrumen bayar) (SR-404-01).
- Permintaan yang mengubah data (menandai status baca notifikasi) hanya diterima dari aplikasi ini sendiri, bukan dari situs lain (SR-035).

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
