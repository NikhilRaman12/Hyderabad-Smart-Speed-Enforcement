# Security Specification — VegaTrace Hyderabad (Firestore)

## Data Invariants
1. **Strict Owner Isolation**: Every workspace record under `/users/{userId}` is accessible solely by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Immutable Audit Trail**: Documents in `/users/{userId}/auditLogs/{logId}` are append-only (`allow update, delete: if false;`) and must carry `actorId == request.auth.uid`, `ownerId == userId`, and `createdAt == request.time`.
3. **No Shadow Fields**: Every `create` validates both `keys().hasAll(...)` and `keys().hasOnly(...)`; every `update` validates `affectedKeys().hasOnly(...)` and wraps the full check in `isValid[Entity](incoming())`.
4. **Immutable Core Fields**: `ownerId`, `id`, and `createdAt` cannot be mutated after document creation.
5. **PII Isolation**: User email is stored solely under `/users/{userId}` and readable only by the matching owner (`request.auth.uid == userId`).
6. **Temporal Integrity**: `createdAt` on create and `updatedAt` on update must equal `request.time`.

## The "Dirty Dozen" Attack Payloads (All Expected `PERMISSION_DENIED`)
1. **Unauthenticated read/write** to `/users/u1/cases/VT-1`.
2. **Unverified email write** (`email_verified: false`) to `/users/u1/cases/VT-1`.
3. **Cross-user read** (`u2` reads `/users/u1/cases/VT-1` or `/users/u1` PII profile).
4. **Identity spoofing on create** (`u1` sets `ownerId: "u2"` inside `/users/u1/cases/VT-1`).
5. **Shadow field injection** (adding `isApprovedByGovt: true` on case create).
6. **Audit log tampering** (`u1` calls `update` on `/users/u1/auditLogs/LOG-1`).
7. **Audit log deletion** (`u1` calls `delete` on `/users/u1/auditLogs/LOG-1`).
8. **Invalid path ID poisoning** (creating `/users/u1/cases/` with a 200-char or special-char ID).
9. **Value poisoning** (updating `fineAmountInr: -99999` or string type `"free"`).
10. **Terminal state mutation** (updating `status` on a `Dismissed` or `Challan Issued` case with unauthorized fields).
11. **Client timestamp forgery** (`createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`).
12. **Grace margin out-of-range** (`graceMarginKmh: 500` on `/users/u1/corridors/cor-orr-w`).
