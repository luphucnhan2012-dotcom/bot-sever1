// Lệnh gạch chéo (slash command) + Xử lý Nút bấm & Biểu mẫu Modal
const {
  ChannelType,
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
const activity = require('./activity');
const announce = require('./announce');
const polls = require('./polls');
const vipPerks = require('./vipPerks');
const butler = require('./butler');
const thermometer = require('./thermometer');
const { formatDuration } = require('./utils');

const startedAt = Date.now();

function buildCommands() {
  return [
    // 1. Thẻ Căn Cước Chiến Binh (/hoso & /profile)
    new SlashCommandBuilder()
      .setName('hoso')
      .setDescription('Xem Thẻ Căn Cước Chiến Binh của bạn hoặc người khác')
      .addUserOption((o) => o.setName('member').setDescription('Chiến binh muốn xem (bỏ trống = xem của bạn)')),

    new SlashCommandBuilder()
      .setName('profile')
      .setDescription('Xem Thẻ Căn Cước Chiến Binh (giống /hoso)')
      .addUserOption((o) => o.setName('member').setDescription('Chiến binh muốn xem (bỏ trống = xem của bạn)')),

    // 2. Bảng vinh danh & Test VIP
    new SlashCommandBuilder().setName('topvip').setDescription('Xem bảng vinh danh Đại Gia VIP của server'),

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

    // 3. Đặc quyền Đại Gia (VIP 5 -> VIP 10)
    new SlashCommandBuilder()
      .setName('dacquyen')
      .setDescription('Đặc quyền Đại Gia dành riêng cho VIP 5 → VIP 10')
      .addSubcommand((s) =>
        s
          .setName('role')
          .setDescription('Tự tạo hoặc đổi Tên & Màu Role độc quyền của riêng bạn')
          .addStringOption((o) =>
            o.setName('ten').setDescription('Tên danh hiệu riêng (VD: Bá Chủ Thiên Hạ)').setRequired(true)
          )
          .addStringOption((o) =>
            o.setName('mau').setDescription('Mã màu Hex 6 ký tự (VD: #FFD700, #FF0055, #00FFFF)').setRequired(true)
          )
      )
      .addSubcommand((s) =>
        s
          .setName('loichao')
          .setDescription('Cài khẩu hiệu giá lâm khi bước vào Voice hoặc xuất hiện trên kênh chat')
          .addStringOption((o) =>
            o.setName('noidung').setDescription('Câu khẩu hiệu của Thượng Đế').setRequired(true)
          )
      )
      .addSubcommand((s) => s.setName('xoa').setDescription('Xóa danh hiệu riêng và khẩu hiệu giá lâm')),

    // 4. Thông báo Embed chuyên nghiệp dưới tên Bot
    new SlashCommandBuilder()
      .setName('thongbao')
      .setDescription('Mở bảng nhập liệu để đăng Thông Báo Embed chuyên nghiệp dưới tên Bot')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .addChannelOption((o) =>
        o
          .setName('kenh')
          .setDescription('Kênh đăng thông báo (bỏ trống = kênh hiện tại)')
          .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
      )
      .addStringOption((o) =>
        o
          .setName('tag')
          .setDescription('Tag thông báo kèm theo')
          .addChoices(
            { name: 'Không tag', value: 'none' },
            { name: 'Tag @everyone', value: 'everyone' },
            { name: 'Tag @here', value: 'here' }
          )
      )
      .addRoleOption((o) => o.setName('role').setDescription('Hoặc chọn 1 Role cụ thể để tag')),

    // 5. Bầu chọn có thanh % & ưu tiên phiếu VIP
    new SlashCommandBuilder()
      .setName('binhchon')
      .setDescription('Mở biểu quyết có thanh phần trăm trực tiếp & nhân hệ số phiếu VIP')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .addStringOption((o) => o.setName('cauhoi').setDescription('Câu hỏi / chủ đề bình chọn').setRequired(true))
      .addStringOption((o) => o.setName('luachon1').setDescription('Lựa chọn 1').setRequired(true))
      .addStringOption((o) => o.setName('luachon2').setDescription('Lựa chọn 2').setRequired(true))
      .addStringOption((o) => o.setName('luachon3').setDescription('Lựa chọn 3 (tùy chọn)'))
      .addStringOption((o) => o.setName('luachon4').setDescription('Lựa chọn 4 (tùy chọn)'))
      .addStringOption((o) => o.setName('luachon5').setDescription('Lựa chọn 5 (tùy chọn)'))
      .addIntegerOption((o) =>
        o
          .setName('phut')
          .setDescription('Thời gian bình chọn tính bằng phút (mặc định 60 phút)')
          .setMinValue(1)
          .setMaxValue(1440)
      )
      .addBooleanOption((o) =>
        o.setName('uutien_vip').setDescription('Nhân hệ số phiếu cho Đại Gia VIP? (mặc định: Có)')
      ),

    // 6. Hỏi AI Quản Gia Hổ Báo
    new SlashCommandBuilder()
      .setName('hoi')
      .setDescription('Gọi AI Quản Gia Hổ Báo của STEEL WARRIOR (hoặc tag thẳng @bot trong chat)')
      .addStringOption((o) => o.setName('cauhoi').setDescription('Điều bạn muốn nói với Quản Gia').setRequired(true)),

    // 7. Nhiệt Kế Hóng Biến Room Chat War
    new SlashCommandBuilder()
      .setName('nhietke')
      .setDescription('Quản lý Nhiệt Kế Hóng Biến của Room Chat War')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .addSubcommand((s) => s.setName('xem').setDescription('Xem tốc độ phím chiến hiện tại của Room Chat War'))
      .addSubcommand((s) =>
        s
          .setName('kenh')
          .setDescription('Chọn kênh sảnh chung sẽ nhận loa hú anh em vào hóng biến')
          .addChannelOption((o) =>
            o
              .setName('sanh')
              .setDescription('Kênh sảnh chat chung')
              .addChannelTypes(ChannelType.GuildText)
              .setRequired(true)
          )
      )
      .addSubcommand((s) => s.setName('test').setDescription('Phát thử 1 loa báo động Hóng Biến ra kênh sảnh')),

    // 8. Cảnh cáo & Từ cấm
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

    // 9. Anti-Nuke & Bảo vệ
    new SlashCommandBuilder()
      .setName('whitelist')
      .setDescription('Danh sách người được tin tưởng (không bị anti-nuke & chống giả mạo xử lý)')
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
      .setDescription('Xem tình trạng hoạt động của toàn bộ hệ thống bot')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  ].map((c) => c.toJSON());
}

async function registerCommands(client) {
  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
  const body = buildCommands();
  await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), { body: [] }).catch(() => {});
  for (const guild of client.guilds.cache.values()) {
    await rest.put(Routes.applicationGuildCommands(process.env.CLIENT_ID, guild.id), { body });
  }
  console.log(`Đã đăng ký ${body.length} lệnh cho ${client.guilds.cache.size} server.`);
}

