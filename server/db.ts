import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'sodacraft.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      photo_url TEXT NOT NULL DEFAULT '',
      register_number TEXT UNIQUE,
      roll_number TEXT UNIQUE,
      status TEXT NOT NULL DEFAULT 'unregistered',
      role TEXT NOT NULL DEFAULT 'member',
      points INTEGER NOT NULL DEFAULT 0,
      registered_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS livestreams (
      video_id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      thumbnail_url TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      channel_name TEXT NOT NULL,
      channel_logo TEXT NOT NULL DEFAULT '',
      youtube_url TEXT NOT NULL,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      status TEXT NOT NULL DEFAULT 'live',
      attendance_open INTEGER NOT NULL DEFAULT 0,
      concurrent_viewers INTEGER NOT NULL DEFAULT 0,
      discord_live_notified INTEGER NOT NULL DEFAULT 0,
      discord_summary_sent INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attendance_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      video_id TEXT NOT NULL REFERENCES livestreams(video_id) ON DELETE CASCADE,
      code_salt TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      code_hint TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attendance_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      video_id TEXT NOT NULL REFERENCES livestreams(video_id) ON DELETE CASCADE,
      points_awarded INTEGER NOT NULL DEFAULT 10,
      source TEXT NOT NULL DEFAULT 'code',
      marked_at TEXT NOT NULL,
      ip_address TEXT,
      UNIQUE(user_id, video_id)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS community_notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Update',
      body TEXT NOT NULL,
      event_date TEXT,
      is_pinned INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS community_polls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      question TEXT NOT NULL,
      options_json TEXT NOT NULL,
      is_open INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS community_poll_votes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      poll_id INTEGER NOT NULL REFERENCES community_polls(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      option_index INTEGER NOT NULL,
      voted_at TEXT NOT NULL,
      UNIQUE(poll_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS custom_pages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      nav_label TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Custom',
      cover_image_url TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      gallery_images_json TEXT NOT NULL DEFAULT '[]',
      cta_label TEXT NOT NULL DEFAULT '',
      cta_url TEXT NOT NULL DEFAULT '',
      is_published INTEGER NOT NULL DEFAULT 1,
      show_in_nav INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_attendance_user ON attendance_records(user_id);
    CREATE INDEX IF NOT EXISTS idx_attendance_video ON attendance_records(video_id);
    CREATE INDEX IF NOT EXISTS idx_attendance_marked_at ON attendance_records(marked_at);
    CREATE INDEX IF NOT EXISTS idx_codes_video_active ON attendance_codes(video_id, is_active);
    CREATE INDEX IF NOT EXISTS idx_poll_votes_poll ON community_poll_votes(poll_id);
    CREATE INDEX IF NOT EXISTS idx_custom_pages_published ON custom_pages(is_published, sort_order, id);
  `);

  const userCols = db.prepare('PRAGMA table_info(users)').all() as { name: string }[];
  const existingUserColNames = new Set(userCols.map((c) => c.name));
  if (!existingUserColNames.has('bio')) {
    db.exec("ALTER TABLE users ADD COLUMN bio TEXT NOT NULL DEFAULT ''");
  }
  if (!existingUserColNames.has('gaming_handle')) {
    db.exec("ALTER TABLE users ADD COLUMN gaming_handle TEXT NOT NULL DEFAULT ''");
  }
  if (!existingUserColNames.has('card_theme')) {
    db.exec("ALTER TABLE users ADD COLUMN card_theme TEXT NOT NULL DEFAULT 'black'");
  }
  if (!existingUserColNames.has('favorite_game')) {
    db.exec("ALTER TABLE users ADD COLUMN favorite_game TEXT NOT NULL DEFAULT ''");
  }
  if (!existingUserColNames.has('squad_tag')) {
    db.exec("ALTER TABLE users ADD COLUMN squad_tag TEXT NOT NULL DEFAULT ''");
  }
  if (!existingUserColNames.has('discord_tag')) {
    db.exec("ALTER TABLE users ADD COLUMN discord_tag TEXT NOT NULL DEFAULT ''");
  }
  if (!existingUserColNames.has('accent_color')) {
    db.exec("ALTER TABLE users ADD COLUMN accent_color TEXT NOT NULL DEFAULT 'red'");
  }
  if (!existingUserColNames.has('avatar_frame')) {
    db.exec("ALTER TABLE users ADD COLUMN avatar_frame TEXT NOT NULL DEFAULT 'none'");
  }
  if (!existingUserColNames.has('show_handle_public')) {
    db.exec('ALTER TABLE users ADD COLUMN show_handle_public INTEGER NOT NULL DEFAULT 1');
  }
  if (!existingUserColNames.has('show_game_public')) {
    db.exec('ALTER TABLE users ADD COLUMN show_game_public INTEGER NOT NULL DEFAULT 1');
  }
  if (!existingUserColNames.has('youtube_channel_id')) {
    db.exec("ALTER TABLE users ADD COLUMN youtube_channel_id TEXT NOT NULL DEFAULT ''");
  }
  if (!existingUserColNames.has('youtube_channel_title')) {
    db.exec("ALTER TABLE users ADD COLUMN youtube_channel_title TEXT NOT NULL DEFAULT ''");
  }
  if (!existingUserColNames.has('youtube_channel_handle')) {
    db.exec("ALTER TABLE users ADD COLUMN youtube_channel_handle TEXT NOT NULL DEFAULT ''");
  }
  if (!existingUserColNames.has('youtube_channel_avatar')) {
    db.exec("ALTER TABLE users ADD COLUMN youtube_channel_avatar TEXT NOT NULL DEFAULT ''");
  }
  if (!existingUserColNames.has('youtube_channel_url')) {
    db.exec("ALTER TABLE users ADD COLUMN youtube_channel_url TEXT NOT NULL DEFAULT ''");
  }
  if (!existingUserColNames.has('youtube_subscriber_count')) {
    db.exec('ALTER TABLE users ADD COLUMN youtube_subscriber_count INTEGER NOT NULL DEFAULT 0');
  }

  const now = new Date().toISOString();
  const defaultSettings: Record<string, string> = {
    youtube_channel_handle: '@SodaCraftTamil',
    youtube_channel_id: process.env.YOUTUBE_CHANNEL_ID || '',
    youtube_channel_name: 'SodaCraftTamil',
    youtube_channel_logo: '',
    discord_admin_user_id: process.env.DISCORD_ADMIN_USER_ID || '',
    auto_approve_registrations: 'true',
    points_per_attendance: '10',
    discord_dm_code_on_live: 'true',
  };

  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO settings (key, value, updated_at)
    VALUES (?, ?, ?)
  `);

  for (const [key, value] of Object.entries(defaultSettings)) {
    insertSetting.run(key, value, now);
  }

  // One-time removal of all legacy registered accounts
  const purgedRow = db
    .prepare("SELECT value FROM settings WHERE key = 'purged_legacy_registered_accounts_v2'")
    .get() as { value: string } | undefined;
  if (!purgedRow || purgedRow.value !== 'true') {
    db.transaction(() => {
      db.prepare('DELETE FROM attendance_records').run();
      db.prepare('DELETE FROM community_poll_votes').run();
      db.prepare('DELETE FROM users').run();
      db.prepare(`
        INSERT INTO settings (key, value, updated_at)
        VALUES ('purged_legacy_registered_accounts_v2', 'true', ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      `).run(now);
    })();
  }

  // Enforce configured admin emails and approved YouTube-connected member status
  const envAdmins = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const adminEmails = Array.from(
    new Set(['rtmgamertamil@gmail.com', 'teamsodacrafttamil@gmail.com', ...envAdmins])
  );
  const placeholders = adminEmails.map(() => '?').join(',');
  db.prepare(`UPDATE users SET role = 'admin' WHERE LOWER(email) IN (${placeholders})`).run(...adminEmails);
  db.prepare("UPDATE users SET status = 'approved' WHERE status IN ('unregistered', 'pending')").run();

  // Deduplicate any existing duplicate accounts sharing the same name, YouTube channel, or handle
  db.transaction(() => {
    const allUsers = db
      .prepare(`
        SELECT id, full_name, email, role, points, youtube_channel_id, youtube_channel_handle, gaming_handle, created_at
        FROM users
        ORDER BY
          CASE WHEN role = 'admin' THEN 0 ELSE 1 END ASC,
          points DESC,
          CASE WHEN youtube_channel_id != '' THEN 0 ELSE 1 END ASC,
          created_at ASC
      `)
      .all() as Array<{
      id: string;
      full_name: string;
      email: string;
      role: string;
      points: number;
      youtube_channel_id: string;
      youtube_channel_handle: string;
      gaming_handle: string;
      created_at: string;
    }>;

    const byName = new Map<string, string>();
    const byYtId = new Map<string, string>();
    const byYtHandle = new Map<string, string>();
    const mergeInto = new Map<string, string>(); // dupId -> primaryId

    for (const u of allUsers) {
      const nameKey = u.full_name.trim().toLowerCase();
      const ytIdKey = (u.youtube_channel_id || '').trim().toLowerCase();
      const ytHandleKey = (u.youtube_channel_handle || '').trim().toLowerCase();

      const primaryId =
        (ytIdKey && byYtId.get(ytIdKey)) ||
        (ytHandleKey && byYtHandle.get(ytHandleKey)) ||
        (nameKey && byName.get(nameKey)) ||
        null;

      if (primaryId && primaryId !== u.id) {
        mergeInto.set(u.id, primaryId);
      } else {
        if (nameKey) byName.set(nameKey, u.id);
        if (ytIdKey) byYtId.set(ytIdKey, u.id);
        if (ytHandleKey) byYtHandle.set(ytHandleKey, u.id);
      }
    }

    for (const [dupId, primaryId] of mergeInto.entries()) {
      const dupAtt = db
        .prepare('SELECT video_id, points_awarded, source, marked_at, ip_address FROM attendance_records WHERE user_id = ?')
        .all(dupId) as Array<{
        video_id: string;
        points_awarded: number;
        source: string;
        marked_at: string;
        ip_address: string | null;
      }>;
      for (const att of dupAtt) {
        db.prepare(`
          INSERT OR IGNORE INTO attendance_records (user_id, video_id, points_awarded, source, marked_at, ip_address)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(primaryId, att.video_id, att.points_awarded, att.source, att.marked_at, att.ip_address);
      }

      const dupVotes = db
        .prepare('SELECT poll_id, option_index, voted_at FROM community_poll_votes WHERE user_id = ?')
        .all(dupId) as Array<{ poll_id: number; option_index: number; voted_at: string }>;
      for (const v of dupVotes) {
        db.prepare(`
          INSERT OR IGNORE INTO community_poll_votes (poll_id, user_id, option_index, voted_at)
          VALUES (?, ?, ?, ?)
        `).run(v.poll_id, primaryId, v.option_index, v.voted_at);
      }

      db.prepare('DELETE FROM attendance_records WHERE user_id = ?').run(dupId);
      db.prepare('DELETE FROM community_poll_votes WHERE user_id = ?').run(dupId);
      db.prepare('DELETE FROM users WHERE id = ?').run(dupId);
      db.prepare(`
        UPDATE users
        SET points = COALESCE((SELECT SUM(points_awarded) FROM attendance_records WHERE user_id = users.id), 0),
            updated_at = ?
        WHERE id = ?
      `).run(now, primaryId);
    }

    // Ensure remaining gaming_handle values are unique case-insensitively
    const seenGamingHandles = new Set<string>();
    const remaining = db
      .prepare('SELECT id, gaming_handle FROM users WHERE gaming_handle != \'\' ORDER BY points DESC, created_at ASC')
      .all() as Array<{ id: string; gaming_handle: string }>;
    for (const row of remaining) {
      const key = row.gaming_handle.trim().toLowerCase();
      if (seenGamingHandles.has(key)) {
        db.prepare("UPDATE users SET gaming_handle = '', updated_at = ? WHERE id = ?").run(now, row.id);
      } else {
        seenGamingHandles.add(key);
      }
    }
  })();

  // Enforce uniqueness at database level (case-insensitive)
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_unique_fullname
      ON users(LOWER(full_name));
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_unique_yt_channel_id
      ON users(LOWER(youtube_channel_id)) WHERE youtube_channel_id != '';
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_unique_yt_channel_handle
      ON users(LOWER(youtube_channel_handle)) WHERE youtube_channel_handle != '';
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_unique_gaming_handle
      ON users(LOWER(gaming_handle)) WHERE gaming_handle != '';
  `);

  // Backfill Roll No and Register Number automatically for any existing member without one
  const missingIdentifiers = db
    .prepare(
      "SELECT id, roll_number, register_number FROM users WHERE roll_number IS NULL OR roll_number = '' OR register_number IS NULL OR register_number = '' ORDER BY created_at ASC"
    )
    .all() as Array<{ id: string; roll_number: string | null; register_number: string | null }>;

  if (missingIdentifiers.length > 0) {
    db.transaction(() => {
      for (const row of missingIdentifiers) {
        const nextRoll = row.roll_number && row.roll_number.trim() ? row.roll_number : generateNextRollNumber();
        const nextReg =
          row.register_number && row.register_number.trim() ? row.register_number : generateNextRegisterNumber();
        db.prepare('UPDATE users SET roll_number = ?, register_number = ?, updated_at = ? WHERE id = ?').run(
          nextRoll,
          nextReg,
          now,
          row.id
        );
      }
    })();
  }
}

export function generateNextRollNumber(): string {
  const rows = db
    .prepare("SELECT roll_number FROM users WHERE roll_number IS NOT NULL AND roll_number != ''")
    .all() as { roll_number: string }[];
  const used = new Set(rows.map((r) => r.roll_number.trim().toUpperCase()));
  let maxSeq = 0;
  for (const val of used) {
    const match = val.match(/^SCT-(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  let seq = maxSeq + 1;
  while (seq < 1_000_000) {
    const candidate = `SCT-${String(seq).padStart(3, '0')}`;
    if (!used.has(candidate)) return candidate;
    seq++;
  }
  return `SCT-${Date.now().toString().slice(-6)}`;
}

export function generateNextRegisterNumber(): string {
  const year = new Date().getFullYear();
  const prefix = `REG-${year}-`;
  const rows = db
    .prepare("SELECT register_number FROM users WHERE register_number IS NOT NULL AND register_number != ''")
    .all() as { register_number: string }[];
  const used = new Set(rows.map((r) => r.register_number.trim().toUpperCase()));
  let maxSeq = 0;
  for (const val of used) {
    if (val.startsWith(prefix)) {
      const n = Number(val.slice(prefix.length));
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  let seq = maxSeq + 1;
  while (seq < 1_000_000) {
    const candidate = `${prefix}${String(seq).padStart(3, '0')}`;
    if (!used.has(candidate)) return candidate;
    seq++;
  }
  return `${prefix}${Date.now().toString().slice(-6)}`;
}

export function getSetting(key: string, fallback = ''): string {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : fallback;
}

export function setSetting(key: string, value: string): void {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(key, value, now);
}

export function writeAuditLog(params: {
  actorId: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
}): void {
  db.prepare(`
    INSERT INTO audit_logs (actor_id, actor_email, action, target_type, target_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.actorId,
    params.actorEmail,
    params.action,
    params.targetType,
    params.targetId,
    params.details,
    new Date().toISOString()
  );
}
