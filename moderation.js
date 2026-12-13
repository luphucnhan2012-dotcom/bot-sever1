// Lọc từ cấm + hệ thống cảnh cáo tăng dần
const config = require('./config');
const baseBadWords = require('./badwords');
const storage = require('./storage');
const logger = require('./logger');
const { isAdmin, isChannelExempt, sendTempNotice } = require('./utils');

const DAY_MS = 24 * 60 * 60 * 1000;

function normalizeText(text) {
  return String(text || '').normalize('NFC').toLowerCase().trim();
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

let badWordRegex = null;

/** Tạo lại bộ lọc từ danh sách gốc + từ thêm - từ đã xóa */
function rebuild() {
  const removed = new Set(storage.get('removedWords', []).map(normalizeText));
  const words = new Set();
  for (const w of [...baseBadWords, ...storage.get('customWords', [])]) {
    const n = normalizeText(w);
    if (n && !removed.has(n)) words.add(n);
  }

  if (words.size === 0) {
    badWordRegex = null;
    return 0;
  }

  const patterns = [...words]
    .sort((a, b) => b.length - a.length)
    .map((w) => escapeRegex(w).replace(/\s+/g, '\\s+'));

  // So khớp nguyên từ: trước/sau từ cấm không được là chữ cái hoặc số
  badWordRegex = new RegExp(`(?<![\\p{L}\\p{N}])(?:${patterns.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
  return words.size;
}

/** Trả về từ cấm tìm thấy trong nội dung, hoặc null */
function findBadWord(text) {
  if (!badWordRegex) rebuild();
  if (!badWordRegex) return null;
  const match = normalizeText(text).match(badWordRegex);
  return match ? match[0] : null;
}

// ---------------- Số lần vi phạm (có tự giảm theo thời gian) ----------------
function getViolationRecord(guildId, userId) {
  const all = storage.get('violations', {});
  const record = all[guildId] && all[guildId][userId];
  if (!record) return { count: 0, lastAt: 0 };

  const decayMs = (config.moderation.decayDays || 0) * DAY_MS;
  if (decayMs > 0 && record.count > 0) {
    const steps = Math.floor((Date.now() - record.lastAt) / decayMs);
    if (steps > 0) {
      record.count = Math.max(0, record.count - steps);
      record.lastAt += steps * decayMs;
      storage.scheduleSave();
    }
  }
  return record;
}

function addViolation(guildId, userId) {
  const all = storage.get('violations', {});
  if (!all[guildId]) all[guildId] = {};
  const record = getViolationRecord(guildId, userId);
  record.count += 1;
  record.lastAt = Date.now();
  all[guildId][userId] = record;
  storage.set('violations', all);
  return record.count;
}

function resetViolations(guildId, userId) {
  const all = storage.get('violations', {});
  if (all[guildId] && all[guildId][userId]) {
    delete all[guildId][userId];
    storage.set('violations', all);
    return true;
  }
  return false;
}

/**
 * Áp dụng hình phạt tăng dần (nhắc nhở -> 1 phút -> 1 tiếng -> 24h).
 * Dùng chung cho từ cấm và link mời server khác.
 */
async function punishLadder(member, channel, reasonText) {
  const mod = config.moderation;
  const count = addViolation(member.guild.id, member.id);
  const step = mod.punishments[Math.min(count, mod.punishments.length) - 1];
  let notice;
  let result;

  if (step.timeoutMs > 0) {
    try {
      await member.timeout(step.timeoutMs, `${reasonText} - vi phạm lần ${count}`);
      notice = `🔇 <@${member.id}> vi phạm lần **${count}** (${reasonText}): tin nhắn đã bị xóa và bị **mute ${step.label}**.`;
      result = `Mute ${step.label}`;
    } catch (err) {
      notice = `⚠️ <@${member.id}> vi phạm lần **${count}** (${reasonText}): tin nhắn đã bị xóa.`;
      result = `Không mute được (thiếu quyền): ${err.message}`;
    }
  } else {
    notice = `⚠️ <@${member.id}> vui lòng không ${reasonText}! Tin nhắn đã bị xóa. Lần sau sẽ bị **mute**.`;
    result = 'Nhắc nhở';
  }

  await sendTempNotice(channel, notice, member.id, mod.noticeDeleteAfterMs);
  return { count, result };
}

/** Kiểm tra tin nhắn có từ cấm. Trả về true nếu đã xử lý. */
async function handleMessage(message) {
  const mod = config.moderation;
  if (!mod || !mod.enabled) return false;
  if (!message.inGuild() || !message.author || message.author.bot || message.system) return false;
  if (isChannelExempt(message.channel, mod.exemptChannelIds)) return false;

  const word = findBadWord(message.content);
  if (!word) return false;

  const member =
    message.member || (await message.guild.members.fetch(message.author.id).catch(() => null));
  if (!member) return false;
  if (mod.ignoreAdmins && isAdmin(member)) return false;

  await message.delete().catch(() => {});
  const { count, result } = await punishLadder(member, message.channel, 'dùng từ ngữ thô tục');

  await logger.log('warn', '🤬 Phát hiện từ cấm', `<@${member.id}> (${member.user.tag}) tại <#${message.channelId}>`, {
    fields: [
      { name: 'Từ vi phạm', value: `||${word}||`, inline: true },
      { name: 'Lần vi phạm', value: String(count), inline: true },
      { name: 'Xử lý', value: result, inline: true },
      { name: 'Nội dung', value: `||${message.content.slice(0, 1000)}||` },
    ],
  });
  return true;
}

// ---------------- Quản lý từ cấm bằng lệnh ----------------
function addWord(word) {
  const w = normalizeText(word);
  if (!w) return false;
  const custom = storage.get('customWords', []);
  const removed = storage.get('removedWords', []);
  const removedIndex = removed.indexOf(w);
  if (removedIndex !== -1) {
    removed.splice(removedIndex, 1);
    storage.set('removedWords', removed);
  }
  if (!custom.includes(w) && !baseBadWords.map(normalizeText).includes(w)) {
    custom.push(w);
    storage.set('customWords', custom);
  }
  rebuild();
  return true;
}

function removeWord(word) {
  const w = normalizeText(word);
  if (!w) return false;
  let changed = false;
  const custom = storage.get('customWords', []);
  const idx = custom.indexOf(w);
  if (idx !== -1) {
    custom.splice(idx, 1);
    storage.set('customWords', custom);
    changed = true;
  }
  if (baseBadWords.map(normalizeText).includes(w)) {
    const removed = storage.get('removedWords', []);
    if (!removed.includes(w)) {
      removed.push(w);
      storage.set('removedWords', removed);
    }
    changed = true;
  }
  rebuild();
  return changed;
}

function listChanges() {
  return {
    added: storage.get('customWords', []),
    removed: storage.get('removedWords', []),
    total: rebuild(),
  };
}

module.exports = {
  rebuild,
  findBadWord,
  handleMessage,
  punishLadder,
  getViolationRecord,
  resetViolations,
  addWord,
  removeWord,
  listChanges,
  normalizeText,
};
