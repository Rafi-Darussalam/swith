# Acceptance Criteria

**Nama project:** Swith  
**Status:** Draft  
**Dokumen terkait:** `001-product-backlog.md`, `002-user-story.md`

Setiap bagian di bawah berisi acceptance criteria untuk satu user story, diurutkan per epic.

---

## Epic E1: Akun & Verifikasi

### US-101: Registrasi
- Pendaftaran memakai email dan kata sandi. Email harus unik.
- Pengguna memilih satu peran: Pemasok atau Peminta.
- Setelah mendaftar, status akun adalah "menunggu verifikasi".
- Kata sandi minimal 8 karakter. Kata sandi yang lebih pendek ditolak dengan pesan yang jelas.
- Kata sandi tidak dibatasi aturan komposisi (tidak wajib huruf besar, angka, atau simbol). Semua karakter, termasuk unicode dan spasi, boleh dipakai.
- Kata sandi sepanjang 64 sampai 128 karakter diterima dan disimpan utuh (tidak dipotong). Kata sandi lebih dari 128 karakter ditolak dengan pesan yang jelas.

### US-102: Login dan logout
- Login dengan kredensial valid mengembalikan pengguna ke halaman yang tadi dia akses, selama halaman itu boleh diakses oleh perannya (SR-009).
- Jika halaman tadi tidak boleh diakses oleh perannya, atau tidak ada halaman sebelumnya, pengguna diarahkan ke halaman default sesuai perannya:
  - Pemasok ke daftar postingan saya.
  - Peminta ke daftar barang publik.
  - Admin ke antrean verifikasi.
- Halaman tujuan hanya berupa halaman di dalam aplikasi. Alamat eksternal diabaikan (SR-009).
- Akun berstatus menunggu atau ditolak tetap bisa login, tetapi hanya boleh mengakses halaman status verifikasi. Akses ke halaman lain dialihkan ke halaman itu.
- Login yang gagal menampilkan pesan yang sama, apa pun penyebabnya (email tidak terdaftar atau kata sandi salah). Pesan tidak menyebut mana yang salah (SR-005).
- Lebih dari [5] login gagal dalam [15] menit dari klien yang sama ditolak sementara. Pesan penolakan tidak bergantung pada apakah email terdaftar. Login valid bisa dilakukan lagi setelah jendela waktu berlalu, dan akun tidak terkunci permanen (SR-001).
- Setelah logout, sesi lama tidak bisa dipakai lagi, dan tombol back tidak memungkinkan aksi terautentikasi (SR-002).
- Sesi berakhir setelah [7] hari tanpa aktivitas, lalu pengguna diarahkan ke login (SR-006).
- Aplikasi hanya dapat diakses lewat HTTPS (SR-010).
- Sesi pengguna tidak dapat dibaca oleh skrip di halaman (SR-007).

### US-103: Profil usaha
- Profil memuat nama usaha, jenis usaha, kota/kecamatan, kontak (WhatsApp), dan berkas/foto pendukung identitas usaha.
- Setelah dikirim, profil masuk ke antrean verifikasi Admin.

### US-104: Verifikasi oleh Admin
- Admin melihat daftar pengguna yang menunggu verifikasi beserta profilnya.
- Admin dapat menyetujui, atau menolak dengan alasan.
- Pengguna dapat melihat status verifikasinya (menunggu, terverifikasi, ditolak).

### US-105: Edit profil
- Pengguna dapat mengubah data profil dan perubahan tersimpan.
- Perubahan pada data identitas usaha mengembalikan status menjadi "menunggu verifikasi".

---

## Epic E2: Pengelolaan Barang

### US-201: Posting barang
- Data barang: jenis (bahan sisa produksi, barang berlebih, atau barang bekas layak pakai), pilihan jual atau gratis, nama, deskripsi, foto (minimal satu), jumlah dan satuan, harga per satuan (jika dijual), dan lokasi (kota/kecamatan).
- Hanya Pemasok terverifikasi yang dapat memposting.
- Barang yang diposting muncul di daftar barang publik.

