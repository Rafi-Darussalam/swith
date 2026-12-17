# Security Architecture and Trust Boundaries

**Nama project:** Swith  
**Status:** Accepted (Desain disetujui — bukan klaim kepatuhan ASVS penuh; kontrol berstatus _Unverified_ sampai diuji)  
**Dokumen terkait:** [001-threat-modeling.md](./001-threat-modeling.md), [003-application-security.md](./003-application-security.md)

---

## 1. Diagram Trust Boundaries

```mermaid
flowchart LR
    subgraph TB0["Untrusted Zone (Internet)"]
        Browser["Browser Pengguna"]
        Attacker["Pihak Tidak Tepercaya / Situs Lain"]
    end

    subgraph TB1["Edge / TLS Boundary"]
        Proxy["HTTPS Reverse Proxy<br/>(TLS 1.2/1.3, HSTS, Trusted IP)"]
    end

    subgraph TB2["Application Trust Boundary (Next.js App Router — ADR-011)"]
        MW["Security Middleware & Action Guard Wrapper<br/>(Origin/CSRF, Rate Limit, Headers, Zod strict())"]
        Auth["Auth & DB AuthZ Guard<br/>(Berlaku pada Server Actions, RSC Privat, & Route Handlers)"]
        Domain["Domain Services<br/>(Whitelist Validation, State Machine, Atomic Tx)"]
    end

    subgraph TB3["Data & Storage Boundary"]
        DB[("PostgreSQL<br/>(CHECK, Partial Unique, Row Lock)")]
        PrivBucket["Private Bucket<br/>(Berkas Verifikasi)"]
        PubBucket["Public Bucket<br/>(Foto Barang JPG/PNG)"]
    end

    subgraph TB4["External Partner Boundary"]
        PGW["Payment Provider Sandbox<br/>(Xendit — Callback Token / Signature)"]
    end

    Browser -- "HTTPS" --> Proxy
    Attacker -. "Blocked by Origin/Auth/RateLimit" .-> Proxy
    Proxy --> MW --> Auth --> Domain
    Domain -- "Parameterized SQL / TLS" --> DB
    Domain -- "IAM API" --> PrivBucket
    Domain -- "IAM API" --> PubBucket
    Domain -- "HTTPS + Idempotency Key" --> PGW
    PGW -- "HTTPS Webhook + Signature" --> Proxy
```

## 2. Prinsip Pertahanan Berlapis (_Defense-in-Depth_)

1. **Edge Layer:** Memaksa HTTPS (`SR-010`), header anti-clickjacking (`SR-055`), dan ekstraksi IP klien dari proxy tepercaya.
2. **Application Layer:** Validasi `Origin` pada seluruh mutasi (`SR-035`), _rate limiting_, validasi skema whitelist (`SR-028`, `SR-038`, `SR-049`, `SR-058`, `SR-063`), dan proyeksi field daftar putih (`SR-027`, `SR-052`, `SR-062`).
3. **Database Layer:** Penegakan invarian akhir melalui `CHECK (stock_quantity >= 0)`, _partial unique index_, `SELECT ... FOR UPDATE`, dan _optimistic locking_ (`SR-039`, `SR-043`, `SR-044`, `SR-047`, `SR-061`, `SR-401-04`).
4. **Fail-Closed External Integrations:** Kegagalan verifikasi webhook atau error gateway tidak pernah mengubah status transaksi/settlement menjadi berhasil (`SR-402-05`).
