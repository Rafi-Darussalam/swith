# ADR-016: Linter & Formatter Menggunakan Ultracite + Oxlint

- **Status:** `Proposed`
- **Konteks:** Proyek membutuhkan *linting* dan *formatting* kode JavaScript/TypeScript yang cepat, ketat, *type-safe*, dan konsisten, baik untuk pengembangan manual maupun alur kerja berbantuan AI *coding agent*. Konfigurasi linter tradisional sering kali memakan waktu untuk dirawat dan lambat ketika basis kode membesar.
- **Pernyataan Masalah:** *Toolchain* linter dan formatter apa yang digunakan untuk menjaga kualitas, konsistensi, dan keamanan tipe kode secara otomatis tanpa beban konfigurasi manual yang kompleks?
- **Keputusan:**
  - Menggunakan **Ultracite** sebagai lapisan preset *zero-configuration* yang diinisialisasi dengan *toolchain* **Oxlint** (`npx ultracite init --linter oxlint`).
  - Mengaktifkan **475+ aturan** *linting* ketat (mencakup TypeScript, React, Unicorn, Import, dan Promise) melalui konfigurasi minimal di `oxlint.config.ts`.
  - Memasangkan **Oxlint** dengan **Oxfmt** (`oxfmt.config.ts`) agar aturan *formatting* dan *linting* selaras tanpa konflik.
  - Menggunakan `ultracite check` pada *pipeline* CI/CD untuk validasi tanpa modifikasi berkas, dan `ultracite fix` pada lingkungan lokal (atau integrasi *editor*/*agent*) untuk perbaikan otomatis.
- **Alternatif yang Dipertimbangkan:**
  - *ESLint + Prettier*: Ekosistem sangat matang dan luas, namun performa eksekusinya lebih lambat pada proyek skala menengah-besar serta membutuhkan pemeliharaan banyak plugin dan konfigurasi manual agar tidak saling bertabrakan.
  - *Biome*: Cepat dan terintegrasi dalam satu biner, namun cakupan aturan *linting* dan integrasi alur kerja *agentic* pada Ultracite + Oxlint lebih sesuai dengan kebutuhan proyek saat ini.
- **Konsekuensi:**
  - **Positif:** Kecepatan *linting* dan *formatting* sangat tinggi (berbasis Rust), konfigurasi proyek tetap ringkas (*zero-config*), standar kode ketat sejak awal, dan siap digunakan oleh AI *coding agent*.
  - **Negatif:** Tim bergantung pada ekosistem Oxc (`oxlint`/`oxfmt`) dan preset Ultracite; apabila ada aturan khusus dari plugin ESLint tertentu yang belum tersedia di Oxlint, diperlukan penyesuaian atau pengecualian aturan secara eksplisit.