### US-202: Daftar postingan saya
- Daftar menampilkan setiap postingan beserta statusnya (aktif, ditutup, habis) dan sisa stok.

### US-203: Edit postingan
- Pemasok dapat mengubah semua data barang pada postingannya sendiri.
- Perubahan tidak memengaruhi pesanan atau permintaan yang sudah berjalan.

### US-204: Tutup postingan
- Postingan yang ditutup tidak tampil di daftar publik.
- Postingan yang stoknya habis otomatis berstatus "habis" dan tidak dapat dipesan.

---

## Epic E3: Pencarian & Penemuan

### US-301: Daftar barang publik
- Daftar menampilkan foto, nama, kategori, jual/gratis, harga, dan lokasi.
- Hanya postingan aktif yang tampil.
- Tampilan responsif di layar ponsel dan desktop.

### US-302: Detail barang
- Halaman memuat semua data barang dan informasi pemasok.
- Tombol aksi menyesuaikan jenis barang ("Pesan" untuk berbayar, "Minta barang" untuk gratis).
- Pengunjung yang belum login diarahkan ke login saat menekan tombol aksi.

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
- Hanya pengguna dengan peran Peminta yang berstatus "terverifikasi" yang dapat membuat pesanan. Pengguna belum login, belum terverifikasi atau ditolak, maupun berperan Pemasok ditolak.
- Pesanan hanya dapat dibuat untuk barang berbayar yang berstatus "aktif" (bukan barang gratis, "ditutup", atau "habis").
- Jumlah pesanan harus berupa bilangan bulat minimal 1 dan tidak melebihi stok tersisa. Permintaan dengan jumlah kurang dari 1, bukan bilangan bulat, atau melebihi stok tersisa ditolak dengan keterangan penyebabnya tanpa membuat pesanan.
- Satu Peminta hanya dapat memiliki maksimal 1 pesanan berstatus "Menunggu pembayaran" untuk barang yang sama pada satu waktu; upaya membuat pesanan baru untuk barang tersebut saat pesanan sebelumnya masih "Menunggu pembayaran" ditolak.
- Total harga dihitung oleh sistem berdasarkan harga per satuan barang saat pesanan dibuat × jumlah pesanan; nilai harga atau total yang dikirim dari halaman pengguna diabaikan.
- Ketika dua Peminta memesan stok terakhir pada saat bersamaan, hanya pesanan yang stoknya mencukupi yang berhasil dibuat dan pesanan lainnya ditolak karena stok tidak mencukupi; stok tersisa tidak pernah menjadi negatif.
- Pesanan yang berhasil dibuat berstatus "Menunggu pembayaran", stok barang langsung berkurang sejumlah pesanan, dan jika stok tersisa menjadi 0, status barang otomatis berubah menjadi "habis".

### US-402: Pembayaran escrow (sandbox)
- Hanya Peminta pemilik pesanan yang dapat memulai pembayaran atau membatalkan pesanan, dan hanya ketika pesanan berstatus "Menunggu pembayaran". Permintaan dari pengguna lain atau pada status selain "Menunggu pembayaran" ditolak tanpa mengubah status pesanan.
- Saat memulai pembayaran, Peminta diarahkan ke halaman pembayaran penyedia pembayaran berlisensi (sandbox) dengan nominal sesuai total pesanan.
- Status pesanan hanya berubah menjadi "Dibayar" (dengan dana tertahan) setelah konfirmasi keberhasilan diterima secara sah dari penyedia pembayaran, bukan dari perubahan alamat atau parameter di browser pengguna.
- Peminta dapat membatalkan pesanan secara manual selama status masih "Menunggu pembayaran".
- Pembatalan manual oleh Peminta, pembayaran gagal, atau pembayaran yang melewati batas waktu kedaluwarsa (`[X]` menit/jam) mengubah status pesanan menjadi "Dibatalkan", mengembalikan stok sejumlah pesanan, dan mengembalikan status barang dari "habis" menjadi "aktif" kecuali barang tersebut sudah ditutup oleh Pemasok.
- Pemberitahuan pembayaran atau pembatalan yang diterima lebih dari sekali untuk pesanan yang sama hanya diproses satu kali (tidak mengubah status ulang dan tidak mengembalikan stok lebih dari satu kali).
- Jika konfirmasi pembayaran berhasil diterima setelah pesanan berstatus "Dibatalkan", status pesanan tetap "Dibatalkan" (tidak diaktifkan kembali), pembayaran tersebut dicatat sebagai pembayaran terlambat, dan proses pengembalian dana dibuat.
- Proses pengembalian dana memiliki status pelacakan terpisah (Menunggu, Diproses, Gagal, Berhasil) sesuai kondisi aktual di penyedia pembayaran; status pengembalian dana hanya menjadi "Berhasil" setelah dikonfirmasi penyedia pembayaran, dan percobaan ulang saat gagal atau tertunda tidak menyebabkan pengembalian dana lebih dari satu kali.

