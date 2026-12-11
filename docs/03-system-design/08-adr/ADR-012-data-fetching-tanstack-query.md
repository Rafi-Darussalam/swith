# ADR-012: TanStack Query untuk Manajemen Server-State di Klien

- **ID:** `ADR-012`
- **Status:** `Accepted`
- **Konteks:** Meskipun sebagian besar pemuatan halaman awal Swith ditangani oleh React Server Components (RSC) dan mutasi oleh Server Actions (`ADR-011`), terdapat sejumlah kebutuhan _server state_ dinamis di sisi klien: pembaruan/polling notifikasi in-app (`US-408`, `US-504`), pencarian dan filter kombinasi katalog interaktif (`US-304`), pemantauan status pesanan pasca-redirect dari penyedia pembayaran (`US-402`), pemanggilan kontak WhatsApp _on-demand_ (`US-503`), serta status permintaan pengguna aktif pada halaman detail barang publik tanpa merusak isolasi cache SSR (`SR-054`).
- **Pernyataan Masalah:** Bagaimana mengelola caching, deduplikasi request, refetching, status _loading/error_, dan sinkronisasi data server di klien secara konsisten tanpa duplikasi tanggung jawab dengan Server Components?
- **Keputusan:**
  1. **Adopsi TanStack Query (`@tanstack/react-query` v5):** Ditetapkan sebagai standar pengelolaan _client-side server state_ pada aplikasi Next.js App Router.
  2. **Batas Tanggung Jawab Tegas (Hybrid Minimalist):**
     - **Server Components (RSC):** _Initial page load_, konten publik yang SEO-friendly, dan data awal halaman dashboard.
     - **TanStack Query (`useQuery`):** Hanya untuk _server state_ klien yang dinamis, memanggil **Route Handlers `GET` selektif** (`ADR-011`) — **bukan** memanggil Server Actions untuk operasi baca.
     - **Server Actions + `useMutation` (opsional):** Mutasi tetap dieksekusi melalui Server Actions; `useMutation` dipakai bila mutasi perlu mengoordinasikan invalidasi cache TanStack Query atau _optimistic update_ terbatas.
     - **Local React State (`useState`/`useReducer`):** Khusus state UI murni (modal terbuka, tab aktif, filter sementara sebelum submit).
  3. **SSR Hydration Selektif & Kepatuhan `SR-054`:** `HydrationBoundary` + `prefetchQuery` hanya digunakan untuk data publik katalog (tanpa membaca sesi pengguna saat SSR, patuh `SR-054`) atau halaman terautentikasi yang butuh transisi klien mulus. Widget berbasis sesi pada shell/halaman publik (badge notifikasi, `my-request-status`) wajib di-fetch di klien setelah sesi terkonfirmasi.
  4. **Kebijakan Optimistic Updates:** Diizinkan **hanya** untuk aksi UI berisiko rendah (misalnya menandai notifikasi dibaca `US-408`/`US-504`). **Dilarang keras** pada mutasi stok, pesanan, escrow, sengketa, permintaan gratis, dan verifikasi Admin karena aturan _concurrency lock_ dan validasi server ketat (`SR-046`, `SR-047`, `SR-401-02`).
  5. **Sinkronisasi Invalidasi Cache:** Setelah mutasi Server Action berhasil, server menjalankan `revalidatePath`/`revalidateTag` untuk memperbarui RSC, sedangkan klien menjalankan `queryClient.invalidateQueries` menggunakan _query key factory_ terpusat.
- **Alternatif yang Dipertimbangkan:**
  1. _`fetch` + `useEffect` manual:_ Ditolak karena rawan _race condition_, tidak memiliki deduplikasi, caching, retry terkontrol, maupun standar _loading/error state_.
  2. _SWR:_ Ringan untuk `GET`, namun ekosistem mutasi terstruktur, _query key hierarchy_, dan _DevTools_ lebih matang di TanStack Query v5.
  3. _Tanpa TanStack Query (murni RSC + `router.refresh()`):_ Ditolak karena kurang responsif untuk polling notifikasi, filter katalog interaktif, dan pemanggilan data privat terpisah di halaman publik (`SR-054`).
- **Konsekuensi:**
  - _Positif:_ Pengelolaan cache klien, retry, stale-while-revalidate, dan pemisahan _server state_ vs _UI state_ menjadi seragam dan terprediksi; kepatuhan `SR-054` pada halaman publik terjaga.
  - _Negatif / Mitigasi:_ Menambah `QueryClientProvider` di klien dan kebutuhan disiplin invalidasi ganda (RSC + TanStack Query), yang dimitigasi dengan _query key factory_ terpusat dan panduan di [09-frontend/002-data-fetching-and-state-management.md](../09-frontend/002-data-fetching-and-state-management.md).
- **Persyaratan Terkait:** `US-301`–`US-304`, `US-402`, `US-404`, `US-407`, `US-408`, `US-503`, `US-504`, `SR-054`, `SR-062`.
- **Dokumen Terkait:** [09-frontend/002-data-fetching-and-state-management.md](../09-frontend/002-data-fetching-and-state-management.md), [01-architecture/004-data-flow.md](../01-architecture/004-data-flow.md), [03-api/001-api-overview.md](../03-api/001-api-overview.md), [ADR-011](./ADR-011-backend-server-actions-and-api-boundaries.md).
