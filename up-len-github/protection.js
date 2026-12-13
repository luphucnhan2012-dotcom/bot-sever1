// Chống spam, chống link lừa đảo / link mời, chống tag hàng loạt, chống raid, khóa server
const { ChannelType, PermissionFlagsBits } = require('discord.js');
const config = require('./config');
const storage = require('./storage');
const logger = require('./logger');
const moderation = require('./moderation');
const { isAdmin, isChannelExempt, isTrusted, sendTempNotice, formatDuration } = require('./utils');

// ======================= CHỐNG SPAM =======================
const userMessages = new Map(); // guildId:userId -> [{ at, id, channelId, content }]

const INVITE_REGEX = /(?:discord(?:app)?\.com\/invite|discord\.gg|dsc\.gg|discord\.me|discord\.io|invite\.gg)\/([a-z0-9-]+)/gi;
const URL_REGEX = /https?:\/\/([^\s/<>"'`]+)/gi;
const EVERYONE_REGEX = /@(everyone|here)\b/i;

const SAFE_DOMAINS = [
  'discord.com', 'discord.gg', 'discord.gift', 'discordapp.com', 'discordapp.net', 'discord.media',
  'discordstatus.com', 'steampowered.com', 'steamcommunity.com', 'tenor.com', 'giphy.com',
  'youtube.com', 'youtu.be', 'facebook.com', 'fb.com', 'fb.watch', 'tiktok.com', 'google.com',
  'instagram.com', 'twitter.com', 'x.com', 'twitch.tv', 'spotify.com', 'imgur.com', 'github.com',
  'roblox.com', 'epicgames.com', 'riotgames.com', 'garena.vn', 'zalo.me', 'shopee.vn',
];
const SUSPICIOUS_HOST = /(d[il1|!]?[s5$]c[o0]r[dcl]|dlscord|disc0rd|dicsord|discrod|disocrd|nitro|stea[mn]|stearn|steamcommun|gift|airdrop|robux|free-?skin|claim|giveaway)/i;
const SCAM_PHRASE = /(free|miễn phí|tặng|nhận).{0,25}(nitro|robux|skin|steam)/i;

function getHosts(content) {
  const hosts = [];
  let m;
  URL_REGEX.lastIndex = 0;
  while ((m = URL_REGEX.exec(content)) !== null) {
    hosts.push(m[1].toLowerCase().replace(/^www\./, '').split(':')[0]);
  }
  return hosts;
}

function isSafeHost(host) {
  return SAFE_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
}

function isScam(content) {
  const hosts = getHosts(content);
  if (!hosts.length) return false;
  if (hosts.some((h) => !isSafeHost(h) && SUSPICIOUS_HOST.test(h))) return true;
  if (SCAM_PHRASE.test(content) && hosts.some((h) => !isSafeHost(h))) return true;
  return false;
}

function getInviteCodes(content) {
  const codes = [];
  let m;
  INVITE_REGEX.lastIndex = 0;
  while ((m = INVITE_REGEX.exec(content)) !== null) codes.push(m[1]);
  return codes;
}

async function hasForeignInvite(message) {
  const codes = getInviteCodes(message.content);
  for (const code of codes) {
    const invite = await message.client.fetchInvite(code).catch(() => null);
    // Link mời không hợp lệ hoặc của server khác -> chặn
    if (!invite || !invite.guild || invite.guild.id !== message.guildId) return true;
  }
  return false;
}

async function timeoutMember(member, ms, reason) {
  try {
    await member.timeout(ms, reason);
    return `Mute ${formatDuration(ms)}`;
  } catch (err) {
    return `Không mute được: ${err.message}`;
  }
}

async function punishSpam(message, member, reason, ms, extraDeleteIds = []) {
  // Xóa tin hiện tại + các tin spam trước đó
  await message.delete().catch(() => {});
  if (extraDeleteIds.length) {
    const byChannel = new Map();
    for (const item of extraDeleteIds) {
      if (item.id === message.id) continue;
      if (!byChannel.has(item.channelId)) byChannel.set(item.channelId, []);
      byChannel.get(item.channelId).push(item.id);
    }
    for (const [channelId, ids] of byChannel) {
      const ch = message.guild.channels.cache.get(channelId);
      if (ch && typeof ch.bulkDelete === 'function') {
        await ch.bulkDelete(ids, true).catch(() => {});
      }
    }
  }

  const result = await timeoutMember(member, ms, reason);
  await sendTempNotice(
    message.channel,
    `🚫 <@${member.id}> đã bị **mute ${formatDuration(ms)}** vì ${reason}.`,
    member.id,
    config.moderation.noticeDeleteAfterMs
  );
  await logger.log('warn', '🛡️ Chống spam', `<@${member.id}> (${member.user.tag}) tại <#${message.channelId}>`, {
    fields: [
      { name: 'Lý do', value: reason, inline: true },
      { name: 'Xử lý', value: result, inline: true },
      { name: 'Nội dung', value: (message.content || '*(không có chữ)*').slice(0, 1000) },
    ],
  });
}

/**
 * Kiểm tra spam. Trả về true nếu tin nhắn đã bị xử lý.
 * @param {import('discord.js').Message} message
 * @param {{ isEdit?: boolean }} [opts]
 */
async function handleMessage(message, opts = {}) {
  const cfg = config.antiSpam;
  if (!cfg || !cfg.enabled) return false;
  if (!message.inGuild() || !message.author || message.author.bot || message.system) return false;
  if (isChannelExempt(message.channel, cfg.exemptChannelIds)) return false;

  const member =
    message.member || (await message.guild.members.fetch(message.author.id).catch(() => null));
  if (!member) return false;
  if (cfg.ignoreAdmins && isAdmin(member)) return false;

  const content = message.content || '';

  // 1. Link lừa đảo
  if (cfg.blockScamLinks && isScam(content)) {
    await punishSpam(message, member, 'gửi link lừa đảo', cfg.scamTimeoutMs);
    return true;
  }

  // 2. Tag @everyone / @here khi không có quyền
  if (
    cfg.blockEveryone &&
    EVERYONE_REGEX.test(content) &&
    !member.permissionsIn(message.channel).has(PermissionFlagsBits.MentionEveryone)
  ) {
    await punishSpam(message, member, 'tag @everyone/@here khi không có quyền', cfg.spamTimeoutMs);
    return true;
  }

  // 3. Tag hàng loạt
  const mentionCount = message.mentions.users.size + message.mentions.roles.size;
  if (cfg.maxMentions > 0 && mentionCount >= cfg.maxMentions) {
    await punishSpam(message, member, `tag hàng loạt (${mentionCount} lượt tag)`, cfg.spamTimeoutMs);
    return true;
  }

  // 4. Link mời server khác -> dùng thang phạt tăng dần
  if (cfg.blockInvites && (await hasForeignInvite(message))) {
    await message.delete().catch(() => {});
    const { count, result } = await moderation.punishLadder(member, message.channel, 'gửi link mời server khác');
    await logger.log('warn', '🔗 Chặn link mời server khác', `<@${member.id}> (${member.user.tag}) tại <#${message.channelId}>`, {
      fields: [
        { name: 'Lần vi phạm', value: String(count), inline: true },
        { name: 'Xử lý', value: result, inline: true },
        { name: 'Nội dung', value: content.slice(0, 1000) },
      ],
    });
    return true;
  }

  if (opts.isEdit) return false;

  // 5. Gửi tin quá nhanh / lặp lại nội dung
  const key = `${message.guildId}:${member.id}`;
  const now = Date.now();
  const keepMs = Math.max(cfg.intervalMs, cfg.duplicateIntervalMs);
  const history = (userMessages.get(key) || []).filter((m) => now - m.at < keepMs);
  const normalized = moderation.normalizeText(content);
  history.push({ at: now, id: message.id, channelId: message.channelId, content: normalized });
  userMessages.set(key, history);

  const recent = history.filter((m) => now - m.at < cfg.intervalMs);
  if (cfg.maxMessages > 0 && recent.length > cfg.maxMessages) {
    userMessages.delete(key);
    await punishSpam(message, member, `gửi tin quá nhanh (${recent.length} tin trong ${cfg.intervalMs / 1000} giây)`, cfg.spamTimeoutMs, recent);
    return true;
  }

  if (normalized && cfg.maxDuplicates > 0) {
    const dups = history.filter((m) => m.content === normalized && now - m.at < cfg.duplicateIntervalMs);
    if (dups.length >= cfg.maxDuplicates) {
      userMessages.delete(key);
      await punishSpam(message, member, `spam lặp lại cùng 1 nội dung (${dups.length} lần)`, cfg.spamTimeoutMs, dups);
      return true;
    }
  }

  return false;
}

// Dọn bộ nhớ định kỳ
setInterval(() => {
  const now = Date.now();
  const keepMs = Math.max(config.antiSpam.intervalMs, config.antiSpam.duplicateIntervalMs);
  for (const [key, list] of userMessages) {
    const filtered = list.filter((m) => now - m.at < keepMs);
    if (filtered.length) userMessages.set(key, filtered);
    else userMessages.delete(key);
  }
}, 60_000).unref();

// ======================= CHỐNG RAID =======================
const recentJoins = new Map(); // guildId -> [{ at, id }]
const raidUntil = new Map(); // guildId -> timestamp

function isRaidActive(guildId) {
  return (raidUntil.get(guildId) || 0) > Date.now();
}

function getRaidRemainingMs(guildId) {
  return Math.max(0, (raidUntil.get(guildId) || 0) - Date.now());
}

async function setRaidMode(guild, enable, durationMs, reason) {
  if (enable) {
    raidUntil.set(guild.id, Date.now() + durationMs);
    await logger.log(
      'danger',
      '🚨 BẬT CHẾ ĐỘ CHỐNG RAID',
      `${reason}\nTrong **${formatDuration(durationMs)}** tới, ai vào server sẽ bị kick.\nTắt sớm bằng lệnh \`/raidmode tat\`.`,
      { content: `<@${guild.ownerId}>`, pingUserIds: [guild.ownerId] }
    );
  } else {
    raidUntil.delete(guild.id);
    await logger.log('success', '✅ Đã tắt chế độ chống raid', reason);
  }
}

async function kickJoiner(member, reason) {
  await member
    .send(`Bạn đã bị kick khỏi **${member.guild.name}**: ${reason}. Vui lòng thử lại sau.`)
    .catch(() => {});
  return member.kick(reason).then(() => true).catch(() => false);
}

/** Kiểm tra người mới vào. Trả về true nếu đã kick. */
async function handleJoin(member) {
  const cfg = config.antiRaid;
  if (!cfg || !cfg.enabled) return false;
  if (member.user.bot) return false; // bot do anti-nuke xử lý
  if (isTrusted(member.guild, member.id)) return false;

  const guildId = member.guild.id;
  const now = Date.now();
  const joins = (recentJoins.get(guildId) || []).filter((j) => now - j.at < cfg.joinIntervalMs);
  joins.push({ at: now, id: member.id });
  recentJoins.set(guildId, joins);

  if (!isRaidActive(guildId) && joins.length >= cfg.joinThreshold) {
    await setRaidMode(
      member.guild,
      true,
      cfg.raidModeDurationMs,
      `Phát hiện **${joins.length}** người vào server trong **${cfg.joinIntervalMs / 1000} giây**.`
    );
    // Kick luôn những acc vừa tràn vào
    for (const j of joins) {
      if (j.id === member.id) continue;
      const m = member.guild.members.cache.get(j.id);
      if (m && !isTrusted(member.guild, m.id)) await kickJoiner(m, 'Server đang bị raid');
    }
  }

  if (isRaidActive(guildId)) {
    const ok = await kickJoiner(member, 'Server đang bật chế độ chống raid');
    await logger.log('warn', '🛡️ Chống raid: đã kick', `<@${member.id}> (${member.user.tag}) - ${ok ? 'đã kick' : 'kick thất bại'}`);
    return true;
  }

  if (cfg.minAccountAgeDays > 0) {
    const ageMs = now - member.user.createdTimestamp;
    if (ageMs < cfg.minAccountAgeDays * 24 * 60 * 60 * 1000) {
      const ok = await kickJoiner(member, `Tài khoản mới tạo chưa đủ ${cfg.minAccountAgeDays} ngày`);
      await logger.log(
        'warn',
        '🛡️ Chặn tài khoản mới tạo',
        `<@${member.id}> (${member.user.tag}) - tài khoản tạo <t:${Math.floor(member.user.createdTimestamp / 1000)}:R> - ${ok ? 'đã kick' : 'kick thất bại'}`
      );
      return true;
    }
  }

  return false;
}

// ======================= KHÓA SERVER (LOCKDOWN) =======================
const LOCKABLE_TYPES = [
  ChannelType.GuildText,
  ChannelType.GuildAnnouncement,
  ChannelType.GuildForum,
  ChannelType.GuildVoice,
  ChannelType.GuildStageVoice,
];

async function setLockdown(guild, enable, reason) {
  const everyone = guild.roles.everyone;
  const stored = storage.get('lockdown', {});

  if (enable) {
    const locked = [];
    for (const ch of guild.channels.cache.values()) {
      if (!LOCKABLE_TYPES.includes(ch.type)) continue;
      const ow = ch.permissionOverwrites.cache.get(everyone.id);
      if (ow && ow.deny.has(PermissionFlagsBits.SendMessages)) continue;
      try {
        await ch.permissionOverwrites.edit(everyone, { SendMessages: false }, { reason });
        locked.push(ch.id);
      } catch {
        // bỏ qua kênh không có quyền
      }
    }
    stored[guild.id] = [...new Set([...(stored[guild.id] || []), ...locked])];
    storage.set('lockdown', stored);
    await logger.log('danger', '🔒 ĐÃ KHÓA SERVER', `${reason}\nĐã khóa chat **${locked.length}** kênh.`);
    return locked.length;
  }

  const ids = stored[guild.id] || [];
  let count = 0;
  for (const id of ids) {
    const ch = guild.channels.cache.get(id);
    if (!ch) continue;
    try {
      await ch.permissionOverwrites.edit(everyone, { SendMessages: null }, { reason });
      count++;
    } catch {
      // bỏ qua
    }
  }
  delete stored[guild.id];
  storage.set('lockdown', stored);
  await logger.log('success', '🔓 Đã mở khóa server', `${reason}\nĐã mở chat **${count}** kênh.`);
  return count;
}

module.exports = {
  handleMessage,
  handleJoin,
  isRaidActive,
  getRaidRemainingMs,
  setRaidMode,
  setLockdown,
  isScam,
  getInviteCodes,
};
