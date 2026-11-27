# Security Specification — SodaCraftTamil Live Attendance (Full Firebase Architecture)

## 1. Data Invariants
1. **PII Isolation**: Private user fields (`email`, `rollNumber`, `registerNumber`, `discordTag`) live strictly in `/user_profiles/{userId}`, readable ONLY by `isOwner(userId)` or `isAdmin()`. Public views (Leaderboard, Squad Roster) read `/public_profiles/{userId}` which never contains PII.
2. **No Self-Privilege Escalation**: Users creating `/user_profiles/{userId}` can ONLY set `role == 'member'` (unless already `isAdmin()`), `points == 0`, `streamsAttended == 0`, and cannot modify `role`, `status`, `rollNumber`, or `registerNumber` on update.
3. **Cryptographic Attendance Integrity**: Plaintext livestream codes live exclusively in Admin-only `/admin_codes/{videoId}`. Public `/livestreams/{videoId}` stores only `codeHash` (SHA-256 of `videoId + ':' + code`). Member attendance check-in at `/attendance/{videoId}_{userId}` requires an exact `codeHash` match against the live, open parent livestream, and atomic `existsAfter` verification before incrementing points or attendance count.
4. **One Check-In Per Stream**: Attendance document IDs are strictly enforced as `{videoId}_{request.auth.uid}` and updates to attendance documents are forbidden.
5. **Master Gate on Poll Votes**: Subcollection `/community_polls/{pollId}/votes/{userId}` verifies the parent poll exists and `isOpen == true`, and poll count updates require atomic `existsAfter` of the voter's vote document.
6. **Admin-Only Custom Badges**: Only verified administrators can create, edit, or delete `/custom_badges/{badgeId}` and award or revoke `/user_badges/{badgeId}_{userId}`. Awarding a badge verifies both the parent badge and recipient user profile exist.
7. **Temporal Integrity**: All `createdAt` / `updatedAt` / `awardedAt` timestamps on write must strictly equal `request.time`; `createdAt` and `awardedAt` are immutable on update.
8. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Admin Escalation on Create** (`/user_profiles/{uid}` with `role: 'admin'`) -> `PERMISSION_DENIED`
2. **Shadow Field Injection on Profile Update** (`/user_profiles/{uid}` adding `isVerified: true`) -> `PERMISSION_DENIED`
3. **Non-Owner PII Read** (`get /user_profiles/{otherUid}` as regular user) -> `PERMISSION_DENIED`
4. **Member Editing Own Roll/Register Number** (`update /user_profiles/{uid}` modifying `rollNumber`) -> `PERMISSION_DENIED`
5. **Forged Points Inflation** (`update /user_profiles/{uid}` setting `points: 9999` without valid atomic attendance doc) -> `PERMISSION_DENIED`
6. **Reading Plaintext Admin Codes** (`get /admin_codes/{videoId}` as non-admin) -> `PERMISSION_DENIED`
7. **Wrong Attendance Code Hash** (`create /attendance/{videoId}_{uid}` with wrong `codeHash`) -> `PERMISSION_DENIED`
8. **Cross-User Attendance Listing** (`list /attendance` without `userId == request.auth.uid` as non-admin) -> `PERMISSION_DENIED`
9. **Closed Poll Vote Attempt** (`create /community_polls/{closedPollId}/votes/{uid}`) -> `PERMISSION_DENIED`
10. **Member Self-Awarding Custom Badge** (`create /user_badges/badge_1_member_1` as regular member) -> `PERMISSION_DENIED`
11. **Oversized Document ID Poisoning** (`create /user_profiles/{200-char-id}`) -> `PERMISSION_DENIED`
12. **Unverified Admin Email Spoof** (`email == 'rtmgamertamil@gmail.com'` with `email_verified: false`) -> `PERMISSION_DENIED`
