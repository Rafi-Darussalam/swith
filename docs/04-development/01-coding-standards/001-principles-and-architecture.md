# Prinsip Umum & Keselarasan Arsitektur

## 1. Prinsip

Standar berikut berlaku untuk seluruh kode pada repositori **Swith**:

- **Kejelasan:** Kode harus mudah dibaca dan dipahami tanpa konteks tersembunyi.
- **Kesederhanaan:** Pilih solusi paling sederhana yang memenuhi kebutuhan secara benar.
- **Konsistensi:** Ikuti pola arsitektur dan konvensi proyek yang sudah ditetapkan.
- **Keamanan Tipe (*Type Safety*):** Manfaatkan tipe TypeScript yang ketat dan validasi runtime pada batas sistem.
- **Keandalan:** Tangani kegagalan secara eksplisit pada seluruh batas IO, database, dan jaringan.
- **Dapat Diuji (*Testability*):** Rancang modul dengan tanggung jawab yang jelas dan efek samping minimal.

### 1.1 Bahasa Normatif

Kata kunci **HARUS**, **TIDAK BOLEH**, **SEBAIKNYA**, dan **DAPAT** dalam dokumen ini mengikuti makna standar spesifikasi teknis:

- **HARUS / TIDAK BOLEH:** Persyaratan wajib.
- **SEBAIKNYA:** Sangat disarankan; penyimpangan memerlukan alasan yang jelas.
- **DAPAT:** Opsional.

## 2. Keselarasan Arsitektur

Implementasi **HARUS** selaras dengan dokumen di `docs/03-system-design/`:

- Arsitektur monolith modular berbasis Next.js App Router (`ADR-001`, `ADR-002`).
- Prisma 7 ORM sebagai lapisan akses database PostgreSQL (`ADR-003`).
- Pemisahan tegas antara Server Components, Client Components, Server Actions, dan Route Handlers selektif (`ADR-011`).
- TanStack Query untuk *client-side server state* (`ADR-012`).
- `shadcn/ui` (Base UI via `@base-ui/react`) dan Tailwind CSS v4 untuk komponen UI (`ADR-013`).
