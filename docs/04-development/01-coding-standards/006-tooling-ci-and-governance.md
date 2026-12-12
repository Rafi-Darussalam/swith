# Tooling, CI, Batas Keamanan, dan Tata Kelola

## 15. Linting dan Formatting

- Proyek menggunakan **Ultracite** (`oxlint` + `oxfmt`) dengan konfigurasi di `oxlint.config.mts` dan `oxfmt.config.mts`.
- Jalankan `pnpm check` untuk memeriksa format & lint, dan `pnpm fix` untuk perbaikan otomatis.
- Git hook `pre-commit` melalui **Lefthook** (`lefthook.yml`) otomatis menjalankan `ultracite check` dan `tsc --noEmit` sebelum commit.

### 15.1 Pemeriksaan Tipe (*Type Checking*)

- Jalankan `pnpm typecheck` (`tsc --noEmit`) untuk memastikan tidak ada error tipe di seluruh proyek.

### 15.2 Pengecualian Linter

- `src/components/ui/**` dikecualikan dari `oxlint` karena berisi kode *copy-and-own* dari `shadcn/ui`.
- `docs/**`, `.github/**`, dan `*.config.*` dikecualikan agar tidak mengganggu penulisan dokumentasi dan konfigurasi.

## 16. Continuous Integration (CI)

- `.github/workflows/ci.yml`: Menjalankan `pnpm check`, `pnpm typecheck`, dan `pnpm exec vitest run` pada setiap `push` dan `pull_request` ke `main` / `master`.
- `.github/workflows/playwright.yml`: Menjalankan pengujian E2E Playwright.

## 17. Batas Keamanan (*Security Boundary*)

- Jangan pernah menyimpan rahasia (`.env`, API key, secret) ke dalam repositori Git.
- Seluruh kontrol keamanan mengacu pada `docs/03-system-design/05-security/`.

## 18. Dokumentasi dan Manajemen Perubahan

- Perubahan arsitektur yang signifikan **HARUS** dicatat melalui ADR baru di `docs/03-system-design/08-adr/`.
- Perbarui dokumen terkait di `docs/04-development/` jika ada perubahan konvensi pengembangan.

## 19. Referensi

- `docs/03-system-design/08-adr/ADR-014-unit-testing-vitest.md`
- `docs/03-system-design/08-adr/ADR-015-e2e-testing-playwright.md`
- `docs/03-system-design/08-adr/ADR-016-linter-ultracite-oxlint.md`
