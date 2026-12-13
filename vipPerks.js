// Đặc quyền "Đại Gia" cho VIP cao (VIP 5 -> VIP 10) & Chủ Server
const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const config = require('./config');
const storage = require('./storage');
const vip = require('./vip');
const logger = require('./logger');
const { sendTempNotice } = require('./utils');

const ephemeral = { flags: MessageFlags.Ephemeral };
const greetingCooldowns = new Map(); // guildId:userId -> timestamp
const reactCooldowns = new Map(); // guildId:userId -> timestamp

function getUserVipTier(member) {
  if (!member) return 0;
  if (member.guild.ownerId === member.id) return 99;
  const idx = vip.getHighestVipIndex([...member.roles.cache.keys()]);
  return idx >= 0 ? idx + 1 : 0; // 1..10
}

function isEligibleForPerks(member) {
  const minTier = (config.vipPerks && config.vipPerks.minVipTier) || 5;
  if (member.guild.ownerId === member.id) return true;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  return getUserVipTier(member) >= minTier;
}

function getPerkStore(guildId) {
  const all = storage.get('vipPerks', {});
  if (!all[guildId]) all[guildId] = {};
  return { all, guildPerks: all[guildId] };
}

function parseHexColor(hex) {
  if (!hex) return 0xffd700;
  const cleaned = hex.trim().replace(/^#/, '').replace(/^0x/i, '');
  if (/^[0-9a-f]{6}$/i.test(cleaned)) return parseInt(cleaned, 16);
  return null;
}

/** Xử lý lệnh /dacquyen */
async function handleCommand(interaction) {
  const member = await interaction.guild.members.fetch(interaction.user.id);
  const minTier = (config.vipPerks && config.vipPerks.minVipTier) || 5;

  if (!isEligibleForPerks(member)) {
    return interaction.reply({
      ...ephemeral,
      content: `👑 Đặc quyền Đại Gia chỉ mở khóa cho **VIP ${minTier} → VIP 10**! Bạn hãy nâng cấp VIP để sở hữu màu tên & danh hiệu riêng nhé.`,
    });
  }

  const sub = interaction.options.getSubcommand();
  const { all, guildPerks } = getPerkStore(interaction.guildId);
  if (!guildPerks[member.id]) guildPerks[member.id] = {};
  const userPerk = guildPerks[member.id];

  if (sub === 'role') {
    await interaction.deferReply(ephemeral);
    const roleName = interaction.options.getString('ten', true).trim().slice(0, 60);
    const colorStr = interaction.options.getString('mau', true).trim();
    const color = parseHexColor(colorStr);

    if (color === null) {
      return interaction.editReply('❌ Mã màu không hợp lệ! Hãy nhập mã màu Hex 6 ký tự (ví dụ: `#FFD700`, `#FF0055`, `#00FFFF`).');
    }

    let customRole = userPerk.roleId
      ? await interaction.guild.roles.fetch(userPerk.roleId).catch(() => null)
      : null;

    try {
      if (!customRole) {
        customRole = await interaction.guild.roles.create({
          name: `👑 ${roleName}`,
          color,
          permissions: [],
          mentionable: false,
          reason: `Đặc quyền Đại Gia cho ${member.user.tag}`,
        });

        // Đặt vị trí role ngay trên role VIP 10 (và dưới role cao nhất của bot) để hiện màu tên
        const botHighest = interaction.guild.members.me?.roles.highest;
        const vip10Id = config.vipRoles[config.vipRoles.length - 1]?.id;
        const vip10Role = vip10Id ? interaction.guild.roles.cache.get(vip10Id) : null;

        if (botHighest && vip10Role && botHighest.position > vip10Role.position + 1) {
          await customRole.setPosition(vip10Role.position + 1).catch(() => {});
        } else if (botHighest && botHighest.position > 2) {
          await customRole.setPosition(botHighest.position - 1).catch(() => {});
        }
      } else {
        await customRole.edit({
          name: roleName.startsWith('👑') ? roleName : `👑 ${roleName}`,
          color,
          reason: `Cập nhật đặc quyền Đại Gia của ${member.user.tag}`,
        });
      }

      if (!member.roles.cache.has(customRole.id)) {
        await member.roles.add(customRole, 'Gắn role đặc quyền Đại Gia');
      }

      userPerk.roleId = customRole.id;
      storage.set('vipPerks', all);

      await logger.log(
        'vip',
        '👑 Đại Gia tạo/sửa Role riêng',
        `<@${member.id}> đã cài danh hiệu riêng <@&${customRole.id}> (màu \`#${color.toString(16).padStart(6, '0').toUpperCase()}\`).`
      );

      return interaction.editReply(
        `✅ Đã kích hoạt danh hiệu độc quyền <@&${customRole.id}> với màu \`#${color
          .toString(16)
          .padStart(6, '0')
          .toUpperCase()}\` cho Thượng Đế!`
      );
    } catch (err) {
      console.error('Lỗi tạo role đặc quyền:', err);
      return interaction.editReply(
        '❌ Bot chưa đủ quyền tạo hoặc kéo vị trí Role (Admin hãy kiểm tra quyền Manage Roles và kéo role Bot lên trên cùng).'
      );
    }
  }

  if (sub === 'loichao') {
    const greeting = interaction.options.getString('noidung', true).trim().slice(0, 140);
    userPerk.greeting = greeting;
    storage.set('vipPerks', all);
    return interaction.reply({
      ...ephemeral,
      content: `📣 Đã lưu khẩu hiệu giá lâm của Thượng Đế:\n> *"${greeting}"*\n*(Sẽ tự động hô vang khi bạn bước vào phòng Voice đông người hoặc tái xuất trên kênh chat)*`,
    });
  }

  if (sub === 'xoa') {
    await interaction.deferReply(ephemeral);
    if (userPerk.roleId) {
      const oldRole = await interaction.guild.roles.fetch(userPerk.roleId).catch(() => null);
      if (oldRole) await oldRole.delete('Đại Gia tự xóa role đặc quyền').catch(() => {});
    }
    delete guildPerks[member.id];
    storage.set('vipPerks', all);
    return interaction.editReply('✅ Đã gỡ bỏ danh hiệu riêng và khẩu hiệu xuất hiện của bạn.');
  }

  return undefined;
}

/** Hiệu ứng Vương miện & Khẩu hiệu khi VIP cao nhắn tin */
async function onMessage(message) {
  const cfg = config.vipPerks;
  if (!cfg || !cfg.enabled) return;
  if (!message.inGuild() || !message.member || message.author?.bot || message.system) return;

  const tier = getUserVipTier(message.member);
  if (tier < cfg.minVipTier) return;

  const key = `${message.guildId}:${message.author.id}`;
  const now = Date.now();

  // 1. Tự thả vương miện 👑 tôn vinh dưới chân tin nhắn của VIP 8-10 / Chủ server (có cooldown)
  if (tier >= (cfg.autoReactMinTier || 8) && cfg.autoReactEmoji) {
    if (now - (reactCooldowns.get(key) || 0) >= (cfg.autoReactCooldownMs || 180_000)) {
      reactCooldowns.set(key, now);
      message.react(cfg.autoReactEmoji).catch(() => {});
    }
  }

  // 2. Phát khẩu hiệu xuất hiện (nếu có cài) với cooldown 30 phút
  const { guildPerks } = getPerkStore(message.guildId);
  const userPerk = guildPerks[message.author.id];
  if (userPerk && userPerk.greeting) {
    if (now - (greetingCooldowns.get(key) || 0) >= (cfg.greetingCooldownMs || 1_800_000)) {
      greetingCooldowns.set(key, now);
      const badge = tier === 99 ? 'Sáng Lập Tối Cao' : config.vipRoles[tier - 1]?.name || 'Đại Gia VIP';
      await sendTempNotice(
        message.channel,
        `🎺 **${badge}** <@${message.author.id}> giá lâm: *"${userPerk.greeting}"*`,
        null,
        20_000
      );
    }
  }
}

/** Khi Đại Gia VIP cao bước vào phòng Voice đang có người -> hô khẩu hiệu vào chat của phòng Voice */
async function onVoiceJoin(oldState, newState) {
  const cfg = config.vipPerks;
  if (!cfg || !cfg.enabled) return;
  if (oldState.channelId === newState.channelId || !newState.channel || !newState.member) return;
  if (newState.member.user.bot) return;

  const tier = getUserVipTier(newState.member);
  if (tier < cfg.minVipTier) return;

  // Chỉ phát khi phòng Voice đang có ít nhất 1 người thật khác ngồi trong đó
  const humanOthers = newState.channel.members.filter(
    (m) => !m.user.bot && m.id !== newState.member.id
  ).size;
  if (humanOthers < 1) return;

  const { guildPerks } = getPerkStore(newState.guild.id);
  const userPerk = guildPerks[newState.member.id];
  if (!userPerk || !userPerk.greeting) return;

  const key = `${newState.guild.id}:${newState.member.id}`;
  const now = Date.now();
  if (now - (greetingCooldowns.get(key) || 0) < (cfg.greetingCooldownMs || 1_800_000)) return;
  greetingCooldowns.set(key, now);

  if (typeof newState.channel.send === 'function') {
    const badge = tier === 99 ? 'Sáng Lập Tối Cao' : config.vipRoles[tier - 1]?.name || 'Đại Gia VIP';
    await sendTempNotice(
      newState.channel,
      `🎺 **${badge}** <@${newState.member.id}> vừa bước vào đàm đạo: *"${userPerk.greeting}"*`,
      null,
      30_000
    );
  }
}

/** Tự thu hồi Role riêng nếu thành viên bị gỡ mất VIP 5+ */
async function onMemberUpdate(oldMember, newMember) {
  if (isEligibleForPerks(newMember)) return;
  const { all, guildPerks } = getPerkStore(newMember.guild.id);
  const userPerk = guildPerks[newMember.id];
  if (!userPerk || !userPerk.roleId) return;

  const oldRole = await newMember.guild.roles.fetch(userPerk.roleId).catch(() => null);
  if (oldRole) await oldRole.delete('Thành viên không còn giữ VIP 5+').catch(() => {});
  delete guildPerks[newMember.id];
  storage.set('vipPerks', all);
}

module.exports = {
  handleCommand,
  onMessage,
  onVoiceJoin,
  onMemberUpdate,
  getUserVipTier,
  isEligibleForPerks,
};
