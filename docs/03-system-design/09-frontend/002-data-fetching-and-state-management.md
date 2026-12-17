# Data Fetching & State Management (RSC, Server Actions, TanStack Query)

**Nama project:** Swith  
**Status:** Confirmed (`ADR-011` & `ADR-012` berstatus `Accepted`)  
**Dokumen terkait:** [001-ui-component-architecture.md](./001-ui-component-architecture.md), [01-architecture/004-data-flow.md](../01-architecture/004-data-flow.md), [03-api/001-api-overview.md](../03-api/001-api-overview.md), [08-adr/ADR-011-backend-server-actions-and-api-boundaries.md](../08-adr/ADR-011-backend-server-actions-and-api-boundaries.md), [08-adr/ADR-012-data-fetching-tanstack-query.md](../08-adr/ADR-012-data-fetching-tanstack-query.md)

---

## 1. Prinsip Batas Tanggung Jawab (_Hybrid Minimalist_)

Tidak semua operasi data di Swith menggunakan TanStack Query. Setiap mekanisme memiliki batas tanggung jawab yang tegas agar tidak terjadi duplikasi fetching atau pelanggaran isolasi cache (`SR-054`):

| Mekanisme | Tanggung Jawab Utama | Contoh di Swith | Yang Dilarang |
| --- | --- | --- | --- |
| **React Server Components (RSC)** | _Initial page load_, data publik SEO-friendly, dan tampilan awal halaman dashboard dengan memanggil **Domain Services** langsung. | Halaman katalog awal (`/listings`), detail barang publik (`/listings/[id]`), halaman awal dashboard Pemasok/Peminta/Admin. | Membaca sesi pengguna pada SSR halaman publik (`SR-054`); melakukan mutasi data saat render. |
| **Server Actions** | Seluruh **mutasi internal** dari UI (CRUD, transisi state machine, keputusan Admin). | Buat/edit/tutup postingan (`US-201`–`204`), buat/batal/konfirmasi/sengketa pesanan (`US-401`–`405`), ajukan/setujui/tolak permintaan gratis (`US-501`–`505`), pengajuan profil & keputusan verifikasi (`US-103`–`105`). | Dipakai sebagai `queryFn` untuk operasi baca (_read_) TanStack Query karena selalu HTTP `POST` sekuensial dan tidak cacheable. |
| **TanStack Query (`useQuery` / `useInfiniteQuery`)** | **Client-side server state** yang dinamis melalui **Route Handlers `GET` selektif**. Katalog publik menggunakan `useInfiniteQuery`; resource lain menggunakan `useQuery` sesuai perilaku resource. | Katalog/filter publik (`US-304`, `ADR-019`), polling notifikasi (`US-408`, `US-504`), status permintaan pribadi (`US-302`, `SR-054`), status pesanan pasca-pembayaran (`US-402`), tautan WhatsApp _on-demand_ (`US-503`), dan master wilayah. | Menyimpan state UI lokal murni (modal terbuka, tab aktif); memasukkan draft filter yang belum diterapkan ke query key; menduplikasi seluruh query statis yang sudah cukup dirender RSC. |
| **Local React State (`useState` / `useReducer`)** | **Client UI state** murni dan sementara. | Status dialog terbuka/tertutup, pratinjau file sebelum upload, input pencarian sebelum debounce, tab aktif. | Menyimpan salinan data server (duplikasi _source of truth_ dari TanStack Query atau RSC). |

## 2. Aliran Data & Sinkronisasi Cache

