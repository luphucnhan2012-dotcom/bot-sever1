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
const {
  joinVoiceChannel,
  VoiceConnectionStatus,
  entersState,
} = require('@discordjs/voice');
const config = require('./config');
const badWords = require('./badwords');

const { DISCORD_TOKEN, CLIENT_ID, CHANNEL_ID } = process.env;

if (!DISCORD_TOKEN || !CLIENT_ID || !CHANNEL_ID) {
  console.error('Thiếu DISCORD_TOKEN, CLIENT_ID hoặc CHANNEL_ID trong file .env');
  process.exit(1);
}

const vipRoleIds = new Set(config.vipRoles.map((r) => r.id));

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.GuildMember],
});

// ===================== KIỂM DUYỆT TIN NHẮN =====================
function normalizeText(text) {
  return text.normalize('NFC').toLowerCase();
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

const badWordPatterns = [...new Set(badWords.map((w) => normalizeText(w.trim())).filter(Boolean))]
  .sort((a, b) => b.length - a.length)
  .map((w) => escapeRegex(w).replace(/\s+/g, '\\s+'));

// So khớp nguyên từ: trước/sau từ cấm không được là chữ cái hoặc số
const badWordRegex = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${badWordPatterns.join('|')})(?![\\p{L}\\p{N}])`,
  'iu'
);

// Đếm số lần vi phạm theo từng thành viên (reset khi bot khởi động lại)
const violationCounts = new Map();

async function handleModeration(message) {
  const mod = config.moderation;
  if (!mod || !mod.enabled) return;
  if (!message.inGuild() || message.author?.bot || message.system) return;

  const exempt = mod.exemptChannelIds || [];
  if (
    exempt.includes(message.channelId) ||
    (message.channel.isThread() && exempt.includes(message.channel.parentId))
  ) {
    return;
  }

  const content = normalizeText(message.content || '');
  if (!content || !badWordRegex.test(content)) return;

  const member =
    message.member ?? (await message.guild.members.fetch(message.author.id).catch(() => null));
  if (!member) return;
  if (mod.ignoreAdmins && member.permissions.has(PermissionFlagsBits.Administrator)) return;

  await message.delete().catch((err) => console.error('Không xóa được tin nhắn:', err.message));

  const key = `${message.guildId}:${member.id}`;
  const count = (violationCounts.get(key) || 0) + 1;
  violationCounts.set(key, count);

  const step = mod.punishments[Math.min(count, mod.punishments.length) - 1];
  let notice;

  if (step.timeoutMs > 0) {
    try {
      await member.timeout(step.timeoutMs, `Dùng từ ngữ cấm - vi phạm lần ${count}`);
      notice = `🔇 <@${member.id}> vi phạm lần **${count}**: tin nhắn đã bị xóa và bị **mute ${step.label}** vì dùng từ ngữ cấm.`;
    } catch (err) {
      console.error('Không mute được thành viên:', err.message);
      notice = `⚠️ <@${member.id}> vi phạm lần **${count}**: tin nhắn đã bị xóa (bot không đủ quyền để mute).`;
    }
  } else {
    notice = `⚠️ <@${member.id}> vui lòng không dùng từ ngữ thô tục! Tin nhắn đã bị xóa. Lần sau sẽ bị **mute**.`;
  }

  console.log(`[Kiểm duyệt] ${member.user.tag} vi phạm lần ${count} tại #${message.channel.name}`);

  const sent = await message.channel
    .send({ content: notice, allowedMentions: { users: [member.id] } })
    .catch(() => null);
  if (sent && mod.noticeDeleteAfterMs > 0) {
    setTimeout(() => sent.delete().catch(() => {}), mod.noticeDeleteAfterMs);
  }
}

client.on(Events.MessageCreate, (message) => {
  handleModeration(message).catch((err) => console.error('Lỗi kiểm duyệt:', err));
});

client.on(Events.MessageUpdate, async (oldMessage, newMessage) => {
  try {
    const msg = newMessage.partial ? await newMessage.fetch() : newMessage;
    if (oldMessage.content === msg.content) return;
    await handleModeration(msg);
  } catch (err) {
    console.error('Lỗi kiểm duyệt (sửa tin nhắn):', err);
  }
});
// ===============================================================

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

let rejoiningVoice = false;

/**
 * Tự động cho bot vào ngồi ở phòng Voice cấu hình để theo dõi trạng thái online.
 */
async function joinConfiguredVoiceRoom() {
  const voiceChannelId = process.env.VOICE_CHANNEL_ID || config.voiceChannelId;
  if (!voiceChannelId) return;

  try {
    const channel = await client.channels.fetch(voiceChannelId).catch(() => null);
    if (!channel || !channel.isVoiceBased()) {
      console.error(`Không tìm thấy phòng Voice với ID: ${voiceChannelId}`);
      return;
    }

    const connection = joinVoiceChannel({
      channelId: channel.id,
      guildId: channel.guild.id,
      adapterCreator: channel.guild.voiceAdapterCreator,
      selfMute: true,
      selfDeaf: true,
    });

    connection.on(VoiceConnectionStatus.Disconnected, async () => {
      try {
        await Promise.race([
          entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
          entersState(connection, VoiceConnectionStatus.Connecting, 5_000),
        ]);
      } catch {
        connection.destroy();
        scheduleVoiceRejoin();
      }
    });

    console.log(`Bot đã vào phòng Voice: ${channel.name} (${channel.id})`);
  } catch (err) {
    console.error('Lỗi khi vào phòng Voice:', err);
  }
}

function scheduleVoiceRejoin() {
  if (rejoiningVoice) return;
  rejoiningVoice = true;
  setTimeout(async () => {
    rejoiningVoice = false;
    await joinConfiguredVoiceRoom();
  }, 5_000);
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

  await joinConfiguredVoiceRoom();

  try {
    await registerCommands();
  } catch (err) {
    console.error('Lỗi đăng ký slash command:', err);
  }
});

client.on(Events.VoiceStateUpdate, (oldState, newState) => {
  if (newState.member?.id !== client.user?.id) return;
  const voiceChannelId = process.env.VOICE_CHANNEL_ID || config.voiceChannelId;
  if (!voiceChannelId) return;

  // Nếu bot bị kick/rớt khỏi phòng voice, tự động vào lại sau 5 giây
  if (oldState.channelId && !newState.channelId) {
    scheduleVoiceRejoin();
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
