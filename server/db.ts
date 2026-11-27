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

    CREATE INDEX IF NOT EXISTS idx_attendance_user ON attendance_records(user_id);
    CREATE INDEX IF NOT EXISTS idx_attendance_video ON attendance_records(video_id);
    CREATE INDEX IF NOT EXISTS idx_attendance_marked_at ON attendance_records(marked_at);
    CREATE INDEX IF NOT EXISTS idx_codes_video_active ON attendance_codes(video_id, is_active);
    CREATE INDEX IF NOT EXISTS idx_poll_votes_poll ON community_poll_votes(poll_id);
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

  // Enforce teamsodacrafttamil@gmail.com as exclusive admin and auto-approve all users
  db.prepare("UPDATE users SET role = 'admin' WHERE LOWER(email) = 'teamsodacrafttamil@gmail.com'").run();
  db.prepare("UPDATE users SET role = 'member' WHERE LOWER(email) != 'teamsodacrafttamil@gmail.com'").run();
  db.prepare("UPDATE users SET status = 'approved'").run();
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