```mermaid
sequenceDiagram
    participant UI as Client Component (shadcn/ui)
    participant TQ as TanStack Query Cache
    participant SA as Server Action (Guard Wrapper)
    participant RH as Selective GET Route Handler
    participant DS as Domain Service (Prisma 7)
    participant RSC as Next.js RSC Cache

    Note over UI,RSC: 1. Public Catalog Initial Read + Infinite Query
    RSC->>DS: getPublicListings(cursor=null, limit=20)
    DS-->>RSC: Public whitelist batch + cursor metadata
    RSC-->>TQ: prefetchInfiniteQuery + HydrationBoundary
    UI->>TQ: useInfiniteQuery(sharedQueryKey)
    TQ->>RH: GET /api/v1/listings?cursor=opaque-cursor
    RH->>DS: getPublicListings(cursor, appliedFilters)
    DS-->>RH: Next public batch
    RH-->>TQ: JSON Response
    TQ-->>UI: pages / isFetchingNextPage / error

    Note over UI,RH: 2. Other Client Dynamic Reads (useQuery)
    UI->>TQ: useQuery(queryKey)
    TQ->>RH: GET /api/v1/notifications (Cookie HttpOnly)
    RH->>DS: listNotifications(session.userId)
    DS-->>RH: Data (Cache-Control: no-store, private)
    RH-->>TQ: JSON Response
    TQ-->>UI: data / isLoading / error

    Note over UI,RSC: 2. Internal Mutation (Server Action)
    UI->>SA: submitAction(input) via useMutation / useTransition
    SA->>SA: Origin Check + DB Session/Role + Rate Limit + Zod strict()
    SA->>DS: executeMutation(...)
    DS-->>SA: Result
    SA->>RSC: revalidatePath() / revalidateTag()
    SA-->>UI: ActionResult { ok: true, data }
    UI->>TQ: queryClient.invalidateQueries(affectedKeys)
```

## 3. Organisasi _Query Keys_ & _Query Functions_

Seluruh _query keys_ dikelola melalui **Query Key Factory** terpusat per domain di `src/features/<domain>/queries/keys.ts` untuk mencegah _typo_ dan memastikan invalidasi presisi:

```ts
// Contoh pola konvensi Query Key Factory (bukan kode produksi)
export const queryKeys = {
  me: () => ["me"] as const,
  regions: () => ["regions"] as const,
  listings: {
    all: () => ["listings"] as const,
    infinite: (filters: CatalogFilterParams) =>
      ["listings", "infinite", filters] as const,
    myRequestStatus: (listingId: string) =>
      ["listings", listingId, "my-request-status"] as const,
  },
  orders: {
    all: () => ["orders"] as const,
    detail: (orderId: string) => ["orders", "detail", orderId] as const,
  },
  freeRequests: {
    contact: (requestId: string) =>
      ["free-requests", requestId, "contact"] as const,
  },
  notifications: {
    all: () => ["notifications"] as const,
    list: (cursor?: string) => ["notifications", "list", { cursor }] as const,
  },
};
```

**Aturan _Query Functions_ (`src/features/<domain>/queries/fetchers.ts`):**

- Selalu memanggil **Route Handler `GET` same-origin** dengan `credentials: 'same-origin'`.
- Memeriksa `res.ok`; bila gagal, mem-parsing struktur error standar `{ error: { code, message, details } }` (`03-api/004-error-handling.md`) ke dalam `ApiClientError` terstruktur agar `useQuery` dapat membedakan `401`/`403`/`404` dari gangguan jaringan sementara.
- **Larangan Retry pada 4xx:** Konfigurasi `retry` global menolak _retry_ otomatis untuk status `400`, `401`, `403`, `404`, `409`, `422`, `429`; _retry_ maksimal `1`–`2` kali hanya untuk error jaringan atau `5xx`.

## 4. Konfigurasi Caching, `staleTime`, & `gcTime`

`QueryClient` dibuat per-permintaan di server (untuk SSR hydration) dan sebagai singleton di browser (dalam `src/components/providers/query-provider.tsx`).

