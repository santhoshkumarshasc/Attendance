import crypto from 'crypto';
import { db } from './db.ts';

// Sentinel stored in attendance_codes.expires_at so existing schemas keep working
// while codes remain valid for the entire livestream until the stream ends.
export const UNTIL_LIVE_ENDS_EXPIRES_AT = '9999-12-31T23:59:59.000Z';

export function hashAttendanceCode(code: string, salt: string): string {
  const normalized = code.trim().toUpperCase();
  return crypto.scryptSync(normalized, salt, 64).toString('hex');
}

export function verifyAttendanceCode(inputCode: string, salt: string, expectedHash: string): boolean {
  const computed = hashAttendanceCode(inputCode, salt);
  const a = Buffer.from(computed, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function issueLiveAttendanceCode(params: {
  videoId: string;
  createdBy: string;
  customCode?: string;
  openAttendance?: boolean;
}): { code: string; codeHint: string; expiresAt: string } {
  const cleanCustom = typeof params.customCode === 'string' ? params.customCode.trim().toUpperCase() : '';
  const plaintextCode =
    cleanCustom && /^[A-Z0-9_-]{4,24}$/.test(cleanCustom)
      ? cleanCustom
      : `SCT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashAttendanceCode(plaintextCode, salt);
  const codeHint = `${plaintextCode.slice(0, 2)}••••${plaintextCode.slice(-2)}`;
  const nowIso = new Date().toISOString();
  const expiresAt = UNTIL_LIVE_ENDS_EXPIRES_AT;

  db.transaction(() => {
    db.prepare('UPDATE attendance_codes SET is_active = 0 WHERE video_id = ?').run(params.videoId);
    db.prepare(`
      INSERT INTO attendance_codes (video_id, code_salt, code_hash, code_hint, expires_at, is_active, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?)
    `).run(params.videoId, salt, hash, codeHint, expiresAt, params.createdBy, nowIso);

    if (params.openAttendance !== false) {
      db.prepare('UPDATE livestreams SET attendance_open = 1 WHERE video_id = ?').run(params.videoId);
    }
  })();

  return {
    code: plaintextCode,
    codeHint,
    expiresAt,
  };
}
