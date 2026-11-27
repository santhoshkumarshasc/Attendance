/**
 * Security Rules Specification & Dirty Dozen Verification Suite
 * Covers all 13 Firestore collections for SodaCraftTamil Live Attendance.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actor: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Admin Escalation on Profile Create',
    operation: 'create',
    path: '/user_profiles/member_1',
    actor: { uid: 'member_1', email: 'viewer@gmail.com', email_verified: true },
    payload: { uid: 'member_1', fullName: 'Viewer', email: 'viewer@gmail.com', role: 'admin', status: 'approved', points: 0, streamsAttended: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Profile Update',
    operation: 'update',
    path: '/user_profiles/member_1',
    actor: { uid: 'member_1', email: 'viewer@gmail.com', email_verified: true },
    payload: { isVerified: true, fullName: 'Viewer' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Non-Owner PII Read',
    operation: 'get',
    path: '/user_profiles/member_2',
    actor: { uid: 'member_1', email: 'viewer@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Member Editing Own Roll Number',
    operation: 'update',
    path: '/user_profiles/member_1',
    actor: { uid: 'member_1', email: 'viewer@gmail.com', email_verified: true },
    payload: { rollNumber: 'SCT-999' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Forged Points Inflation Without Attendance Doc',
    operation: 'update',
    path: '/user_profiles/member_1',
    actor: { uid: 'member_1', email: 'viewer@gmail.com', email_verified: true },
    payload: { points: 9999, streamsAttended: 100, lastAttendedVideoId: 'fakeVideo123' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Non-Admin Reading Plaintext Admin Stream Codes',
    operation: 'get',
    path: '/admin_codes/dQw4w9WgXcQ',
    actor: { uid: 'member_1', email: 'viewer@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Attendance Check-in With Wrong Code Hash',
    operation: 'create',
    path: '/attendance/dQw4w9WgXcQ_member_1',
    actor: { uid: 'member_1', email: 'viewer@gmail.com', email_verified: true },
    payload: { recordId: 'dQw4w9WgXcQ_member_1', userId: 'member_1', videoId: 'dQw4w9WgXcQ', codeHash: 'wronghash', source: 'code', pointsAwarded: 10 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Unfiltered Attendance List Scraping',
    operation: 'list',
    path: '/attendance',
    actor: { uid: 'member_1', email: 'viewer@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Voting on a Closed Community Poll',
    operation: 'create',
    path: '/community_polls/poll_closed/votes/member_1',
    actor: { uid: 'member_1', email: 'viewer@gmail.com', email_verified: true },
    payload: { userId: 'member_1', optionIndex: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Member Self-Awarding Custom Badge',
    operation: 'create',
    path: '/user_badges/badge_vip_member_1',
    actor: { uid: 'member_1', email: 'viewer@gmail.com', email_verified: true },
    payload: {
      awardId: 'badge_vip_member_1',
      badgeId: 'badge_vip',
      userId: 'member_1',
      isPublic: true,
      badgeTitle: 'VIP',
      badgeDescription: 'Self awarded',
      badgeTier: 'gold',
      badgeIcon: 'crown',
      awardedBy: 'viewer@gmail.com',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Oversized Document ID Poisoning',
    operation: 'create',
    path: `/user_profiles/${'a'.repeat(200)}`,
    actor: { uid: 'member_1', email: 'viewer@gmail.com', email_verified: true },
    payload: { uid: 'a'.repeat(200) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unverified Bootstrapped Admin Email Spoof',
    operation: 'get',
    path: '/admin_codes/dQw4w9WgXcQ',
    actor: { uid: 'spoof_1', email: 'rtmgamertamil@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
];
