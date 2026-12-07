# Workflow: Paid Order, Escrow Payment, and Dispute (Epic E4)

**Nama project:** Swith  
**Status:** Draft (Belum Disetujui Tim — penyedia pembayaran masih `Proposed` di [ADR-004](../08-adr/ADR-004-payment-gateway-and-escrow.md))  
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
    API->>DB: Cek aktif, paid, harga cocok, stok >= qty; kurangi stok; insert orders (snapshot) + COMMIT
    API-->>Peminta: 201 Created (pending_payment)

    Peminta->>API: initiateOrderPaymentAction (Server Action)
    API->>PGW: Create Payment Session (totalAmount terkunci, idempotencyKey)
    PGW-->>API: checkoutUrl
    API-->>Peminta: 200 OK (checkoutUrl)

    PGW->>API: POST /api/v1/webhooks/payment (payload + signature)
    API->>API: Verifikasi signature fail-closed (SR-402-03, SR-402-05)
    API->>DB: BEGIN TX: Cek webhook_events idempotency (SR-402-04), lock order
    alt Order masih pending_payment
        API->>DB: Update status='paid', paid_at=NOW(), auto_confirm_at=NOW()+7d + notifications
    else Order sudah cancelled (Late Payment)
        API->>DB: Catat late_paid, insert escrow_settlements (type='refund', status='pending')
    end
    API->>DB: COMMIT
    API-->>PGW: 200 OK

    Peminta->>API: confirmOrderReceiptAction (Server Action)
    API->>DB: BEGIN TX: Lock order='paid', pastikan belum ada dispute/settlement, insert escrow_settlements(payout) + COMMIT
    API->>PGW: Trigger Payout (idempotencyKey)
    alt Payout succeeded
        API->>DB: Update settlement='succeeded', order='completed' + notifications
        API-->>Peminta: 200 OK
    else Payout processing / failed
        API->>DB: Update settlement='processing'/'failed' (order tetap 'paid', SR-402-05)
        API-->>Peminta: 202 Accepted
    end
```
