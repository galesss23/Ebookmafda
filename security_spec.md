# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every path defaults to `false`; only explicitly declared collections have scoped permissions.
2. **Verified Email & Bootstrapped Admins**: All writes require `request.auth != null && request.auth.token.email_verified == true`. Bootstrapped admin emails (`ahlakuliah@gmail.com`, `faisolindra74@gmail.com`) and documents in `/admins/{uid}` with `role in ['super_admin', 'guru']` grant staff access; only `super_admin` can modify `admins`, `users`, or `website_settings`.
3. **Self-Role Escalation Prevention**: A regular user creating or updating their own `/users/{uid}` profile CANNOT set `roleName` to `'super_admin'` or `'guru'` unless `isSuperAdmin()` is true.
4. **Master Gate Relational Integrity**:
   - Creating a `chapter`, `quiz`, `student_progress`, `quiz_attempt`, `reflection`, or `certificate` requires `exists(/databases/$(database)/documents/ebooks/$(incoming().ebookDocId))`.
   - Creating a `page` requires both `ebookDocId` and `chapterDocId` to exist.
   - Creating a `student_answer` requires the referenced `attemptDocId` in `/quiz_attempts` to exist (via `exists` or `existsAfter` in batch).
5. **PII Isolation**: `/users/{userId}` can only be read (`get`) by the owning UID or staff (`isStaff()`), and `list` is restricted to `isStaff()`.
6. **Immutability & Temporal Integrity**:
   - `createdAt`, `issuedAt`, `completedAt`, `ownerUid`, and `actorUid` must equal `request.time` on creation and remain immutable on update.
   - `updatedAt` and `lastAccessedAt` must equal `request.time` on create and update.
7. **Status / Terminal State & Action-Based Updates**:
   - Every `allow update` begins with `isValid[Entity](incoming())` and uses `incoming().diff(existing()).affectedKeys().hasOnly(...)` per action branch.
   - `certificates/{certId}` updates are staff-only and limited to `['status']` (`'active'` | `'revoked'`).
   - `ebooks/{ebookId}` reads for non-staff are strictly scoped by `resource.data.status == 'published'` (no `get()`/`exists()` in `allow list`).
8. **Size & Type Bounds (Denial-of-Wallet Guard)**: Every `string` and `list` field validates `.size()` bounds; every document ID path variable validates `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, `size() <= 128`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Ebook Create**: `{ ..., isVerifiedAdmin: true }` -> Rejected by `hasOnly(...)` key check in `isValidEbook`.
2. **Self-Privilege Escalation on User Create**: Non-admin user writes `/users/{uid}` with `{ roleName: 'super_admin' }` -> Rejected by `incoming().roleName == 'siswa'` constraint for non-admins.
3. **Email Spoofing Without Verification**: Token has `email: 'ahlakuliah@gmail.com'`, `email_verified: false` -> Rejected by `request.auth.token.email_verified == true`.
4. **Cross-Owner Progress Tampering**: User A creates `/student_progress/{id}` with `{ ownerUid: 'user-B' }` -> Rejected by `incoming().ownerUid == request.auth.uid`.
5. **ID Poisoning Attack**: Create `/ebooks/bad$id!!with/slash` or 300-char ID -> Rejected by `isValidId(ebookId)`.
6. **Orphaned Chapter Creation**: Staff creates `/chapters/99` pointing to nonexistent `ebookDocId: '9999'` -> Rejected by `exists(/databases/$(database)/documents/ebooks/$(incoming().ebookDocId))`.
7. **Timestamp Forgery**: Client sends `createdAt: "2020-01-01T00:00:00Z"` instead of server timestamp -> Rejected by `incoming().createdAt == request.time`.
8. **Immutable Owner Overwrite on Update**: User updates `/reflections/{id}` trying to change `ownerUid` or `createdAt` -> Rejected by immutability and `affectedKeys().hasOnly(...)`.
9. **Value Type / Size Poisoning on Settings**: Admin sends `primaryColor: "not-hex"` or 5MB `schoolName` -> Rejected by `isValidWebsiteSettings`.
10. **PII Scrape Query**: Authenticated student runs `list` on `/users` -> Rejected because `allow list: if isStaff()`.
11. **Certificate Tampering**: Student updates `/certificates/{code}` to raise `objectiveScore` from 60 to 100 -> Rejected because certificate update is `isStaff()` only and `affectedKeys().hasOnly(['status'])`.
12. **Activity Log Mutation**: Any user attempts `update` or `delete` on `/activity_logs/{logId}` -> Rejected (`allow update, delete: if false`).
