# Workflow: Free Item Request and Contact Unlock (Epic E5)

**Nama project:** Swith  
**Status:** Accepted  
**Story & SR:** `US-501`–`US-505`, `SR-044`–`SR-053`, `SR-056`, `SR-057`

---

## 1. State Machine Permintaan Barang Gratis (`SR-046`)

```mermaid
stateDiagram-v2
    [*] --> pending: Peminta profil lengkap ajukan permintaan (stok tidak berkurang, US-501)
    pending --> approved: Pemasok setujui (stok berkurang atomik, US-502)
    pending --> rejected: Pemasok tolak / postingan ditutup sistem (US-204)
    pending --> cancelled: Peminta batal manual (jeda 10m aktif, US-505)
    pending --> expired: Lewat 14 hari dari created_at UTC (runtime check, SR-053)
    approved --> cancelled_by_supplier: Pemasok batalkan persetujuan (stok kembali 1x, kontak tutup, US-502)
```

## 2. Sequence Diagram Pengajuan, Persetujuan, dan Buka Kontak

```mermaid
sequenceDiagram
    actor Peminta
    participant API as Next.js Server Actions
    participant DB as PostgreSQL
    actor Pemasok

    Peminta->>API: createFreeRequestAction (Server Action: listingId, quantity, note)
    API->>DB: BEGIN TX: Lock listing, requester profile, lalu request rows yang akan diexpire
    API->>DB: Evaluasi expiry runtime (SR-053), cek kuota (1/barang, <=5/Peminta, <=20/barang), cek jeda 10m
    API->>DB: Insert free_requests (snapshot) + initial history + notification aggregation + COMMIT
    API-->>Peminta: ActionResult(status='pending')

    Pemasok->>API: approveFreeRequestAction (Server Action)
    API->>DB: BEGIN TX: Lock listing FOR UPDATE, lalu free_request FOR UPDATE (SR-046, SR-047)
    API->>DB: Cek ownership, association, status='pending', NOW() < expires_at, stok >= qty
    API->>DB: transitionFreeRequests: pending -> approved; decrement stock; insert history + COMMIT
    API-->>Pemasok: ActionResult(status='approved')

    Peminta->>API: GET /api/v1/free-requests/{id}/contact
    API->>DB: Cek kepemilikan & status='approved' (SR-051), baca WhatsApp dari profil aktif Pemasok (SR-040)
    API-->>Peminta: 200 OK (whatsappUrl ter-encode, SR-050)
```

> **Catatan Isolasi (`SR-048`):** Admin tidak memiliki akses baca maupun tulis ke permintaan barang gratis, dan tidak ada status "Selesai" karena pengambilan diatur di luar platform (`US-503`).


> **Catatan implementasi US502:** Semua mutation status Free Request yang sudah tersedia melewati `transitionFreeRequests`. History dan efek samping massal dibuat berdasarkan baris yang benar-benar berhasil berpindah status. Read model daftar permintaan Pemasok dipanggil langsung oleh Server Components dan hanya mengembalikan snapshot whitelist; WhatsApp requester tidak termasuk response.

## 3. Read Model dan Pembatalan Peminta (US-505)

- Server Component memanggil `getRequesterFreeRequests(actor)`. Identitas Peminta berasal dari sesi server; hanya role `peminta` yang diizinkan. Admin/Pemasok ditolak, dan ID milik pengguna lain tidak dapat digunakan untuk membaca daftar.
- Query membatasi `requester_user_id = actor.userId`, menggunakan snapshot listing, proyeksi `select` eksplisit, serta urutan `created_at DESC, id DESC`. Respons hanya berisi ID permintaan, judul snapshot, kuantitas, unit snapshot, catatan, status, waktu pengajuan, dan alasan penolakan. WhatsApp dan identitas akun internal tidak dikembalikan.
- Sebelum read model dikembalikan, permintaan `pending` dengan `expires_at <= server_now` direkonsiliasi menjadi `expired`. Setiap listing dikunci sebelum baris permintaan (`listing → free_request`), sama dengan US502/US204. Transisi bersyarat, system history (`system_reason='request_expired'`), dan notifikasi expiry terjadi dalam transaksi yang sama. Hanya baris yang benar-benar berubah yang menghasilkan history/notifikasi.
- `cancelFreeRequestAction` memvalidasi UUID strict, memperoleh actor dari sesi server, lalu memanggil Domain Service. Pembatalan hanya diizinkan untuk permintaan milik actor yang masih `pending` dan belum kedaluwarsa. Status transition `pending → cancelled`, `cancelled_at` / `updated_at`, dan requester history ditulis atomik dengan urutan lock yang sama.
- Jika `expires_at <= server_now` saat pembatalan, service mentransisikan `pending → expired`, menyimpan system history + notifikasi, commit transaksi, kemudian mengembalikan error `EXPIRED`. Status yang sudah final tidak dapat ditransisikan ulang.
- Pembatalan Peminta tidak mengubah stok dan tidak membuat notifikasi status baru. Waktu `cancelled_at` dipakai ulang oleh pemeriksaan cooldown US501 selama 10 menit untuk pasangan Peminta/barang. Kontak untuk permintaan `approved` tetap memakai satu-satunya endpoint US503 `GET /api/v1/free-requests/{id}/contact`; WhatsApp tidak menjadi bagian read model.
