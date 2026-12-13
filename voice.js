// Bot tự vào phòng Voice ngồi 24/7 và tự vào lại khi bị rớt
const { joinVoiceChannel, VoiceConnectionStatus, entersState } = require('@discordjs/voice');
const config = require('./config');
const logger = require('./logger');

let client = null;
let rejoining = false;

function getVoiceChannelId() {
  return process.env.VOICE_CHANNEL_ID || config.voiceChannelId;
}

async function join() {
  const voiceChannelId = getVoiceChannelId();
  if (!client || !voiceChannelId) return;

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
        scheduleRejoin();
      }
    });

    console.log(`Bot đã vào phòng Voice: ${channel.name} (${channel.id})`);
  } catch (err) {
    console.error('Lỗi khi vào phòng Voice:', err);
  }
}

function scheduleRejoin() {
  if (rejoining) return;
  rejoining = true;
  logger.log('warn', '🔌 Bot bị rớt khỏi phòng Voice', 'Sẽ tự vào lại sau 5 giây.');
  setTimeout(async () => {
    rejoining = false;
    await join();
  }, 5_000);
}

function init(discordClient) {
  client = discordClient;
}

function onVoiceStateUpdate(oldState, newState) {
  if (!client || newState.member?.id !== client.user?.id) return;
  if (!getVoiceChannelId()) return;
  if (oldState.channelId && !newState.channelId) scheduleRejoin();
}

module.exports = { init, join, onVoiceStateUpdate };
