import { getSetting } from './db.ts';

export interface DiscordSendResult {
  sent: boolean;
  reason?: string;
}

function getDiscordDmCredentials(): { token: string; adminUserId: string } {
  const token = (process.env.DISCORD_BOT_TOKEN || '').trim();
  const adminUserId = (
    getSetting('discord_admin_user_id', '') ||
    process.env.DISCORD_ADMIN_USER_ID ||
    ''
  ).trim();
  return { token, adminUserId };
}

export function isDiscordConfigured(): boolean {
  const { token, adminUserId } = getDiscordDmCredentials();
  return Boolean(token && adminUserId);
}

export async function sendDiscordDm(
  content: string,
  recipientUserId?: string
): Promise<DiscordSendResult> {
  const { token, adminUserId } = getDiscordDmCredentials();
  const targetUserId = (recipientUserId || adminUserId).trim();

  if (!token || !targetUserId) {
    return {
      sent: false,
      reason: 'DISCORD_BOT_TOKEN or Admin Discord User ID is not configured.',
    };
  }

  if (!/^\d{15,25}$/.test(targetUserId)) {
    return {
      sent: false,
      reason: 'Admin Discord User ID must be a numeric Discord User ID (snowflake).',
    };
  }

  try {
    const channelRes = await fetch('https://discord.com/api/v10/users/@me/channels', {
      method: 'POST',
      headers: {
        Authorization: `Bot ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ recipient_id: targetUserId }),
    });

    if (!channelRes.ok) {
      const errorText = await channelRes.text().catch(() => '');
      return {
        sent: false,
        reason: `Discord DM channel open failed (HTTP ${channelRes.status})${
          errorText ? `: ${errorText.slice(0, 140)}` : ''
        }`,
      };
    }

    const dmChannel = (await channelRes.json()) as { id?: string };
    if (!dmChannel?.id) {
      return {
        sent: false,
        reason: 'Discord did not return a DM channel ID.',
      };
    }

    const msgRes = await fetch(
      `https://discord.com/api/v10/channels/${encodeURIComponent(dmChannel.id)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bot ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content }),
      }
    );

    if (!msgRes.ok) {
      const errorText = await msgRes.text().catch(() => '');
      return {
        sent: false,
        reason: `Discord DM send failed (HTTP ${msgRes.status})${
          errorText ? `: ${errorText.slice(0, 140)}` : ''
        }`,
      };
    }

    return { sent: true };
  } catch (error) {
    return {
      sent: false,
      reason: error instanceof Error ? error.message : 'Failed to reach Discord API.',
    };
  }
}

export async function sendLiveCodeDm(
  stream: { title: string; youtubeUrl: string },
  plaintextCode: string,
  appUrl: string
): Promise<DiscordSendResult> {
  const websiteLink = appUrl || 'https://sodacrafttamil.live';
  const message = [
    '🔴 **SODACRAFTTAMIL LIVESTREAM STARTED — ATTENDANCE CODE**',
    '',
    `Stream: **${stream.title}**`,
    `🔑 Today's Code: \`${plaintextCode}\``,
    '⏳ Validity: **Active until the livestream ends**',
    '',
    `📺 Watch Live: ${stream.youtubeUrl}`,
    `📝 Portal: ${websiteLink}`,
  ].join('\n');

  return sendDiscordDm(message);
}

export async function sendAttendanceSummaryDm(
  stream: { title: string; youtubeUrl: string },
  totalCount: number,
  topAttendees: string[]
): Promise<DiscordSendResult> {
  const highlights =
    topAttendees.length > 0
      ? `🏆 Early Supporters: ${topAttendees.slice(0, 5).join(', ')}`
      : '';
  const message = [
    '📊 **SODACRAFTTAMIL LIVESTREAM ATTENDANCE SUMMARY**',
    '',
    `Stream: **${stream.title}**`,
    `📺 Replay: ${stream.youtubeUrl}`,
    `✅ Total Attendance Recorded: **${totalCount}**`,
    highlights,
  ]
    .filter(Boolean)
    .join('\n');

  return sendDiscordDm(message);
}
