# Panduan Pull Request

## 1. Tujuan

Dokumen ini menetapkan standar dan alur kerja pembuatan, pengajuan, peninjauan (*review*), serta penggabungan (*merge*) Pull Request (PR) pada repositori **Swith**.

Pull Request digunakan untuk:

- Mengajukan perubahan ke basis kode.
- Memberikan konteks dan keterlacakan (*traceability*) pekerjaan pengembangan.
- Memfasilitasi *code review* independen.
- Memverifikasi kualitas implementasi sebelum digabung ke branch utama (`master`).
- Mengurangi regresi dan perubahan yang tidak disengaja.

## 2. Prinsip Umum

Setiap Pull Request **HARUS** memenuhi prinsip berikut:

- **Perubahan Terfokus:** Satu PR **SEBAIKNYA** menyelesaikan satu unit pekerjaan yang koheren.
- **Keterlacakan:** Perubahan **SEBAIKNYA** merujuk pada *issue*, kebutuhan (`US-*` / `SR-*`), atau ADR terkait.
- **Mudah Di-review:** Perubahan **HARUS** jelas, terstruktur, dan masuk akal untuk ditinjau.
- **Terverifikasi:** Perubahan yang relevan **HARUS** disertai bukti pengujian atau verifikasi (`pnpm check`, `pnpm typecheck`, Vitest, atau Playwright).
- **Transparan:** Keterbatasan, risiko, atau bagian yang belum selesai **HARUS** dijelaskan secara terbuka.
- **Dapat Dipelihara:** Kode **HARUS** mengikuti standar di `01-coding-standards/`.

## 3. Ruang Lingkup & Ukuran PR

- Hindari menggabungkan perubahan yang tidak berkaitan dalam satu PR.
- Pisahkan fitur baru, perbaikan bug, dan *refactoring* yang tidak terkait ke PR terpisah.
- Pecah PR berukuran besar jika pemecahan tersebut membuat proses *review* lebih cepat dan aman.

## 4. Penamaan Branch & Judul PR

- Gunakan nama branch yang deskriptif, misalnya:
  - `feat/<topik-singkat>`
  - `fix/<topik-singkat>`
  - `docs/<topik-singkat>`
  - `chore/<topik-singkat>`
- Gunakan format *Conventional Commits* pada judul PR (mis. `feat(orders): add escrow confirmation`, `fix(auth): handle expired session`).

## 5. Daftar Periksa Sebelum Mengajukan PR

1. Seluruh perubahan sesuai cakupan yang disepakati.
2. `pnpm check` (`eslint` + `prettier --check`) lolos tanpa error/warning.
3. `pnpm typecheck` (`tsc --noEmit`) lolos tanpa error.
4. Unit/integration test (`pnpm exec vitest run`) lolos.
5. Jika menyentuh alur UI/end-to-end kritis, E2E test (`pnpm exec playwright test`) lolos.
6. Perubahan skema database (`prisma/schema.prisma`) disertai migrasi yang valid.
7. Deskripsi PR diisi menggunakan [002-pull-request-template.md](./002-pull-request-template.md).

## 6. Proses Review & Merge

- Jangan *merge* PR sendiri jika masih ada komentar *blocking* yang belum diselesaikan.
- Pastikan seluruh *check* CI (`.github/workflows/ci.yml` dan `.github/workflows/playwright.yml`) berstatus hijau sebelum *merge* ke `master`.
