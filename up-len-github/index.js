require('dotenv').config();
const http = require('http');
const { Client, Events, GatewayIntentBits, Partials } = require('discord.js');

const storage = require('./storage');
const logger = require('./logger');
const moderation = require('./moderation');
const protection = require('./protection');
const antinuke = require('./antinuke');
const vip = require('./vip');
const voice = require('./voice');
const activity = require('./activity');
const polls = require('./polls');
const vipPerks = require('./vipPerks');
const impersonation = require('./impersonation');
const butler = require('./butler');
const thermometer = require('./thermometer');
const commands = require('./commands');

const { DISCORD_TOKEN, CLIENT_ID, CHANNEL_ID } = process.env;

if (!DISCORD_TOKEN || !CLIENT_ID || !CHANNEL_ID) {
  console.error('Thiếu DISCORD_TOKEN, CLIENT_ID hoặc CHANNEL_ID trong file .env');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildModeration,
  ],
  partials: [Partials.GuildMember, Partials.Message],
});

logger.init(client);
voice.init(client);

// Chạy hàm an toàn, lỗi sẽ được ghi lại chứ không làm sập bot
function safe(name, fn) {
  return async (...args) => {
    try {
      await fn(...args);
    } catch (err) {
      console.error(`Lỗi ở ${name}:`, err);
    }
  };
}

// ===================== KHI BOT ONLINE =====================
client.once(Events.ClientReady, async (readyClient) => {
  console.log(`Bot đã online với tên: ${readyClient.user.tag}`);

  for (const guild of readyClient.guilds.cache.values()) {
    try {
      await guild.members.fetch();
      console.log(`Đã đồng bộ danh sách thành viên cho server: ${guild.name}`);
      // Quét chống giả mạo Admin ngay khi khởi động
      for (const m of guild.members.cache.values()) {
        await impersonation.checkMember(m);
      }
    } catch (err) {
      console.error(`Không thể fetch thành viên của ${guild.name}:`, err.message);
    }
  }

  const totalWords = moderation.rebuild();
  activity.initVoiceTracking(readyClient);
  polls.restoreActivePolls(readyClient);
  await voice.join();

  try {
    await commands.registerCommands(readyClient);
  } catch (err) {
    console.error('Lỗi đăng ký slash command:', err);
  }

  await logger.log(
    'success',
    '✅ Bot v3.0 đã khởi động hoàn tất',
    [
      `**Bot:** ${readyClient.user.tag}`,
      `**Từ cấm đang áp dụng:** ${totalWords}`,
      `**AI Quản Gia:** ${process.env.GEMINI_API_KEY ? 'Gemini AI + Não Nội Bộ' : 'Não Quản Gia Nội Bộ'}`,
      `**Lưu dữ liệu:** ${storage.getMode() === 'mongo' ? 'MongoDB (vĩnh viễn)' : 'File data.json'}`,
    ].join('\n')
  );
});

// ===================== TIN NHẮN =====================
client.on(
  Events.MessageCreate,
  safe('MessageCreate', async (message) => {
    if (message.member) {
      await impersonation.checkMember(message.member);
    }
    if (await protection.handleMessage(message)) return;
    if (await moderation.handleMessage(message)) return;

    // Tin nhắn hợp lệ -> ghi nhận hoạt động, đặc quyền VIP, nhiệt kế room war & AI Quản Gia
    activity.onMessage(message);
    await vipPerks.onMessage(message);
    await thermometer.onMessage(message);
    await butler.handleMessage(message);
  })
);

client.on(
  Events.MessageUpdate,
  safe('MessageUpdate', async (oldMessage, newMessage) => {
    const msg = newMessage.partial ? await newMessage.fetch().catch(() => null) : newMessage;
    if (!msg || oldMessage.content === msg.content) return;
    if (await protection.handleMessage(msg, { isEdit: true })) return;
    await moderation.handleMessage(msg);
  })
);

// ===================== THÀNH VIÊN =====================
client.on(
  Events.GuildMemberAdd,
  safe('GuildMemberAdd', async (member) => {
    if (await protection.handleJoin(member)) return;
    await impersonation.checkMember(member);
    await vip.sendWelcome(member);
  })
);

client.on(
  Events.GuildMemberUpdate,
  safe('GuildMemberUpdate', async (oldMember, newMember) => {
    await impersonation.checkMember(newMember);
    await vip.handleMemberUpdate(oldMember, newMember);
    await vipPerks.onMemberUpdate(oldMember, newMember);
  })
);

// ===================== ANTI-NUKE =====================
client.on(Events.ChannelDelete, (channel) => antinuke.onChannelDelete(channel));
client.on(Events.GuildRoleDelete, (role) => antinuke.onRoleDelete(role));
client.on(Events.GuildAuditLogEntryCreate, safe('AuditLog', antinuke.handleAuditLog));

// ===================== LỆNH, NÚT BẤM, MODAL & VOICE =====================
client.on(Events.InteractionCreate, safe('InteractionCreate', commands.handleInteraction));
client.on(
  Events.VoiceStateUpdate,
  safe('VoiceStateUpdate', async (oldState, newState) => {
    voice.onVoiceStateUpdate(oldState, newState);
    activity.onVoiceStateUpdate(oldState, newState);
    await vipPerks.onVoiceJoin(oldState, newState);
  })
);

// ===================== THEO DÕI KẾT NỐI / LỖI =====================
client.on(Events.ShardDisconnect, (event) => {
  console.warn(`Bot mất kết nối với Discord (mã ${event.code}).`);
});
client.on(Events.ShardResume, () => {
  logger.log('info', '🔄 Bot đã kết nối lại với Discord', 'Bot vừa bị rớt mạng và đã tự kết nối lại.');
});
client.on(Events.Error, (err) => {
  logger.log('danger', '❌ Lỗi Discord', String(err && err.message ? err.message : err).slice(0, 1500));
});

process.on('unhandledRejection', (err) => {
  console.error('unhandledRejection:', err);
  logger.log('danger', '❌ Lỗi trong bot', String(err && err.stack ? err.stack : err).slice(0, 1500));
});
process.on('uncaughtException', (err) => {
  console.error('uncaughtException:', err);
  logger.log('danger', '❌ Lỗi nghiêm trọng', String(err && err.stack ? err.stack : err).slice(0, 1500));
});

async function shutdown(signal) {
  console.log(`Nhận tín hiệu ${signal}, đang lưu dữ liệu và tắt bot...`);
  await logger.log('warn', '⏹️ Bot đang tắt', `Render/hosting yêu cầu tắt bot (${signal}).`);
  await storage.saveNow().catch(() => {});
  client.destroy();
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// ===================== KHỞI ĐỘNG =====================
(async () => {
  await storage.init();
  await client.login(DISCORD_TOKEN);
})();

// Mở HTTP port nhỏ để tương thích với Render Web Service và dịch vụ ping giữ bot thức
const port = process.env.PORT;
if (port) {
  http
    .createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(client.isReady() ? 'STEEL WARRIOR Bot v3.0 is running!' : 'STEEL WARRIOR Bot is starting...');
    })
    .listen(port, () => {
      console.log(`Health-check server đang lắng nghe ở port ${port}`);
    });
}
