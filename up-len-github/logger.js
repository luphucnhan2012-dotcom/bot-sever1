// Gửi nhật ký hoạt động của bot vào kênh log
const { EmbedBuilder } = require('discord.js');
const config = require('./config');

const COLORS = {
  info: 0x3498db,
  success: 0x2ecc71,
  warn: 0xf39c12,
  danger: 0xe74c3c,
  vip: 0xf1c40f,
};

let client = null;

function init(discordClient) {
  client = discordClient;
}

/**
 * Gửi 1 dòng log vào kênh log.
 * @param {'info'|'success'|'warn'|'danger'|'vip'} type
 * @param {string} title
 * @param {string} [description]
 * @param {{ fields?: {name:string,value:string,inline?:boolean}[], content?: string }} [extra]
 */
async function log(type, title, description = '', extra = {}) {
  const prefix = `[LOG][${type}] ${title}`;
  console.log(description ? `${prefix} - ${description.replace(/\n/g, ' | ')}` : prefix);

  const channelId = process.env.LOG_CHANNEL_ID || config.logChannelId;
  if (!client || !client.isReady() || !channelId) return;

  try {
    const channel = await client.channels.fetch(channelId).catch(() => null);
    if (!channel || !channel.isTextBased()) return;

    const embed = new EmbedBuilder()
      .setColor(COLORS[type] || COLORS.info)
      .setTitle(title.slice(0, 256))
      .setTimestamp();
    if (description) embed.setDescription(description.slice(0, 4000));
    if (extra.fields && extra.fields.length) embed.addFields(extra.fields.slice(0, 25));

    await channel.send({
      content: extra.content || undefined,
      embeds: [embed],
      allowedMentions: { parse: [], users: extra.pingUserIds || [] },
    });
  } catch (err) {
    console.error('[LOG] Không gửi được log:', err.message);
  }
}

module.exports = { init, log };
