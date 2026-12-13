// Tạo Bảng Thông Báo Chuyên Nghiệp dưới tên Bot (/thongbao) thông qua biểu mẫu Modal
const {
  ActionRowBuilder,
  EmbedBuilder,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  TextInputBuilder,
  TextInputStyle,
} = require('discord.js');
const config = require('./config');
const logger = require('./logger');

const ephemeral = { flags: MessageFlags.Ephemeral };

function parseColor(input) {
  if (!input) return 0xf1c40f;
  const cleaned = input.trim().replace(/^#/, '').replace(/^0x/i, '');
  if (/^[0-9a-f]{6}$/i.test(cleaned)) {
    return parseInt(cleaned, 16);
  }
  return 0xf1c40f;
}

/** Mở form nhập nội dung thông báo khi Admin gõ /thongbao */
async function openAnnounceModal(interaction) {
  const targetChannel = interaction.options.getChannel('kenh') || interaction.channel;
  const pingChoice = interaction.options.getString('tag') || 'none';
  const pingRole = interaction.options.getRole('role');

  let pingMeta = 'none';
  if (pingChoice === 'everyone') pingMeta = 'everyone';
  else if (pingChoice === 'here') pingMeta = 'here';
  else if (pingRole) pingMeta = `role:${pingRole.id}`;

  const modal = new ModalBuilder()
    .setCustomId(`ann:${targetChannel.id}:${pingMeta}`)
    .setTitle('📢 Đăng Thông Báo STEEL WARRIOR');

  const titleInput = new TextInputBuilder()
    .setCustomId('title')
    .setLabel('Tiêu đề thông báo')
    .setPlaceholder('VD: 🔥 THÔNG BÁO CẬP NHẬT SỰ KIỆN TUẦN NÀY')
    .setStyle(TextInputStyle.Short)
    .setMaxLength(200)
    .setRequired(true);

  const bodyInput = new TextInputBuilder()
    .setCustomId('body')
    .setLabel('Nội dung chi tiết (xuống dòng thoải mái)')
    .setPlaceholder('Nhập nội dung thông báo, hỗ trợ in đậm **chữ**, gạch đầu dòng...')
    .setStyle(TextInputStyle.Paragraph)
    .setMaxLength(3800)
    .setRequired(true);

  const imageInput = new TextInputBuilder()
    .setCustomId('image')
    .setLabel('Link ảnh hoặc GIF đính kèm (bỏ trống được)')
    .setPlaceholder('https://... (link .png, .jpg, .gif)')
    .setStyle(TextInputStyle.Short)
    .setRequired(false);

  const colorInput = new TextInputBuilder()
    .setCustomId('color')
    .setLabel('Mã màu viền Hex (bỏ trống = vàng kim #F1C40F)')
    .setPlaceholder('VD: #FF0055 hoặc #00FF99')
    .setStyle(TextInputStyle.Short)
    .setMaxLength(10)
    .setRequired(false);

  modal.addComponents(
    new ActionRowBuilder().addComponents(titleInput),
    new ActionRowBuilder().addComponents(bodyInput),
    new ActionRowBuilder().addComponents(imageInput),
    new ActionRowBuilder().addComponents(colorInput)
  );

  await interaction.showModal(modal);
}

/** Xử lý khi Admin bấm Gửi trên form Modal */
async function handleModalSubmit(interaction) {
  if (!interaction.isModalSubmit() || !interaction.customId.startsWith('ann:')) return false;
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({ ...ephemeral, content: '⛔ Chỉ Quản trị viên mới được đăng thông báo.' });
    return true;
  }

  await interaction.deferReply(ephemeral);
  const parts = interaction.customId.split(':');
  const channelId = parts[1];
  const pingMeta = parts.slice(2).join(':');

  const channel = await interaction.guild.channels.fetch(channelId).catch(() => null);
  if (!channel || !channel.isTextBased()) {
    await interaction.editReply('❌ Không tìm thấy kênh văn bản để gửi thông báo.');
    return true;
  }

  const title = interaction.fields.getTextInputValue('title').trim();
  const body = interaction.fields.getTextInputValue('body').trim();
  const image = (interaction.fields.getTextInputValue('image') || '').trim();
  const colorRaw = (interaction.fields.getTextInputValue('color') || '').trim();

  const embed = new EmbedBuilder()
    .setColor(parseColor(colorRaw))
    .setAuthor({
      name: `${config.brandName} • THÔNG BÁO CHÍNH THỨC`,
      iconURL: interaction.guild.iconURL({ size: 128 }) || undefined,
    })
    .setTitle(title)
    .setDescription(body)
    .setFooter({
      text: `Ban Quản Trị ${interaction.guild.name} • Đăng bởi ${interaction.user.username}`,
      iconURL: interaction.user.displayAvatarURL({ size: 64 }),
    })
    .setTimestamp();

  const guildIcon = interaction.guild.iconURL({ size: 256 });
  if (guildIcon) embed.setThumbnail(guildIcon);
  if (/^https?:\/\/\S+/i.test(image)) {
    embed.setImage(image);
  }

  let content;
  let allowedMentions = { parse: [] };
  if (pingMeta === 'everyone') {
    content = '@everyone';
    allowedMentions = { parse: ['everyone'] };
  } else if (pingMeta === 'here') {
    content = '@here';
    allowedMentions = { parse: ['everyone'] };
  } else if (pingMeta.startsWith('role:')) {
    const roleId = pingMeta.slice(5);
    content = `<@&${roleId}>`;
    allowedMentions = { roles: [roleId] };
  }

  await channel.send({ content, embeds: [embed], allowedMentions });
  await logger.log(
    'info',
    '📢 Đã đăng bảng thông báo',
    `<@${interaction.user.id}> vừa đăng thông báo **${title}** tại <#${channel.id}>.`
  );

  await interaction.editReply(`✅ Đã đăng thông báo chuyên nghiệp vào kênh <#${channel.id}>!`);
  return true;
}

module.exports = { openAnnounceModal, handleModalSubmit };
