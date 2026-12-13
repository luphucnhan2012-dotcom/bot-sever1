// Theo dõi hoạt động (Chat & Treo Voice) + Xuất Thẻ Căn Cước Chiến Binh (/hoso, /profile)
const { EmbedBuilder } = require('discord.js');
const config = require('./config');
const storage = require('./storage');
const moderation = require('./moderation');
const vip = require('./vip');

const RANKS = [
  { minLevel: 1, title: '🪖 Tân Binh' },
  { minLevel: 5, title: '⚔️ Chiến Binh' },
  { minLevel: 12, title: '🛡️ Dũng Sĩ Thép' },
  { minLevel: 22, title: '🔥 Hào Kiệt Chiến Trường' },
  { minLevel: 35, title: '🦅 Thống Lĩnh Quân Đoàn' },
  { minLevel: 50, title: '👑 Chiến Thần Bất Bại' },
];

const chatXpCooldown = new Map(); // guildId:userId -> timestamp
const activeVoice = new Map(); // guildId:userId -> joinedTimestamp

function getStats(guildId, userId) {
  const all = storage.get('memberStats', {});
  if (!all[guildId]) all[guildId] = {};
  if (!all[guildId][userId]) {
    all[guildId][userId] = { messages: 0, voiceMinutes: 0, xp: 0 };
  }
  return all[guildId][userId];
}

function saveStats() {
  storage.scheduleSave();
}

/** Tính Cấp độ & Danh hiệu từ XP */
function calcLevel(xp) {
  // Công thức lên cấp mượt: Level = floor(sqrt(xp / 25)) + 1
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / 25)) + 1;
  const currentLevelXp = Math.pow(level - 1, 2) * 25;
  const nextLevelXp = Math.pow(level, 2) * 25;
  let rankTitle = RANKS[0].title;
  for (const r of RANKS) {
    if (level >= r.minLevel) rankTitle = r.title;
  }
  return {
    level,
    rankTitle,
    progressXp: xp - currentLevelXp,
    neededXp: Math.max(1, nextLevelXp - currentLevelXp),
  };
}

function makeBar(current, total, size = 10) {
  const ratio = Math.max(0, Math.min(1, total > 0 ? current / total : 0));
  const filled = Math.round(ratio * size);
  return `${'█'.repeat(filled)}${'░'.repeat(size - filled)} ${Math.round(ratio * 100)}%`;
}

/** Ghi nhận tin nhắn chat */
function onMessage(message) {
  if (!message.inGuild() || !message.author || message.author.bot || message.system) return;
  const stats = getStats(message.guildId, message.author.id);
  stats.messages += 1;

  const key = `${message.guildId}:${message.author.id}`;
  const now = Date.now();
  if (now - (chatXpCooldown.get(key) || 0) >= 15_000) {
    chatXpCooldown.set(key, now);
    stats.xp += 8;
  }
  saveStats();
}

/** Ghi nhận thời gian ngồi phòng Voice */
function onVoiceStateUpdate(oldState, newState) {
  const member = newState.member || oldState.member;
  if (!member || member.user?.bot) return;

  const guildId = member.guild.id;
  const key = `${guildId}:${member.id}`;
  const wasInVoice = Boolean(oldState.channelId && oldState.channelId !== member.guild.afkChannelId);
  const isInVoice = Boolean(newState.channelId && newState.channelId !== member.guild.afkChannelId);

  if (!wasInVoice && isInVoice) {
    activeVoice.set(key, Date.now());
  } else if (wasInVoice && !isInVoice) {
    flushVoiceKey(guildId, member.id);
    activeVoice.delete(key);
  }
}

function flushVoiceKey(guildId, userId) {
  const key = `${guildId}:${userId}`;
  const start = activeVoice.get(key);
  if (!start) return;
  const now = Date.now();
  const minutes = Math.floor((now - start) / 60_000);
  if (minutes > 0) {
    const stats = getStats(guildId, userId);
    stats.voiceMinutes += minutes;
    stats.xp += minutes * 4;
    activeVoice.set(key, start + minutes * 60_000);
    saveStats();
  }
}

/** Quét các thành viên đang ngồi sẵn trong Voice khi bot vừa bật */
function initVoiceTracking(client) {
  for (const guild of client.guilds.cache.values()) {
    for (const vs of guild.voiceStates.cache.values()) {
      if (vs.channelId && vs.channelId !== guild.afkChannelId && vs.member && !vs.member.user.bot) {
        activeVoice.set(`${guild.id}:${vs.id}`, Date.now());
      }
    }
  }
  // Cộng điểm voice mỗi 2 phút cho những người đang ngồi liên tục
  setInterval(() => {
    for (const key of activeVoice.keys()) {
      const [gId, uId] = key.split(':');
      flushVoiceKey(gId, uId);
    }
  }, 2 * 60_000).unref();
}

function formatVoiceTime(totalMinutes) {
  if (totalMinutes < 60) return `${totalMinutes} phút`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m > 0 ? `${h} giờ ${m} phút` : `${h} giờ`;
}

