# Security Specification (Google Admin RBAC + Public Read-Only)

## 1. Data Invariants
1. **No Public Registration (Tiered RBAC)**: Unauthenticated users and non-allowlisted Google accounts have strictly read-only access. Root Admin (`champ5698@gmail.com`) manages `/admins/{email}` with explicit roles: `editor` (data-entry helper: can write `dailyRosters` and `dailyMeetings` only) and `admin` (can also manage `settings` and `executives`).
2. **Verified Admin/Editor Identity (`email_verified == true`)**: Requires `request.auth != null`, `request.auth.token.email_verified == true`, and either Root Admin or an allowlist document at `/admins/{email}`.
3. **Admin Allowlist PII Isolation**: `/admins/{adminEmail}` contains email PII. `list` is restricted strictly to `isRootAdmin()`, `get` is restricted to the matching verified user (`adminEmail == request.auth.token.email.lower()`) or `isRootAdmin()`, and writes are restricted strictly to `isRootAdmin()` (blocking self-promotion).
4. **Strict Schema & Allowlisted Keys**: Every write enforces `keys().hasAll(...) && keys().hasOnly(...)` on create and `diff().affectedKeys().hasOnly(...)` on update. No shadow/ghost fields are accepted.
5. **Bounded Payloads & Path Hardening**: Every string field has explicit `.size()` bounds; `entries` and `meetings` arrays are capped at `size() <= 30`; `dateId` must match `^\d{4}-\d{2}-\d{2}$` and equal `incoming().date`; `attachments` allow only PDF/image MIME types (`<= 5 MB`, `<= 12` chunks) with no PII fields (`email`), and `/attachments/{id}/chunks/{chunkId}` enforces parent `exists()` Master Gate.
6. **Temporal Integrity**: `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.

## 2. The "Dirty Dozen" Attack Payloads
1. Unauthenticated write to `dailyRosters/2026-11-27` (`auth == null`) -> `403 PERMISSION_DENIED`
2. Authenticated non-admin write to `dailyRosters/2026-11-27` -> `403 PERMISSION_DENIED`
3. Email spoofing (`email: 'champ5698@gmail.com'`, `email_verified: false`) -> `403 PERMISSION_DENIED`
4. Self-assigned admin creation (`POST admins/attacker@gmail.com` by non-root user) -> `403 PERMISSION_DENIED`
5. Unauthorized `/admins` list scraping by non-root user -> `403 PERMISSION_DENIED`
6. Unauthorized `/admins/{otherEmail}` get by non-root user -> `403 PERMISSION_DENIED`
7. Shadow ghost field injection (`isAdmin: true`) on `settings/default` -> `403 PERMISSION_DENIED`
8. Settings delete attempt -> `403 PERMISSION_DENIED`
9. Path ID poisoning (`executives/invalid$id!`) -> `403 PERMISSION_DENIED`
10. Invalid date ID (`dailyMeetings/not-a-date`) -> `403 PERMISSION_DENIED`
11. Timestamp forgery (`createdAt: '2020-01-01T00:00:00Z'`) -> `403 PERMISSION_DENIED`
12. Array exhaustion (`> 30` entries/meetings) or disallowed attachment MIME (`text/html`) / orphaned chunk write -> `403 PERMISSION_DENIED`

