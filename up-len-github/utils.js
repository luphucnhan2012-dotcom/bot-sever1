// Các hàm dùng chung
const { PermissionFlagsBits } = require('discord.js');
const config = require('./config');
const storage = require('./storage');

function isAdmin(member) {
  return Boolean(member && member.permissions && member.permissions.has(PermissionFlagsBits.Administrator));
}

function isChannelExempt(channel, exemptIds = []) {
  if (!channel || !exemptIds.length) return false;
  if (exemptIds.includes(channel.id)) return true;
  if (typeof channel.isThread === 'function' && channel.isThread() && exemptIds.includes(channel.parentId)) {
    return true;
  }
  return false;
}

/** Người được tin tưởng: chủ server, chính bot, whitelist trong config hoặc thêm bằng lệnh */
function isTrusted(guild, userId) {
  if (!userId) return false;
  if (guild && guild.ownerId === userId) return true;
  if (guild && guild.client.user && guild.client.user.id === userId) return true;
  if ((config.whitelistUserIds || []).includes(userId)) return true;
  const extra = storage.get('whitelist', []);
  return extra.includes(userId);
}

/** Gửi thông báo vào kênh rồi tự xóa sau một lúc */
async function sendTempNotice(channel, content, userId, deleteAfterMs = 15_000) {
  if (!channel || typeof channel.send !== 'function') return null;
  const sent = await channel
    .send({ content, allowedMentions: { users: userId ? [userId] : [] } })
    .catch(() => null);
  if (sent && deleteAfterMs > 0) {
    setTimeout(() => sent.delete().catch(() => {}), deleteAfterMs);
  }
  return sent;
}

function formatDuration(ms) {
  if (ms >= 24 * 60 * 60 * 1000) return `${Math.round(ms / (24 * 60 * 60 * 1000))} ngày`;
  if (ms >= 60 * 60 * 1000) return `${Math.round(ms / (60 * 60 * 1000))} tiếng`;
  if (ms >= 60 * 1000) return `${Math.round(ms / (60 * 1000))} phút`;
  return `${Math.round(ms / 1000)} giây`;
}

module.exports = { isAdmin, isChannelExempt, isTrusted, sendTempNotice, formatDuration };
