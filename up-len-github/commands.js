// Lệnh gạch chéo (slash command)
const {
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder,
} = require('discord.js');
const config = require('./config');
const storage = require('./storage');
const logger = require('./logger');
const moderation = require('./moderation');
const protection = require('./protection');
const vip = require('./vip');
const { formatDuration } = require('./utils');

const startedAt = Date.now();

function buildCommands() {
  return [
    new SlashCommandBuilder()
      .setName('test-vip')
      .setDescription('Gửi thử thông báo cảm ơn VIP vào kênh đã cài đặt')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .addStringOption((o) =>
        o
          .setName('vip')
          .setDescription('Chọn cấp VIP muốn test')
          .setRequired(true)
          .addChoices(...config.vipRoles.map((r) => ({ name: r.name, value: r.id })))
      )
      .addUserOption((o) => o.setName('member').setDescription('Thành viên nhận VIP (mặc định là bạn)')),

    new SlashCommandBuilder().setName('topvip').setDescription('Xem bảng vinh danh VIP của server'),

    new SlashCommandBuilder()
      .setName('canhcao')
      .setDescription('Quản lý số lần vi phạm của thành viên')
      .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
      .addSubcommand((s) =>
        s
          .setName('xem')
          .setDescription('Xem số lần vi phạm')
          .addUserOption((o) => o.setName('member').setDescription('Thành viên').setRequired(true))
      )
      .addSubcommand((s) =>
        s
          .setName('reset')
          .setDescription('Xóa toàn bộ số lần vi phạm')
          .addUserOption((o) => o.setName('member').setDescription('Thành viên').setRequired(true))
      ),

    new SlashCommandBuilder()
      .setName('tucam')
      .setDescription('Quản lý danh sách từ cấm')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .addSubcommand((s) =>
        s
          .setName('them')
          .setDescription('Thêm từ cấm')
          .addStringOption((o) => o.setName('tu').setDescription('Từ hoặc cụm từ').setRequired(true))
      )
      .addSubcommand((s) =>
        s
          .setName('xoa')
          .setDescription('Bỏ cấm một từ')
          .addStringOption((o) => o.setName('tu').setDescription('Từ hoặc cụm từ').setRequired(true))
      )
      .addSubcommand((s) =>
        s
          .setName('kiemtra')
          .setDescription('Thử xem một câu có bị bot chặn không')
          .addStringOption((o) => o.setName('noidung').setDescription('Câu cần kiểm tra').setRequired(true))
      )
      .addSubcommand((s) => s.setName('danhsach').setDescription('Xem các từ đã thêm / đã bỏ cấm')),

    new SlashCommandBuilder()
      .setName('whitelist')
      .setDescription('Danh sách người được tin tưởng (không bị anti-nuke xử lý)')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .addSubcommand((s) =>
        s
          .setName('them')
          .setDescription('Thêm người được tin tưởng (chỉ chủ server)')
          .addUserOption((o) => o.setName('member').setDescription('Thành viên hoặc bot').setRequired(true))
      )
      .addSubcommand((s) =>
        s
          .setName('xoa')
          .setDescription('Xóa người khỏi whitelist (chỉ chủ server)')
          .addUserOption((o) => o.setName('member').setDescription('Thành viên hoặc bot').setRequired(true))
      )
      .addSubcommand((s) => s.setName('danhsach').setDescription('Xem danh sách whitelist')),

    new SlashCommandBuilder()
      .setName('lockdown')
      .setDescription('Khóa / mở chat toàn server khi khẩn cấp')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .addSubcommand((s) => s.setName('bat').setDescription('Khóa chat toàn server'))
      .addSubcommand((s) => s.setName('tat').setDescription('Mở lại chat toàn server')),

    new SlashCommandBuilder()
      .setName('raidmode')
      .setDescription('Bật / tắt chế độ chống raid (kick mọi người mới vào)')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .addSubcommand((s) =>
        s
          .setName('bat')
          .setDescription('Bật chế độ chống raid')
          .addIntegerOption((o) =>
            o.setName('phut').setDescription('Bật trong bao nhiêu phút (mặc định 30)').setMinValue(1).setMaxValue(1440)
          )
      )
      .addSubcommand((s) => s.setName('tat').setDescription('Tắt chế độ chống raid')),

    new SlashCommandBuilder()
      .setName('trangthai')
      .setDescription('Xem tình trạng hoạt động của bot')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  ].map((c) => c.toJSON());
}

