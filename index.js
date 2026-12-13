require('dotenv').config();
const http = require('http');
const {
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  Partials,
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder,
} = require('discord.js');
const config = require('./config');

const { DISCORD_TOKEN, CLIENT_ID, CHANNEL_ID } = process.env;

if (!DISCORD_TOKEN || !CLIENT_ID || !CHANNEL_ID) {
  console.error('Thiếu DISCORD_TOKEN, CLIENT_ID hoặc CHANNEL_ID trong file .env');
  process.exit(1);
}

const vipRoleIds = new Set(config.vipRoles.map((r) => r.id));

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
  partials: [Partials.GuildMember],
});

/**
 * Tạo Embed cảm ơn giống mẫu khi thành viên nhận được role VIP.
 * @param {import('discord.js').GuildMember} member
 * @param {import('discord.js').Role} role
 */
function buildVipEmbed(member, role) {
  const description = [
    `### ${config.brandName} \`${config.thankYouTitle}\``,
    `**+1** ${config.vipEmoji} <@&${role.id}> <@${member.id}>`,
    `*${config.brandName} đã nhận được ủng hộ từ <@${member.id}>. Cảm ơn nhiều nhé!*`,
  ].join('\n');

  const embed = new EmbedBuilder()
    .setColor(config.embedColor)
    .setDescription(description)
    .setImage(config.gifUrl);

  const guildIcon = member.guild.iconURL({ size: 256 });
  if (guildIcon) {
    embed.setThumbnail(guildIcon);
  }

  return embed;
}

/**
 * Gửi Embed thông báo vào kênh cấu hình.
 * @param {import('discord.js').GuildMember} member
 * @param {import('discord.js').Role} role
 */
async function sendVipThankYou(member, role) {
  const channel = await member.guild.channels.fetch(CHANNEL_ID).catch(() => null);
  if (!channel || !channel.isTextBased()) {
    console.error(`Không tìm thấy kênh text với ID: ${CHANNEL_ID}`);
    return false;
  }

  const embed = buildVipEmbed(member, role);
  await channel.send({
    content: `<@${member.id}>`,
    embeds: [embed],
    allowedMentions: { users: [member.id] },
  });
  return true;
}

async function registerCommands() {
  const testVipCommand = new SlashCommandBuilder()
    .setName('test-vip')
    .setDescription('Gửi thử thông báo cảm ơn VIP vào kênh đã cài đặt')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((option) =>
      option
        .setName('vip')
        .setDescription('Chọn cấp VIP muốn test')
        .setRequired(true)
        .addChoices(
          ...config.vipRoles.map((r) => ({ name: r.name, value: r.id }))
        )
    )
    .addUserOption((option) =>
      option
        .setName('member')
        .setDescription('Thành viên nhận VIP (mặc định là bạn)')
        .setRequired(false)
    );

  const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);
  await rest.put(Routes.applicationCommands(CLIENT_ID), {
    body: [testVipCommand.toJSON()],
  });
  console.log('Đã đăng ký lệnh /test-vip.');
}

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`Bot đã online với tên: ${readyClient.user.tag}`);

  // Cache toàn bộ thành viên khi khởi động để sự kiện cấp role (GuildMemberUpdate) luôn bắt chính xác
  for (const guild of readyClient.guilds.cache.values()) {
    try {
      await guild.members.fetch();
      console.log(`Đã đồng bộ danh sách thành viên cho server: ${guild.name}`);
    } catch (err) {
      console.error(`Không thể fetch thành viên của ${guild.name}:`, err);
    }
  }

  try {
    await registerCommands();
  } catch (err) {
    console.error('Lỗi đăng ký slash command:', err);
  }
});

client.on(Events.GuildMemberUpdate, async (oldMember, newMember) => {
  try {
    const addedRoles = newMember.roles.cache.filter(
      (role) => !oldMember.roles.cache.has(role.id) && vipRoleIds.has(role.id)
    );

    if (addedRoles.size === 0) return;

    for (const role of addedRoles.values()) {
      await sendVipThankYou(newMember, role);
      console.log(
        `Đã gửi thông báo VIP (${role.name}) cho ${newMember.user.tag}`
      );
    }
  } catch (err) {
    console.error('Lỗi khi xử lý GuildMemberUpdate:', err);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName !== 'test-vip') return;

  try {
    await interaction.deferReply({ ephemeral: true });
    const roleId = interaction.options.getString('vip', true);
    const targetUser = interaction.options.getUser('member') ?? interaction.user;

    const member = await interaction.guild.members.fetch(targetUser.id);
    const role = await interaction.guild.roles.fetch(roleId);

    if (!role) {
      await interaction.editReply(`Không tìm thấy role có ID \`${roleId}\` trong server.`);
      return;
    }

    const sent = await sendVipThankYou(member, role);
    if (sent) {
      await interaction.editReply(
        `Đã gửi thông báo test cho <@${member.id}> với role <@&${role.id}> vào <#${CHANNEL_ID}>.`
      );
    } else {
      await interaction.editReply(
        `Không thể gửi vào kênh <#${CHANNEL_ID}>. Hãy kiểm tra ID kênh và quyền của bot.`
      );
    }
  } catch (err) {
    console.error('Lỗi khi chạy /test-vip:', err);
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply('Có lỗi xảy ra khi gửi thông báo test.');
    }
  }
});

client.login(DISCORD_TOKEN);

// Mở HTTP port nhỏ để tương thích với Render Web Service (tránh lỗi port timeout)
const port = process.env.PORT;
if (port) {
  http
    .createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('STEEL WARRIOR Bot is running!');
    })
    .listen(port, () => {
      console.log(`Health-check server đang lắng nghe ở port ${port}`);
    });
}