const ephemeral = { flags: MessageFlags.Ephemeral };

async function handleInteraction(interaction) {
  if (!interaction.inGuild()) return undefined;

  // Xử lý form Modal (/thongbao) và Nút bấm (/binhchon)
  if (interaction.isModalSubmit()) {
    await announce.handleModalSubmit(interaction);
    return undefined;
  }
  if (interaction.isButton()) {
    await polls.handleButton(interaction);
    return undefined;
  }

  if (!interaction.isChatInputCommand()) return undefined;
  const { commandName, guild } = interaction;

  try {
    switch (commandName) {
      case 'hoso':
      case 'profile': {
        await interaction.deferReply();
        const targetUser = interaction.options.getUser('member') || interaction.user;
        const member = await guild.members.fetch(targetUser.id).catch(() => null);
        if (!member) return interaction.editReply('❌ Không tìm thấy thành viên này trong server.');
        return interaction.editReply({ embeds: [activity.buildProfileEmbed(member)] });
      }

      case 'thongbao': {
        return announce.openAnnounceModal(interaction);
      }

      case 'binhchon': {
        return polls.createPoll(interaction);
      }

      case 'dacquyen': {
        return vipPerks.handleCommand(interaction);
      }

      case 'hoi': {
        await interaction.deferReply();
        const question = interaction.options.getString('cauhoi', true);
        const member = await guild.members.fetch(interaction.user.id);
        const replyText = await butler.generateReply(question, member, interaction.channelId);
        return interaction.editReply({
          content: replyText.slice(0, 1950),
          allowedMentions: { users: [member.id] },
        });
      }

      case 'nhietke': {
        const sub = interaction.options.getSubcommand();
        if (sub === 'kenh') {
          const ch = interaction.options.getChannel('sanh', true);
          thermometer.setAnnounceChannelId(guild.id, ch.id);
          return interaction.reply({
            ...ephemeral,
            content: `✅ Đã đặt kênh <#${ch.id}> làm sảnh nhận loa **Nhiệt Kế Hóng Biến** khi <#${config.warThermometer.warChannelId}> căng thẳng!`,
          });
        }
        if (sub === 'test') {
          await interaction.deferReply(ephemeral);
          const heat = thermometer.getCurrentHeat(guild.id);
          const sampleHeat = {
            msgPerMin: Math.max(heat.msgPerMin, config.warThermometer.hotMessages),
            participants: Math.max(heat.participants, 2),
            topUsers: heat.topUsers.length ? heat.topUsers : [interaction.user.id],
            status: '🔥 Đang Nóng Rực',
          };
          const ok = await thermometer.broadcastHeatAlert(guild, 'hot', sampleHeat);
          return interaction.editReply(
            ok
              ? `✅ Đã phát thử loa báo động Hóng Biến ra sảnh <#${thermometer.getAnnounceChannelId(guild)}>!`
              : '⚠️ Chưa tìm thấy kênh sảnh để phát loa. Hãy dùng `/nhietke kenh sanh:#kênh-chat-chung` trước nhé!'
          );
        }
        const heat = thermometer.getCurrentHeat(guild.id);
        const sanhId = thermometer.getAnnounceChannelId(guild);
        return interaction.reply({
          ...ephemeral,
          content: [
            `🌡️ **Nhiệt Kế Room Chat War (<#${config.warThermometer.warChannelId}>)**`,
            `• **Trạng thái hiện tại:** ${heat.status}`,
            `• **Tốc độ 60 giây qua:** ${heat.msgPerMin} tin nhắn/phút (${heat.participants} người tham gia)`,
            `• **Ngưỡng phát loa:** 🔥 Nóng \`${config.warThermometer.hotMessages} tin/phút\` • 🌋 Đại Chiến \`${config.warThermometer.volcanoMessages} tin/phút\``,
            `• **Kênh sảnh nhận loa:** ${sanhId ? `<#${sanhId}>` : 'Chưa chọn (dùng `/nhietke kenh` để chọn)'}`,
          ].join('\n'),
        });
      }

      case 'test-vip': {
        await interaction.deferReply(ephemeral);
        const roleId = interaction.options.getString('vip', true);
        const user = interaction.options.getUser('member') || interaction.user;
        const member = await guild.members.fetch(user.id);
        const role = await guild.roles.fetch(roleId);
        if (!role) return interaction.editReply(`Không tìm thấy role \`${roleId}\`.`);
        const ok = await vip.sendVipThankYou(member, role);
        return interaction.editReply(
          ok ? '✅ Đã gửi thông báo test.' : '❌ Không gửi được, kiểm tra ID kênh và quyền của bot.'
        );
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
        const aiMode = process.env.GEMINI_API_KEY ? '✅ Gemini AI + Não Quản Gia' : '✅ Não Quản Gia Nội Bộ';
        const heat = thermometer.getCurrentHeat(guild.id);
        const embed = new EmbedBuilder()
          .setColor(0x3498db)
          .setTitle(`📊 Tình trạng hệ thống • ${config.brandName}`)
          .addFields(
            { name: 'Thời gian chạy', value: formatDuration(Date.now() - startedAt), inline: true },
            { name: 'Độ trễ', value: `${interaction.client.ws.ping} ms`, inline: true },
            {
              name: 'Lưu dữ liệu',
              value: storage.getMode() === 'mongo' ? 'MongoDB (vĩnh viễn)' : 'File data.json',
              inline: true,
            },
            {
              name: 'Chống raid',
              value: raidMs > 0 ? `🚨 Đang bật (còn ${formatDuration(raidMs)})` : '✅ Trực chiến',
              inline: true,
            },
            { name: 'Anti-nuke & Giả mạo', value: config.antiNuke.enabled ? '✅ Trực chiến' : '❌ Tắt', inline: true },
            { name: 'Lọc từ cấm', value: config.moderation.enabled ? '✅ Đang bật' : '❌ Tắt', inline: true },
            { name: 'AI Quản Gia Hổ Báo', value: aiMode, inline: true },
            { name: 'Nhiệt kế Room War', value: `${heat.status} (${heat.msgPerMin} tin/p)`, inline: true },
            { name: 'Đặc quyền VIP 5-10', value: config.vipPerks.enabled ? '✅ Đang bật' : '❌ Tắt', inline: true }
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

module.exports = { registerCommands, handleInteraction, buildCommands };
