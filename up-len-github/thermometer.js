// "Nhiệt Kế Hóng Biến" — Đo tốc độ phím chiến ở Room Chat War và hú cả server vào xem!
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  PermissionFlagsBits,
} = require('discord.js');
const config = require('./config');
const storage = require('./storage');
const logger = require('./logger');

const warEvents = new Map(); // guildId -> [{ at, userId }]
const lastAlert = new Map(); // guildId -> { at, level } ('hot' | 'volcano')

function getAnnounceChannelId(guild) {
  const saved = storage.get('warAnnounceChannels', {})[guild.id];
  if (saved) return saved;
  if (config.warThermometer.announceChannelId) return config.warThermometer.announceChannelId;

  // Tự động chọn kênh sảnh chat chung hợp lý nếu Admin chưa chỉ định
  if (guild.systemChannelId && guild.systemChannelId !== config.warThermometer.warChannelId) {
    return guild.systemChannelId;
  }
  const fallback = guild.channels.cache.find(
    (c) =>
      c.type === ChannelType.GuildText &&
      c.id !== config.warThermometer.warChannelId &&
      c.id !== config.logChannelId &&
      c.id !== process.env.CHANNEL_ID &&
      /(chat|chung|sanh|general|lobby|giao-luu)/i.test(c.name) &&
      c
        .permissionsFor(guild.roles.everyone)
        ?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])
  );
  return fallback ? fallback.id : null;
}

function setAnnounceChannelId(guildId, channelId) {
  const map = storage.get('warAnnounceChannels', {});
  map[guildId] = channelId;
  storage.set('warAnnounceChannels', map);
}

/** Trạng thái nhiệt độ hiện tại của Room Chat War */
function getCurrentHeat(guildId) {
  const cfg = config.warThermometer;
  const now = Date.now();
  const list = (warEvents.get(guildId) || []).filter((e) => now - e.at < cfg.windowMs);
  warEvents.set(guildId, list);

  const countsByUser = new Map();
  for (const e of list) {
    countsByUser.set(e.userId, (countsByUser.get(e.userId) || 0) + 1);
  }
  const topUsers = [...countsByUser.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([uId]) => uId);

  let status = '💤 Êm ả';
  if (list.length >= cfg.volcanoMessages && countsByUser.size >= cfg.minParticipants) {
    status = '🌋 ĐẠI CHIẾN BÙNG NỔ';
  } else if (list.length >= cfg.hotMessages && countsByUser.size >= cfg.minParticipants) {
    status = '🔥 Đang Nóng Rực';
  } else if (list.length >= 6) {
    status = '♨️ Đang Ấm Dần';
  }

  return {
    msgPerMin: list.length,
    participants: countsByUser.size,
    topUsers,
    status,
  };
}

async function broadcastHeatAlert(guild, level, heat) {
  const targetChannelId = getAnnounceChannelId(guild);
  if (!targetChannelId) return false;

  const targetChannel = await guild.channels.fetch(targetChannelId).catch(() => null);
  if (!targetChannel || !targetChannel.isTextBased()) return false;

  const warChannelId = config.warThermometer.warChannelId;
  const isVolcano = level === 'volcano';
  const fighters = heat.topUsers.length
    ? heat.topUsers.map((id) => `<@${id}>`).join(' ⚔️ ')
    : 'Nhiều cao thủ';

  const embed = new EmbedBuilder()
    .setColor(isVolcano ? 0xff0000 : 0xff6b00)
    .setAuthor({ name: `🌡️ NHIỆT KẾ HÓNG BIẾN • ${config.brandName}` })
    .setTitle(
      isVolcano
        ? '🌋 BÁO ĐỘNG ĐỎ: ĐẠI CHIẾN PHÍM ĐANG NỔ TUNG ROOM WAR!'
        : '🔥 BÁO ĐỘNG ĐỘ NÓNG: ROOM CHAT WAR ĐANG CĂNG CỰC!'
    )
    .setDescription(
      [
        `Tốc độ khẩu chiến tại <#${warChannelId}> vừa vọt lên **${heat.msgPerMin} tin nhắn/phút**!`,
        `🥊 **Tâm điểm giao tranh:** ${fighters}`,
        '',
        isVolcano
          ? '*Khói lửa mù mịt không ai nhường ai! Anh em lấy bỏng ngô vào hóng biến gấp!*'
          : '*Không khí đang nóng lên từng giây, anh em rảnh tay ghé vào xem kèo ngay!*',
      ].join('\n')
    )
    .setFooter({ text: `Số người đang tham chiến: ${heat.participants} người` })
    .setTimestamp();

  const jumpUrl = `https://discord.com/channels/${guild.id}/${warChannelId}`;
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setLabel('🔥 Lao Vào Hóng Biến Ngay')
      .setStyle(ButtonStyle.Link)
      .setURL(jumpUrl)
  );

  await targetChannel
    .send({
      embeds: [embed],
      components: [row],
      allowedMentions: { parse: [] },
    })
    .catch(() => {});

  await logger.log(
    'info',
    '🌡️ Nhiệt kế Room War phát báo động',
    `Mức **${level.toUpperCase()}** (${heat.msgPerMin} tin/phút, ${heat.participants} người) -> Đã báo tại <#${targetChannel.id}>.`
  );
  return true;
}

/** Gọi mỗi khi có tin nhắn mới trong server */
async function onMessage(message) {
  const cfg = config.warThermometer;
  if (!cfg || !cfg.enabled) return;
  if (!message.inGuild() || !message.author || message.author.bot || message.system) return;
  if (message.channelId !== cfg.warChannelId) return;

  const now = Date.now();
  const list = (warEvents.get(message.guildId) || []).filter((e) => now - e.at < cfg.windowMs);
  list.push({ at: now, userId: message.author.id });
  warEvents.set(message.guildId, list);

  const heat = getCurrentHeat(message.guildId);
  if (heat.participants < cfg.minParticipants) return;

  let desiredLevel = null;
  if (heat.msgPerMin >= cfg.volcanoMessages) desiredLevel = 'volcano';
  else if (heat.msgPerMin >= cfg.hotMessages) desiredLevel = 'hot';
  if (!desiredLevel) return;

  const prev = lastAlert.get(message.guildId);
  const inCooldown = prev && now - prev.at < cfg.cooldownMs;

  // Nếu đang trong thời gian hồi 15 phút: chỉ báo tiếp nếu leo thang từ 'hot' lên 'volcano'
  if (inCooldown && !(prev.level === 'hot' && desiredLevel === 'volcano')) {
    return;
  }

  lastAlert.set(message.guildId, { at: now, level: desiredLevel });
  await broadcastHeatAlert(message.guild, desiredLevel, heat);
}

module.exports = {
  onMessage,
  getCurrentHeat,
  getAnnounceChannelId,
  setAnnounceChannelId,
  broadcastHeatAlert,
};
