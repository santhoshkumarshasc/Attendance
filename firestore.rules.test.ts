// Security Rules Verification Matrix for SodaCraftTamil Live Attendance
// Documents expected rule verdicts against the Dirty Dozen adversarial payloads.

export interface RulesTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
}

export const DIRTY_DOZEN_TESTS: RulesTestCase[] = [
  { id: 1, name: 'Unauthenticated get user_profiles', operation: 'get', path: '/user_profiles/user123', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unauthenticated create user_profiles', operation: 'create', path: '/user_profiles/user123', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified email create user_profiles', operation: 'create', path: '/user_profiles/user123', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Cross-user read user_profiles', operation: 'get', path: '/user_profiles/victim', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Non-admin list user_profiles', operation: 'list', path: '/user_profiles', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Shadow field isAdmin on create', operation: 'create', path: '/user_profiles/user123', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Mismatched uid on create', operation: 'create', path: '/user_profiles/user123', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Forged createdAt timestamp', operation: 'create', path: '/user_profiles/user123', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Mutate immutable uid on update', operation: 'update', path: '/user_profiles/user123', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Oversized fullName value poisoning', operation: 'update', path: '/user_profiles/user123', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Self-escalation into admins collection', operation: 'create', path: '/admins/user123', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Write to undeclared collection', operation: 'create', path: '/shadow_codes/code1', expected: 'PERMISSION_DENIED' },
];