| Resource / Query | `staleTime` | `gcTime` | `refetchOnWindowFocus` | Alasan |
| --- | --- | --- | --- | --- |
| **Default Global** | `30_000` (30 dtk) | `300_000` (5 mnt) | `false` | Menghindari refetch berlebihan saat berpindah tab selama demo/penggunaan normal. |
| `regions` (Master Wilayah) | `Infinity` (sesi) | `3_600_000` (1 jam) | `false` | Data referensi statis (`ADR-010`). |
| `listings.infinite` (Katalog Publik) | `30_000` (30 dtk) | `300_000` (5 mnt) | `false` | Cache per seluruh filter aktif; cursor menjadi `pageParam`, sedangkan perubahan filter membuat query baru dimulai dari `null` (`US-304`, `ADR-019`). |
| `notifications.list` | `15_000` (15 dtk) | `300_000` (5 mnt) | `true` (+ `refetchInterval: 30_000`) | Memastikan Pemasok/Peminta segera melihat pembaruan pesanan & permintaan gratis (`US-408`, `US-504`). |
| `orders.detail` (saat `pending_payment`) | `0` | `180_000` (3 mnt) | `true` (+ `refetchInterval: 5_000` kondisional) | Polling aktif singkat hanya saat menunggu konfirmasi webhook pembayaran (`US-402`); berhenti otomatis begitu status `paid`/`expired`/`cancelled`. |
| `freeRequests.contact` (Kontak WA) | `0` | `0` | `false` | Data sensitif (`SR-051`); selalu diverifikasi ulang ke server dan langsung dibersihkan dari memori klien saat komponen _unmount_. |
| `me` (Ringkasan Sesi Klien) | `60_000` (1 mnt) | `300_000` (5 mnt) | `true` | Memastikan perubahan status verifikasi Pemasok segera tercermin di UI tanpa login ulang (`SR-034`). |

## 5. Integrasi SSR & Hydration (Kepatuhan `SR-054`)

- **Halaman Publik (`/listings`, `/listings/[id]`):**
  - Pada Next.js 16 dengan `cacheComponents`, komponen katalog memanggil `await connection()` sebelum mengambil data database agar pembacaan katalog berlangsung pada request yang masuk, bukan diperlakukan sebagai data build-time. Route Handler juga menunggu `connection()` sebelum membaca `request.nextUrl`.
  - RSC katalog melakukan `prefetchInfiniteQuery` untuk batch awal **publik daftar putih** (`listings.infinite`) dan membungkus Client Component dengan `<HydrationBoundary state={dehydrate(queryClient)}>`; regions diambil sebagai resource `useQuery` terpisah pada klien. Server dan klien harus memakai query key serta struktur response yang sama.
  - **Kepatuhan `SR-054` (Wajib):** RSC halaman publik **tidak boleh** membaca cookie sesi atau melakukan `prefetchQuery` untuk data per pengguna (`me`, `notifications`, `listings.myRequestStatus`). Komponen klien terkait baru menjalankan `useQuery` di browser (misal `enabled: isAuthenticated`) setelah sesi terdeteksi di klien.
- **Halaman Terautentikasi (`/dashboard/*`, `/orders/*`, `/admin/*`):**
  - Mayoritas halaman cukup merender data awal langsung dari RSC tanpa perlu `HydrationBoundary`; `HydrationBoundary` hanya digunakan bila halaman tersebut juga memiliki polling/refetch TanStack Query di klien (seperti detail pesanan `US-404`/`US-407` atau halaman notifikasi).
- **Pembersihan Cache saat Logout (`SR-002`):** Saat `sign-out` berhasil, klien **wajib** memanggil `queryClient.clear()` agar tidak ada sisa data privat akun sebelumnya di memori browser.

## 6. Penanganan Mutasi, Invalidasi, & _Optimistic Updates_

- **Integrasi dengan Server Actions:**
  - Mutasi yang memengaruhi cache TanStack Query (misal menandai notifikasi dibaca, mengajukan permintaan gratis, membuat/membatalkan pesanan) dibungkus dengan `useMutation` yang memanggil Server Action.
  - Karena Server Action mengembalikan `ActionResult<T>` (bukan _throw_), `mutationFn` memeriksa `if (!result.ok) throw result.error` agar `useMutation` otomatis masuk ke state `isError` / `onError` secara konsisten.
- **Invalidasi Ganda (Server + Klien):**
  1. Di dalam Server Action (setelah transaksi DB commit): panggil `revalidatePath(...)` / `revalidateTag(...)` untuk memperbarui RSC.
  2. Di callback `onSuccess` klien: panggil `queryClient.invalidateQueries({ queryKey: ... })` untuk query klien terkait.