### US-403: Konfirmasi barang diterima
- Hanya Peminta pemilik pesanan yang dapat mengonfirmasi penerimaan barang, dan hanya ketika pesanan berstatus "Dibayar". Permintaan dari pihak lain (termasuk Pemasok atau Peminta lain) maupun pada status selain "Dibayar" ditolak tanpa mengubah status pesanan atau melepas dana.
- Setelah dikonfirmasi, sistem memproses pelepasan dana ke Pemasok melalui penyedia pembayaran; status pelepasan dana dilacak terpisah sesuai kondisi aktual (Menunggu, Diproses, Gagal, Berhasil).
- Status pesanan berubah menjadi "Selesai" hanya setelah pelepasan dana terkonfirmasi berhasil oleh penyedia pembayaran; apabila proses pelepasan dana gagal atau tertunda, status pesanan tetap "Dibayar" agar dapat dicoba ulang secara aman.
- Pengiriman konfirmasi yang berulang atau bersamaan untuk pesanan yang sama tidak pernah menyebabkan pelepasan dana lebih dari satu kali.

### US-404: Pesanan masuk (Pemasok)
- Pemasok hanya dapat melihat daftar dan detail pesanan untuk barang miliknya sendiri; akses terhadap pesanan milik Pemasok lain ditolak.
- Pesanan tampil di daftar pesanan masuk Pemasok sejak berstatus "Menunggu pembayaran" dengan informasi barang, jumlah, total harga, status pesanan, dan nama usaha Peminta.
- Kontak (WhatsApp) Peminta dan Pemasok disembunyikan selama pesanan berstatus "Menunggu pembayaran" dan tetap tersembunyi jika pesanan menjadi "Dibatalkan".
- Kontak kedua pihak hanya ditampilkan setelah status pesanan mencapai "Dibayar" dan tetap terlihat hingga transaksi berakhir ("Selesai" atau "Dikembalikan"), agar pengambilan barang dapat dikoordinasikan.

### US-405: Laporkan masalah
- Hanya Peminta pemilik pesanan yang dapat mengirim laporan, dan hanya pada pesanan berstatus "Dibayar". Pengajuan dari pihak lain, pada status selain "Dibayar", atau laporan ganda untuk pesanan yang sama ditolak.
- Alasan tertulis wajib diisi (tidak kosong atau hanya berisi spasi) dengan batas panjang sesuai ketentuan (`[N]`–`[M]` karakter); tanpa kewajiban melampirkan foto.
- Setelah laporan dikirim, status pesanan menjadi "Dilaporkan", dana tetap tertahan, dan penghitungan konfirmasi otomatis berhenti.
- Hanya Admin yang dapat melihat daftar seluruh laporan dan menetapkan keputusan: melepas dana ke Pemasok atau mengembalikan dana ke Peminta, dengan catatan keputusan bersifat opsional. Permintaan keputusan dari non-Admin ditolak.
- Keputusan Admin bersifat satu kali dan final; pengajuan keputusan ulang pada laporan yang sudah diputus ditolak sehingga dana tidak dapat dilepas sekaligus dikembalikan atau diproses ganda.
- Status pesanan berubah menjadi "Selesai" setelah pelepasan dana ke Pemasok terkonfirmasi berhasil, atau menjadi "Dikembalikan" setelah pengembalian dana ke Peminta terkonfirmasi berhasil; apabila proses di penyedia pembayaran gagal atau tertunda, status pesanan dan pelacakan pelepasan/pengembalian dana mengikuti kondisi aktual agar dapat dicoba ulang tanpa proses ganda.
- Pada pesanan yang berakhir "Dikembalikan", stok barang tidak dikembalikan secara otomatis.
- Hasil keputusan Admin (dan catatan jika diisi) hanya dapat dilihat oleh Peminta dan Pemasok yang terlibat pada pesanan tersebut serta Admin.

