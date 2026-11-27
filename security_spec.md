# SodaCraftTamil Live Attendance — Firestore Security Specification

## 1. Data Invariants
1. `user_profiles/{userId}` can only be read or written by the authenticated, email-verified owner (`request.auth.uid == userId`) or a verified administrator (`isAdmin()`).
2. No user can list all `user_profiles` unless they are a verified administrator (`isAdmin()`), preventing PII/email scraping.
3. `uid` and `createdAt` on `user_profiles/{userId}` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
4. Shadow fields (e.g., `role`, `isAdmin`, `approved`) are rejected on `user_profiles` via strict `hasAll` / `hasOnly` and `affectedKeys().hasOnly(...)` checks.
5. `admins/{userId}` cannot be self-created or modified by non-admin users.
6. Authoritative attendance records, hashed attendance codes, unique Register/Roll numbers, YouTube live cache, Discord announcements, and admin audit logs live exclusively on the verified Express server (`server.ts` + SQLite) behind Firebase ID token verification.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read on `user_profiles/user123` -> `PERMISSION_DENIED`
2. Unauthenticated write on `user_profiles/user123` -> `PERMISSION_DENIED`
3. Authenticated user with `email_verified: false` creating `user_profiles/user123` -> `PERMISSION_DENIED`
4. Authenticated user `attacker` reading `user_profiles/victim` -> `PERMISSION_DENIED`
5. Authenticated non-admin listing `user_profiles` -> `PERMISSION_DENIED`
6. Authenticated user `user123` creating `user_profiles/user123` with shadow field `{ isAdmin: true }` -> `PERMISSION_DENIED`
7. Authenticated user `user123` creating `user_profiles/user123` with mismatched `uid: "otherUser"` -> `PERMISSION_DENIED`
8. Authenticated user `user123` creating `user_profiles/user123` with forged client `createdAt` timestamp -> `PERMISSION_DENIED`
9. Authenticated user `user123` updating `user_profiles/user123` to mutate `uid` or `createdAt` -> `PERMISSION_DENIED`
10. Authenticated user `user123` updating `user_profiles/user123` with oversized `fullName` (> 120 chars) -> `PERMISSION_DENIED`
11. Authenticated non-admin creating `admins/user123` to escalate privileges -> `PERMISSION_DENIED`
12. Authenticated user writing to an undeclared collection `/shadow_codes/code1` -> `PERMISSION_DENIED`