- **Kebijakan _Optimistic Updates_:**
  - **Diizinkan HANYA pada:** `markNotificationRead` & `markAllNotificationsRead` (`US-408`, `US-504`), dengan snapshot `onMutate`, rollback pada `onError`, dan `invalidateQueries` pada `onSettled`.
  - **DILARANG pada:** Semua operasi stok, pembuatan/pembatalan/konfirmasi/sengketa pesanan (`E4`), pengajuan/persetujuan/penolakan permintaan gratis (`E5`), serta pengajuan/keputusan verifikasi (`E1`), karena mutasi tersebut bergantung pada _row locking_, _optimistic locking_ DB (`version`), kuota, dan pengecekan harga server-side.

## 7. Standar State _Loading_, _Error_, dan _Success_

- **Loading:** Gunakan `Skeleton` (`shadcn/ui`) yang menyerupai bentuk konten untuk _initial client fetch_; gunakan indikator subtle (`isFetching` non-blocking) saat _background refetch_ agar daftar tidak berkedip. Tombol submit mutasi wajib _disabled_ selama `isPending` untuk mencegah _double submit_.
- **Error:** Tampilkan pesan ramah pengguna dari `error.message` melalui `ErrorAlert` / `Toast`; tampilkan tombol _Coba Lagi_ (`refetch()`) untuk kegagalan jaringan/5xx; arahkan ke halaman login bila menerima `401 Unauthorized`.
- **Success:** Tampilkan umpan balik ringkas (`Toast`) untuk aksi mutasi penting (misal "Pesanan dibuat", "Permintaan disetujui") dan pastikan tampilan langsung merefleksikan state terbaru hasil invalidasi.


## 8. Infinite Query Katalog Publik (`ADR-019`)

- `listingKeys.infinite(appliedFilters)` menjadi satu-satunya query key katalog. Filter dinormalisasi terlebih dahulu: string kosong menjadi `undefined`, search di-trim, dan pemilihan tipe `paid + free` diwakili dengan tidak mengirim `type`.
- `useInfiniteQuery` memakai `initialPageParam: null`; query function meneruskan `pageParam` sebagai `cursor` ke `GET /api/v1/listings` dan meneruskan `AbortSignal`.
- `getNextPageParam` membaca `lastPage.meta.nextCursor ?? undefined`. Seluruh page disimpan TanStack Query dan diratakan hanya untuk rendering; listing tidak disalin ke array state lokal.
- Ketika applied filter berubah, query key berubah dan query baru dimulai dari cursor awal. Jangan mempertahankan batch dari filter lama sebagai data filter baru.
- Input pencarian segera disimpan sebagai local UI state dan di-debounce sekitar 300 ms sebelum menjadi applied search. Batas 100 karakter mengikuti validasi server.
- Filter desktop dapat diterapkan langsung. Filter mobile disimpan dalam draft state; Apply mengubah applied filters, Reset membersihkan draft, dan menutup sheet tanpa Apply tidak mengubah query.
- Wilayah memakai query independen `regionKeys.all` (`useQuery`), `staleTime: Infinity`, `gcTime: 3_600_000`; UI menggunakan ID master untuk parameter dan nama hanya untuk label.
- `IntersectionObserver` dengan `rootMargin: 600px 0px` mengamati sentinel setelah grid. Ia hanya meminta halaman berikutnya bila `hasNextPage`, tidak sedang fetch, dan tidak ada next-page error yang belum di-retry. Observer dibersihkan saat dependency berubah/unmount.
- Tombol **Muat lebih banyak** menjadi fallback manual. Kegagalan next-page menampilkan data yang sudah ada beserta tombol retry; kegagalan itu tidak memicu loop observer.
- UI memetakan state query langsung: initial pending/error, background refetch/refetch error, empty/filtered empty, next-page loading/error, dan end-of-results. Jangan membuat boolean lokal yang meniru state TanStack Query.