async function registerCommands(client) {
  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
  const body = buildCommands();
  // Xóa lệnh global cũ để không bị trùng lệnh
  await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), { body: [] }).catch(() => {});
  for (const guild of client.guilds.cache.values()) {
    await rest.put(Routes.applicationGuildCommands(process.env.CLIENT_ID, guild.id), { body });
  }
  console.log(`Đã đăng ký ${body.length} lệnh cho ${client.guilds.cache.size} server.`);
}

const ephemeral = { flags: MessageFlags.Ephemeral };

async function handleInteraction(interaction) {
  if (!interaction.isChatInputCommand() || !interaction.inGuild()) return;
  const { commandName, guild } = interaction;

  try {
    switch (commandName) {
      case 'test-vip': {
        await interaction.deferReply(ephemeral);
        const roleId = interaction.options.getString('vip', true);
        const user = interaction.options.getUser('member') || interaction.user;
        const member = await guild.members.fetch(user.id);
        const role = await guild.roles.fetch(roleId);
        if (!role) return interaction.editReply(`Không tìm thấy role \`${roleId}\`.`);
        const ok = await vip.sendVipThankYou(member, role);
        return interaction.editReply(ok ? '✅ Đã gửi thông báo test.' : '❌ Không gửi được, kiểm tra ID kênh và quyền của bot.');
      }

      case 'topvip': {
        await interaction.deferReply();
        return interaction.editReply({ embeds: [vip.buildTopVipEmbed(guild)] });
      }

      case 'canhcao': {
        const sub = interaction.options.getSubcommand();
        const user = interaction.options.getUser('member', true);
        if (sub === 'xem') {
          const rec = moderation.getViolationRecord(guild.id, user.id);
          const last = rec.lastAt ? `<t:${Math.floor(rec.lastAt / 1000)}:R>` : 'chưa có';
          return interaction.reply({
            ...ephemeral,
            content: `📋 <@${user.id}> đang có **${rec.count}** lần vi phạm (lần gần nhất: ${last}).\nCứ ${config.moderation.decayDays} ngày không vi phạm sẽ được trừ 1 lần.`,
          });
        }
        moderation.resetViolations(guild.id, user.id);
        await logger.log('info', '🧹 Reset vi phạm', `<@${interaction.user.id}> đã reset vi phạm của <@${user.id}>`);
        return interaction.reply({ ...ephemeral, content: `✅ Đã xóa toàn bộ vi phạm của <@${user.id}>.` });
      }

      case 'tucam': {
        const sub = interaction.options.getSubcommand();
        if (sub === 'them') {
          const word = interaction.options.getString('tu', true);
          moderation.addWord(word);
          await logger.log('info', '➕ Thêm từ cấm', `<@${interaction.user.id}> thêm: ||${word}||`);
          return interaction.reply({ ...ephemeral, content: `✅ Đã thêm từ cấm: ||${word}||` });
        }
        if (sub === 'xoa') {
          const word = interaction.options.getString('tu', true);
          const ok = moderation.removeWord(word);
          if (ok) await logger.log('info', '➖ Bỏ cấm từ', `<@${interaction.user.id}> bỏ cấm: ||${word}||`);
          return interaction.reply({
            ...ephemeral,
            content: ok ? `✅ Đã bỏ cấm: ||${word}||` : `⚠️ Từ ||${word}|| không có trong danh sách cấm.`,
          });
        }
        if (sub === 'kiemtra') {
          const text = interaction.options.getString('noidung', true);
          const found = moderation.findBadWord(text);
          return interaction.reply({
            ...ephemeral,
            content: found ? `🚫 Câu này **bị chặn** vì chứa: ||${found}||` : '✅ Câu này **không** bị chặn.',
          });
        }
        const { added, removed, total } = moderation.listChanges();
        return interaction.reply({
          ...ephemeral,
          content: [
            `📚 Tổng số từ đang cấm: **${total}**`,
            `➕ Đã thêm (${added.length}): ${added.length ? added.map((w) => `||${w}||`).join(', ') : 'không có'}`,
            `➖ Đã bỏ cấm (${removed.length}): ${removed.length ? removed.map((w) => `||${w}||`).join(', ') : 'không có'}`,
          ]
            .join('\n')
            .slice(0, 1900),
        });
      }

      case 'whitelist': {
        const sub = interaction.options.getSubcommand();
        const list = storage.get('whitelist', []);
        if (sub === 'danhsach') {
          const all = [...new Set([guild.ownerId, ...(config.whitelistUserIds || []), ...list])];
          return interaction.reply({
            ...ephemeral,
            content: `🛡️ Người được tin tưởng:\n${all.map((id) => `• <@${id}>${id === guild.ownerId ? ' (chủ server)' : ''}`).join('\n')}`,
          });
        }
        if (interaction.user.id !== guild.ownerId) {
          return interaction.reply({ ...ephemeral, content: '⛔ Chỉ **chủ server** mới được sửa whitelist.' });
        }
        const user = interaction.options.getUser('member', true);
        if (sub === 'them') {
          if (!list.includes(user.id)) list.push(user.id);
          storage.set('whitelist', list);
          await logger.log('info', '🛡️ Thêm whitelist', `<@${user.id}> đã được thêm vào whitelist.`);
          return interaction.reply({ ...ephemeral, content: `✅ Đã thêm <@${user.id}> vào whitelist.` });
        }
        storage.set('whitelist', list.filter((id) => id !== user.id));
        await logger.log('info', '🛡️ Xóa whitelist', `<@${user.id}> đã bị xóa khỏi whitelist.`);
        return interaction.reply({ ...ephemeral, content: `✅ Đã xóa <@${user.id}> khỏi whitelist.` });
      }

      case 'lockdown': {
        await interaction.deferReply(ephemeral);
        const enable = interaction.options.getSubcommand() === 'bat';
        const count = await protection.setLockdown(guild, enable, `Thực hiện bởi ${interaction.user.tag}`);
        return interaction.editReply(enable ? `🔒 Đã khóa chat ${count} kênh.` : `🔓 Đã mở chat ${count} kênh.`);
      }

      case 'raidmode': {
        const enable = interaction.options.getSubcommand() === 'bat';
        if (enable) {
          const minutes = interaction.options.getInteger('phut') || 30;
          await protection.setRaidMode(guild, true, minutes * 60_000, `Bật thủ công bởi <@${interaction.user.id}>.`);
          return interaction.reply({ ...ephemeral, content: `🚨 Đã bật chế độ chống raid trong ${minutes} phút.` });
        }
        await protection.setRaidMode(guild, false, 0, `Tắt bởi <@${interaction.user.id}>.`);
        return interaction.reply({ ...ephemeral, content: '✅ Đã tắt chế độ chống raid.' });
      }

      case 'trangthai': {
        const raidMs = protection.getRaidRemainingMs(guild.id);
        const embed = new EmbedBuilder()
          .setColor(0x3498db)
          .setTitle('📊 Tình trạng bot')
          .addFields(
            { name: 'Thời gian chạy', value: formatDuration(Date.now() - startedAt), inline: true },
            { name: 'Độ trễ', value: `${interaction.client.ws.ping} ms`, inline: true },
            { name: 'Lưu dữ liệu', value: storage.getMode() === 'mongo' ? 'MongoDB (vĩnh viễn)' : 'File (mất khi khởi động lại)', inline: true },
            { name: 'Chống raid', value: raidMs > 0 ? `🚨 Đang bật (còn ${formatDuration(raidMs)})` : '✅ Bình thường', inline: true },
            { name: 'Anti-nuke', value: config.antiNuke.enabled ? '✅ Đang bật' : '❌ Tắt', inline: true },
            { name: 'Lọc từ cấm', value: config.moderation.enabled ? '✅ Đang bật' : '❌ Tắt', inline: true }
          )
          .setTimestamp();
        return interaction.reply({ ...ephemeral, embeds: [embed] });
      }

      default:
        return undefined;
    }
  } catch (err) {
    console.error(`Lỗi khi chạy /${commandName}:`, err);
    const msg = '❌ Có lỗi xảy ra khi chạy lệnh.';
    if (interaction.deferred || interaction.replied) await interaction.editReply(msg).catch(() => {});
    else await interaction.reply({ ...ephemeral, content: msg }).catch(() => {});
    return undefined;
  }
}

module.exports = { registerCommands, handleInteraction };
