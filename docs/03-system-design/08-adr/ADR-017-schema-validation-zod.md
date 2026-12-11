# ADR-017: Validasi Skema Menggunakan Zod

- **ID:** `ADR-017`
- **Status:** `Accepted`
- **Konteks:** Aplikasi membutuhkan validasi input saat _runtime_ pada batas-batas sistem (_system boundaries_) seperti Server Actions, Route Handlers/API, dan form di sisi klien agar data yang diproses selalu valid dan selaras dengan tipe TypeScript. Validasi manual atau pengecekan tipe statis saja tidak cukup karena tipe TypeScript terhapus saat _runtime_.
- **Pernyataan Masalah:** Library validasi skema apa yang digunakan untuk menjamin keamanan tipe (_type-safety_) dan validasi _runtime_ secara konsisten tanpa duplikasi definisi tipe?
- **Keputusan:**
  - Menggunakan **Zod** sebagai standar validasi skema _runtime_ dan inferensi tipe TypeScript (`z.infer<typeof schema>`).
  - Menerapkan skema Zod langsung pada _boundary_ yang membutuhkan validasi (seperti input Server Actions, API routes, dan form), sesuai kebutuhan masing-masing fitur tanpa membuat lapisan abstraksi atau helper global di awal sebelum benar-benar diperlukan.
- **Alternatif yang Dipertimbangkan:**
  - _Valibot_: Ukuran _bundle_ lebih kecil karena berbasis _tree-shakeable functions_, namun ekosistem integrasi dan familiaritas tim/AI _coding agent_ dengan Zod jauh lebih matang.
  - _Yup_: Populer dan matang, tetapi dukungan inferensi TypeScript tidak sealami dan seketat Zod.
  - _Validasi manual_: Tidak memerlukan dependensi tambahan, namun rawan tidak sinkron antara logika validasi _runtime_ dan tipe TypeScript serta memakan waktu untuk dirawat.
- **Konsekuensi:**
  - **Positif:** _Single source of truth_ antara validasi _runtime_ dan tipe TypeScript, pesan error validasi terstruktur, serta integrasi yang luas dengan ekosistem React/Next.js.
  - **Negatif & Mitigasi:** Menambah sedikit ukuran _bundle_ di sisi klien jika skema ikut diimpor ke komponen klien. Mitigasinya adalah mengimpor skema di komponen klien hanya jika memang dibutuhkan untuk validasi form, dan tetap menjaga skema tetap ringkas per fitur.
- **Dokumen Terkait:**
  - [ADR-011: Backend Server Actions & API Boundaries](./ADR-011-backend-server-actions-and-api-boundaries.md)
