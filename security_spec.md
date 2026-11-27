# Security Specification (Direct Workspace Mode — No Login)

## 1. Data Invariants
1. **Strict Schema & Allowlisted Keys**: Every write to `/settings/default`, `/executives/{execId}`, and `/dailyRosters/{dateId}` enforces `keys().hasAll(...) && keys().hasOnly(...)` on create and `diff().affectedKeys().hasOnly(...)` on update. No shadow/ghost fields are accepted.
2. **Zero PII Storage**: No user emails, phone numbers, or personal account credentials are stored in Firestore.
3. **Bounded Payloads**: Every string field has explicit `.size()` bounds; `entries` array in `DailyRoster` is strictly capped at `size() <= 30` and validates element shape.
4. **Path & Format Hardening**: `execId` and `settingId` must pass `isValidId()`, `dateId` must strictly match `^\d{4}-\d{2}-\d{2}$` and equal `incoming().date`.
5. **Temporal Integrity**: `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