### US-406: Konfirmasi otomatis
- Pesanan yang tetap berstatus "Dibayar" selama `[7]` hari sejak waktu pembayaran berhasil dikonfirmasi, tanpa konfirmasi penerimaan maupun laporan masalah, otomatis memproses pelepasan dana ke Pemasok dan mengubah status pesanan menjadi "Selesai" setelah pelepasan dana berhasil dikonfirmasi.
- Konfirmasi otomatis tidak berjalan apabila pesanan sudah berstatus "Dilaporkan", "Selesai", atau "Dikembalikan", termasuk apabila konfirmasi manual atau laporan masalah masuk sebelum proses otomatis selesai.
- Pengulangan proses konfirmasi otomatis pada pesanan yang sama tidak menyebabkan pelepasan dana lebih dari satu kali.

### US-407: Riwayat pesanan
- Peminta hanya dapat melihat daftar dan detail riwayat pesanan miliknya sendiri; akses terhadap detail pesanan milik Peminta lain ditolak.
- Setiap entri menampilkan nama barang, jumlah, total harga, status pesanan, serta status pelepasan atau pengembalian dana jika ada.
- Jika Peminta belum memiliki pesanan, ditampilkan keterangan bahwa belum ada riwayat pesanan.

### US-408: Notifikasi status pesanan
- Pemasok menerima notifikasi di dalam aplikasi saat ada pesanan masuk ("Menunggu pembayaran") dan saat status pesanan berubah menjadi "Dibayar", "Dibatalkan", "Dilaporkan", "Selesai", atau "Dikembalikan".
- Peminta menerima notifikasi di dalam aplikasi setiap kali status pesanannya berubah (termasuk "Dibayar", "Dibatalkan", "Dilaporkan", "Selesai", dan "Dikembalikan") serta saat proses pengembalian dana berhasil.
- Pengulangan pemicu perubahan status yang sama tidak menghasilkan notifikasi duplikat.
- Setiap notifikasi memiliki status baca (belum dibaca / sudah dibaca); daftar notifikasi dan perubahan status baca hanya dapat diakses oleh pengguna pemilik notifikasi tersebut, dan akses milik pengguna lain ditolak.
- Isi notifikasi tidak menampilkan informasi sensitif pembayaran (seperti token transaksi atau detail instrumen bayar).

---

## Epic E5: Barang Gratis

### US-501: Ajukan permintaan barang gratis
- Peminta mengisi jumlah yang dibutuhkan dan catatan singkat.
- Jumlah tidak boleh melebihi stok tersisa.
- Permintaan dibuat dengan status "Menunggu".

### US-502: Setujui atau tolak permintaan
- Pemasok melihat daftar permintaan pada setiap barang gratis.
- Pemasok dapat menyetujui (satu atau lebih, sesuai stok) atau menolak.
- Persetujuan mengurangi stok.
- Peminta dapat melihat status permintaannya (menunggu, disetujui, ditolak).

### US-503: Kontak terbuka setelah disetujui
- Kontak Pemasok (misalnya tautan WhatsApp) hanya tampil bagi Peminta yang permintaannya disetujui.
- Pengambilan barang diatur sendiri di luar platform.

### US-504: Notifikasi permintaan
- Pemasok mendapat notifikasi saat ada permintaan masuk.
- Peminta mendapat notifikasi saat permintaannya disetujui atau ditolak.
- Notifikasi tampil di dalam aplikasi.