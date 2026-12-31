# Security Specification — Toliso Expense Tracker

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document under `/users/{userId}` (profile, expenses, messages) belongs exclusively to the authenticated user whose `request.auth.uid == userId` and `email_verified == true`.
2. **Identity Integrity**: Every document contains `ownerId`, which must equal `request.auth.uid` on create and remain immutable on update.
3. **Zero PII Storage**: `users/{userId}` does not store emails, phone numbers, or addresses.
4. **Master Gate**: Subcollection reads and writes (`/expenses`, `/messages`) verify both path ownership (`userId == request.auth.uid`) and existence of the parent `/users/{userId}` profile via `exists()` / `get()`.
5. **Temporal Integrity**: `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update.
6. **Bounded Payloads**: All strings enforce `.size()` bounds; `extractedItems` array enforces `.size() <= 10` with first-element map shape verification; IDs match `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
7. **No Shadow Fields**: `create` enforces `hasAll` + `hasOnly`; `update` enforces `affectedKeys().hasOnly(...)` inside action branches wrapped by `isValid[Entity](incoming())`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated read** on `/users/u1/expenses/e1` → `PERMISSION_DENIED`
2. **Cross-user get** on `/users/victim/expenses/e1` as `attacker` → `PERMISSION_DENIED`
3. **Unverified email write** (`email_verified: false`) on `/users/u1` → `PERMISSION_DENIED`
4. **Identity spoofing create** on `/users/u1/expenses/e1` with `ownerId: "victim"` → `PERMISSION_DENIED`
5. **Shadow field create** on `/users/u1` with `{ ..., isAdmin: true }` → `PERMISSION_DENIED`
6. **ID poisoning create** on `/users/u1/expenses/<150-char-junk-id>` → `PERMISSION_DENIED`
7. **Negative amount poisoning** on `/users/u1/expenses/e1` with `amount: -50` → `PERMISSION_DENIED`
8. **Invalid category enum** on `/users/u1/expenses/e1` with `category: "Crypto"` → `PERMISSION_DENIED`
9. **Immutable ownerId hijack** on update of `/users/u1/expenses/e1` → `PERMISSION_DENIED`
10. **Forged timestamp** on create of `/users/u1/expenses/e1` with past `createdAt` → `PERMISSION_DENIED`
11. **Oversized array** on `/users/u1/messages/m1` with `extractedItems` length `11` → `PERMISSION_DENIED`
12. **Cross-user list scraping** on `/users/victim/expenses` as `attacker` → `PERMISSION_DENIED`