/** Tạo Embed Thẻ Căn Cước Chiến Binh */
function buildProfileEmbed(member) {
  flushVoiceKey(member.guild.id, member.id);
  const stats = getStats(member.guild.id, member.id);
  const lv = calcLevel(stats.xp);

  const vipIdx = vip.getHighestVipIndex([...member.roles.cache.keys()]);
  const isOwner = member.guild.ownerId === member.id;
  let statusBadge = '⚔️ Chiến Binh Thường';
  let cardColor = 0x3498db;

  if (isOwner) {
    statusBadge = '👑 SÁNG LẬP & TỐI CAO';
    cardColor = 0xff0055;
  } else if (vipIdx >= 7) {
    statusBadge = `💎 THƯỢNG ĐẾ ${config.vipRoles[vipIdx].name} (<@&${config.vipRoles[vipIdx].id}>)`;
    cardColor = 0xf1c40f;
  } else if (vipIdx >= 4) {
    statusBadge = `👑 ĐẠI GIA ${config.vipRoles[vipIdx].name} (<@&${config.vipRoles[vipIdx].id}>)`;
    cardColor = 0xe67e22;
  } else if (vipIdx >= 0) {
    statusBadge = `🌟 NHÀ TÀI TRỢ ${config.vipRoles[vipIdx].name} (<@&${config.vipRoles[vipIdx].id}>)`;
    cardColor = 0x2ecc71;
  }

  // Nếu có màu role nổi bật thì ưu tiên màu role của họ
  if (member.displayColor && member.displayColor !== 0) {
    cardColor = member.displayColor;
  }

  // Kiểm tra role riêng Đại Gia & lời chào riêng
  const perks = storage.get('vipPerks', {});
  const userPerk = perks[member.guild.id] && perks[member.guild.id][member.id];
  const customRoleLine =
    userPerk && userPerk.roleId && member.guild.roles.cache.has(userPerk.roleId)
      ? `\n🎖️ **Danh hiệu riêng:** <@&${userPerk.roleId}>`
      : '';
  const greetingLine =
    userPerk && userPerk.greeting ? `\n📣 **Khẩu hiệu xuất hiện:** *"${userPerk.greeting}"*` : '';

  const viol = moderation.getViolationRecord(member.guild.id, member.id);
  const discipline =
    viol.count === 0 ? '🟢 Trong sạch (0 vi phạm)' : `🟡 ${viol.count} lần nhắc nhở/vi phạm`;

  // Xếp hạng hoạt động trong server
  const allGuildStats = Object.entries(storage.get('memberStats', {})[member.guild.id] || {});
  allGuildStats.sort((a, b) => (b[1].xp || 0) - (a[1].xp || 0));
  const topPos = allGuildStats.findIndex(([id]) => id === member.id);
  const rankPosText = topPos >= 0 ? `#${topPos + 1} toàn server` : 'Chưa xếp hạng';

  const joinedTs = member.joinedTimestamp ? Math.floor(member.joinedTimestamp / 1000) : null;
  const createdTs = Math.floor(member.user.createdTimestamp / 1000);

  return new EmbedBuilder()
    .setColor(cardColor)
    .setAuthor({
      name: `🪪 THẺ CĂN CƯỚC CHIẾN BINH • ${member.guild.name.toUpperCase()}`,
      iconURL: member.guild.iconURL({ size: 128 }) || undefined,
    })
    .setTitle(`${member.displayName} (${member.user.username})`)
    .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
    .setDescription(
      `**Thân phận:** ${statusBadge}${customRoleLine}${greetingLine}\n` +
        `**Quân hàm:** ${lv.rankTitle} • **Cấp ${lv.level}** (${rankPosText})\n` +
        `**Tiến trình cấp:** \`${makeBar(lv.progressXp, lv.neededXp)}\` *(${lv.progressXp}/${lv.neededXp} XP)*`
    )
    .addFields(
      { name: '💬 Tin nhắn đã chat', value: `**${stats.messages.toLocaleString('vi-VN')}** tin`, inline: true },
      { name: '🎙️ Giờ đàm đạo Voice', value: `**${formatVoiceTime(stats.voiceMinutes)}**`, inline: true },
      { name: '⚖️ Hồ sơ kỷ luật', value: discipline, inline: true },
      {
        name: '📅 Gia nhập Quân đoàn',
        value: joinedTs ? `<t:${joinedTs}:D> (<t:${joinedTs}:R>)` : 'Không rõ',
        inline: true,
      },
      {
        name: '🆔 Ngày tạo Discord',
        value: `<t:${createdTs}:D>`,
        inline: true,
      }
    )
    .setFooter({ text: `${config.brandName} • Mã định danh: ${member.id}` })
    .setTimestamp();
}

module.exports = {
  onMessage,
  onVoiceStateUpdate,
  initVoiceTracking,
  buildProfileEmbed,
  getStats,
};
