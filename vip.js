// Thông báo VIP, thăng hạng, bảng xếp hạng VIP, chào mừng thành viên mới
const { EmbedBuilder } = require('discord.js');
const config = require('./config');
const logger = require('./logger');

const vipIndex = new Map(config.vipRoles.map((r, i) => [r.id, i]));

/** Cấp VIP cao nhất mà thành viên đang có (-1 = không có) */
function getHighestVipIndex(roleIds) {
  let best = -1;
  for (const id of roleIds) {
    const idx = vipIndex.get(id);
    if (idx !== undefined && idx > best) best = idx;
  }
  return best;
}

function buildVipEmbed(member, role, previousRoleId) {
  const lines = [`### ${config.brandName} \`${config.thankYouTitle}\``];
  if (previousRoleId) {
    lines.push(`**⬆️ THĂNG HẠNG** <@&${previousRoleId}> ➜ ${config.vipEmoji} <@&${role.id}> <@${member.id}>`);
    lines.push(`*Chúc mừng <@${member.id}> đã thăng hạng! ${config.brandName} cảm ơn sự ủng hộ của bạn rất nhiều!*`);
  } else {
    lines.push(`**+1** ${config.vipEmoji} <@&${role.id}> <@${member.id}>`);
    lines.push(`*${config.brandName} đã nhận được ủng hộ từ <@${member.id}>. Cảm ơn nhiều nhé!*`);
  }

  const embed = new EmbedBuilder()
    .setColor(config.embedColor)
    .setDescription(lines.join('\n'))
    .setImage(config.gifUrl);

  const guildIcon = member.guild.iconURL({ size: 256 });
  if (guildIcon) embed.setThumbnail(guildIcon);
  return embed;
}

async function sendVipThankYou(member, role, previousRoleId = null) {
  const channelId = process.env.CHANNEL_ID;
  const channel = await member.guild.channels.fetch(channelId).catch(() => null);
  if (!channel || !channel.isTextBased()) {
    console.error(`Không tìm thấy kênh text với ID: ${channelId}`);
    return false;
  }

  await channel.send({
    content: `<@${member.id}>`,
    embeds: [buildVipEmbed(member, role, previousRoleId)],
    allowedMentions: { users: [member.id] },
  });
  return true;
}

async function handleMemberUpdate(oldMember, newMember) {
  const oldIds = oldMember.partial ? [] : [...oldMember.roles.cache.keys()];
  const newIds = [...newMember.roles.cache.keys()];
  const addedVip = newIds.filter((id) => vipIndex.has(id) && !oldIds.includes(id));
  if (!addedVip.length) return;

  // Chỉ báo 1 lần cho role VIP cao nhất vừa được cấp
  const newBest = getHighestVipIndex(addedVip);
  const oldBest = getHighestVipIndex(oldIds);
  const role = newMember.guild.roles.cache.get(config.vipRoles[newBest].id);
  if (!role) return;

  const previousRoleId = oldBest >= 0 && oldBest < newBest ? config.vipRoles[oldBest].id : null;
  await sendVipThankYou(newMember, role, previousRoleId);

  await logger.log(
    'vip',
    previousRoleId ? '⬆️ Thăng hạng VIP' : '👑 Cấp VIP mới',
    previousRoleId
      ? `<@${newMember.id}> thăng hạng <@&${previousRoleId}> ➜ <@&${role.id}>`
      : `<@${newMember.id}> nhận <@&${role.id}>`
  );
}

/** Bảng xếp hạng VIP */
function buildTopVipEmbed(guild, limit = 20) {
  const rows = [];
  for (const member of guild.members.cache.values()) {
    const idx = getHighestVipIndex([...member.roles.cache.keys()]);
    if (idx >= 0) rows.push({ member, idx });
  }
  rows.sort((a, b) => b.idx - a.idx || a.member.displayName.localeCompare(b.member.displayName));

  const medals = ['🥇', '🥈', '🥉'];
  const lines = rows
    .slice(0, limit)
    .map((r, i) => `${medals[i] || `**#${i + 1}**`} <@${r.member.id}> — <@&${config.vipRoles[r.idx].id}>`);

  return new EmbedBuilder()
    .setColor(0xf1c40f)
    .setTitle(`🏆 BẢNG VINH DANH VIP - ${config.brandName}`)
    .setDescription(lines.length ? lines.join('\n') : 'Chưa có ai sở hữu VIP.')
    .setFooter({ text: `Tổng số thành viên VIP: ${rows.length}` })
    .setThumbnail(guild.iconURL({ size: 256 }) || null)
    .setTimestamp();
}

/** Chào mừng thành viên mới */
async function sendWelcome(member) {
  const channelId = process.env.WELCOME_CHANNEL_ID || config.welcomeChannelId;
  if (!channelId) return;
  const channel = await member.guild.channels.fetch(channelId).catch(() => null);
  if (!channel || !channel.isTextBased()) return;

  const text = config.welcomeMessage
    .replace(/\{user\}/g, `<@${member.id}>`)
    .replace(/\{server\}/g, member.guild.name)
    .replace(/\{count\}/g, String(member.guild.memberCount));

  const embed = new EmbedBuilder()
    .setColor(0x2ecc71)
    .setTitle(`👋 Chào mừng đến với ${member.guild.name}`)
    .setDescription(text)
    .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
    .setTimestamp();

  await channel
    .send({ content: `<@${member.id}>`, embeds: [embed], allowedMentions: { users: [member.id] } })
    .catch(() => {});
}

module.exports = { sendVipThankYou, handleMemberUpdate, buildTopVipEmbed, sendWelcome, getHighestVipIndex };
