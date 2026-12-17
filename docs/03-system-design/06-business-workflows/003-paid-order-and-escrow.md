# Workflow: Paid Order, Escrow Payment, and Dispute (Epic E4)

**Nama project:** Swith  
**Status:** Accepted  
**Story & SR:** `US-401`–`US-407`, `SR-043`, `SR-045`, `SR-401-01`–`SR-407-01`

---

## 1. State Machine Pesanan Berbayar (`SR-402-02`)

```mermaid
stateDiagram-v2
    [*] --> pending_payment: Peminta profil lengkap buat pesanan (stok berkurang atomik, US-401)
    pending_payment --> paid: Webhook pembayaran sah (SR-402-03)
    pending_payment --> cancelled: Batal manual / bayar gagal / lewat 60m (stok kembali atomik)
    paid --> completed: Konfirmasi manual (US-403) atau auto-confirm 7h (US-406)\n+ payout terkonfirmasi berhasil
    paid --> disputed: Peminta lapor masalah sebelum payout dimulai (US-405)
    disputed --> completed: Keputusan final Admin = release_to_supplier\n+ payout terkonfirmasi berhasil
    disputed --> refunded: Keputusan final Admin = refund_to_requester\n+ refund terkonfirmasi berhasil (stok TIDAK kembali, SR-405-02)
```

## 2. Sequence Diagram Checkout, Webhook, dan Pelepasan Dana

```mermaid
sequenceDiagram
    actor Peminta
    participant API as Next.js Route Handler
    participant DB as PostgreSQL
    participant PGW as PaymentGateway Adapter (Sandbox)

    Peminta->>API: createOrderAction (Server Action: listingId, quantity, expectedUnitPrice)
    API->>DB: BEGIN TX: Cek profil lengkap, kuota pending <=3 & 1/barang, lock listing
    API->>DB: Cek aktif, paid, harga cocok, stok >= qty, kurangi stok, insert orders (snapshot) + COMMIT
    API-->>Peminta: 201 Created (pending_payment)

    Peminta->>API: initiateOrderPaymentAction (Server Action)
    API->>DB: Buat payment_transactions (reference_id unik, status='initiated') + COMMIT
    API->>PGW: POST /sessions (PAY, PAYMENT_LINK, IDR/ID, amount terkunci)
    PGW-->>API: payment_session_id + payment_link_url
    API->>DB: Simpan payment_session_id & payment_link_url
    API-->>Peminta: 200 OK (checkoutUrl)

    PGW->>API: POST /api/v1/webhooks/payment (payload + x-callback-token)
    API->>API: Verifikasi x-callback-token & GET /v3/payment_requests/{id} fail-closed (SR-402-03, SR-402-05)
    API->>DB: BEGIN TX: Cek webhook_events idempotency (SR-402-04), lock order
    alt Order masih pending_payment
        API->>DB: Update status='paid', paid_at=NOW(), auto_confirm_at=NOW()+7d, simpan payment_id + notifications
    else Order sudah cancelled (Late Payment)
        API->>DB: Catat late_paid + payment_id, insert escrow_settlements (type='refund', status='pending')
    end
    API->>DB: COMMIT
    API-->>PGW: 200 OK

    Peminta->>API: confirmOrderReceiptAction (Server Action)
    API->>DB: BEGIN TX: Lock order='paid', pastikan belum ada dispute/settlement, insert escrow_settlements(payout) + COMMIT
    API->>PGW: POST /v3/payouts (idempotency-key stabil, rekening Pemasok terverifikasi)
    alt Payout succeeded langsung (sandbox)
        API->>DB: Update settlement='succeeded', order='completed' + notifications
        API-->>Peminta: 200 OK
    else Payout processing / pending_compliance / failed
        API->>DB: Update settlement='processing'/'pending_compliance'/'failed' (order tetap 'paid', tunggu webhook v3_payout.* / rekonsiliasi)
        API-->>Peminta: 202 Accepted
    end
```
