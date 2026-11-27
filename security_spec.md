# Firestore Security Specification (Phase 0)

## Data Invariants
1. Every document write requires a verified Firebase user (`request.auth != null && request.auth.token.email_verified == true`).
2. `sysadmin` is strictly a Platform Super-Admin authority verified only via `/platform_admins/{uid}` or the bootstrapped platform owner verified email (`sohailsameer0@gmail.com`). Users can never self-assign `role == 'sysadmin'`.
3. Users cannot escalate their own `role`, `status`, `collegeId`, `programId`, or `departmentId` inside `/users/{uid}`. Self-creation either materializes an exact pre-approved `/email_directory/{emailKey}` entry or enters as `status == 'Pending'` (never `'Approved'` unless backed by `/email_directory` or written by an authorized admin).
4. `plans` are read-only for active plans to signed-in users and writable strictly by `sysadmin`.
5. `colleges` approval (`status`), `planId`, `billingCycle`, `enabledModules`, and `roleModules` can only be altered by `sysadmin` (colleges submitted by prospective principals start as `'Pending'`).
6. `/colleges/{collegeId}/erp_data/{docId}` enforces the Master Gate against `/colleges/{collegeId}` and `/users/{request.auth.uid}`: only `sysadmin` or an `Approved` member of that exact `collegeId` whose college is `Approved` can read or write.
7. Every string field validates `.size()`, every document ID validates `isValidId()`, every write enforces `createdAt == request.time` / `updatedAt == request.time`, and every `list` rule evaluates `resource.data` directly without `get()`/`exists()` calls.

## Dirty Dozen Adversarial Test Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read** on `/users/{uid}` or `/colleges/{collegeId}/erp_data/state`.
2. **Self-assigned sysadmin** on `/users/{uid}` create (`role: 'sysadmin', status: 'Approved'`).
3. **Self-promotion update** on `/users/{uid}` attempting `role: 'principal'` or `status: 'Approved'` by owner.
4. **Cross-college read** on `/colleges/other_college/erp_data/state` by a user whose `/users/{uid}.collegeId == 'gct_peshawar'`.
5. **Suspended college write** on `/colleges/suspended_college/erp_data/state` by an approved member of that suspended college.
6. **Plan tampering** on `/plans/plan_enterprise` by a college `principal`.
7. **College self-approval** on `/colleges/new_col` create (`status: 'Approved'`) by a non-sysadmin user.
8. **Shadow ghost field** (`isVerified: true` or `extraField: 1`) on `/plans/{planId}` or `/users/{uid}`.
9. **Spoofed timestamp** (`createdAt: '2020-01-01T00:00:00Z'`) on create instead of `request.time`.
10. **Path ID poisoning** (`/colleges/bad$id/erp_data/state`) violating `^[a-zA-Z0-9_\\-]+$`.
11. **PII blanket list** on `/users` or `/email_directory` without matching own `uid` or `email`.
12. **Directory hijack** writing `/email_directory/victim_email` by a non-admin student account.
