// Bầu Chọn Có Thanh Phần Trăm & Ưu Tiên Phiếu VIP (/binhchon)
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
} = require('discord.js');
const config = require('./config');
const storage = require('./storage');
const vip = require('./vip');
const logger = require('./logger');

const ephemeral = { flags: MessageFlags.Ephemeral };
const NUMBER_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'];
const pollTimers = new Map();

function getPolls() {
  return storage.get('polls', {});
}

function savePolls(polls) {
  storage.set('polls', polls);
}

/** Tính số phiếu của thành viên dựa trên cấp VIP */
function getVoteWeight(member, useVipWeight) {
  if (!useVipWeight) return { weight: 1, label: '1 phiếu' };
  const w = config.pollWeights || { normal: 1, vip1_4: 2, vip5_7: 3, vip8_10: 5 };
  if (member.guild.ownerId === member.id) {
    return { weight: w.vip8_10, label: `${w.vip8_10} phiếu (Chủ Server)` };
  }
  const idx = vip.getHighestVipIndex([...member.roles.cache.keys()]);
  if (idx >= 7) return { weight: w.vip8_10, label: `${w.vip8_10} phiếu (${config.vipRoles[idx].name})` };
  if (idx >= 4) return { weight: w.vip5_7, label: `${w.vip5_7} phiếu (${config.vipRoles[idx].name})` };
  if (idx >= 0) return { weight: w.vip1_4, label: `${w.vip1_4} phiếu (${config.vipRoles[idx].name})` };
  return { weight: w.normal, label: `${w.normal} phiếu (Thành viên)` };
}

function renderProgressBar(votes, totalVotes, length = 12) {
  const pct = totalVotes > 0 ? votes / totalVotes : 0;
  const filled = Math.round(pct * length);
  return `${'█'.repeat(filled)}${'░'.repeat(length - filled)} **${Math.round(pct * 100)}%**`;
}

function buildPollMessage(poll) {
  const totals = poll.options.map(() => 0);
  const headcounts = poll.options.map(() => 0);
  let grandTotal = 0;
  const voterCount = Object.keys(poll.votes || {}).length;

  for (const v of Object.values(poll.votes || {})) {
    if (totals[v.choice] !== undefined) {
      totals[v.choice] += v.weight;
      headcounts[v.choice] += 1;
      grandTotal += v.weight;
    }
  }

  let maxVote = -1;
  for (const t of totals) if (t > maxVote) maxVote = t;

  const lines = poll.options.map((opt, idx) => {
    const isWinner = poll.closed && grandTotal > 0 && totals[idx] === maxVote;
    const crown = isWinner ? ' 🏆' : '';
    return (
      `${NUMBER_EMOJIS[idx]} **${opt}**${crown}\n` +
      `\`${renderProgressBar(totals[idx], grandTotal).replace(/\*\*/g, '')}\` — **${totals[idx]} điểm phiếu** *(${headcounts[idx]} người)*`
    );
  });

  const weightNote = poll.vipWeighted
    ? '👑 **Chế độ Phiếu Đại Gia:** Thường `x1` • VIP 1-4 `x2` • VIP 5-7 `x3` • VIP 8-10 `x5`'
    : '⚖️ **Chế độ Đồng Đều:** Mọi người đều `1 phiếu` như nhau';

  const timeNote = poll.closed
    ? '🔒 **Bình chọn đã kết thúc!**'
    : `⏳ Kết thúc: <t:${Math.floor(poll.endsAt / 1000)}:R> (<t:${Math.floor(poll.endsAt / 1000)}:t>)`;

  const embed = new EmbedBuilder()
    .setColor(poll.closed ? 0x95a5a6 : 0xf1c40f)
    .setAuthor({ name: `🗳️ BIỂU QUYẾT QUÂN ĐOÀN • ${config.brandName}` })
    .setTitle(poll.question)
    .setDescription(`${lines.join('\n\n')}\n\n${weightNote}\n${timeNote}`)
    .setFooter({
      text: `Tổng người tham gia: ${voterCount} người (${grandTotal} tổng điểm phiếu)`,
    })
    .setTimestamp();

  if (poll.closed) {
    return { embeds: [embed], components: [] };
  }

  const voteRow = new ActionRowBuilder();
  poll.options.forEach((opt, idx) => {
    voteRow.addComponents(
      new ButtonBuilder()
        .setCustomId(`poll:v:${poll.id}:${idx}`)
        .setEmoji(NUMBER_EMOJIS[idx])
        .setLabel(opt.slice(0, 40))
        .setStyle(ButtonStyle.Primary)
    );
  });

  const adminRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`poll:end:${poll.id}`)
      .setLabel('🔒 Chốt kết quả sớm (Admin)')
      .setStyle(ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [voteRow, adminRow] };
}

/** Tạo cuộc bình chọn mới */
async function createPoll(interaction) {
  const question = interaction.options.getString('cauhoi', true).trim();
  const rawOpts = [
    interaction.options.getString('luachon1', true),
    interaction.options.getString('luachon2', true),
    interaction.options.getString('luachon3'),
    interaction.options.getString('luachon4'),
    interaction.options.getString('luachon5'),
  ]
    .map((s) => (s ? s.trim() : ''))
    .filter(Boolean);

  const minutes = interaction.options.getInteger('phut') || 60;
  const vipWeighted = interaction.options.getBoolean('uutien_vip') ?? true;

  const pollId = Date.now().toString(36);
  const poll = {
    id: pollId,
    guildId: interaction.guildId,
    channelId: interaction.channelId,
    messageId: null,
    creatorId: interaction.user.id,
    question,
    options: rawOpts,
    vipWeighted,
    createdAt: Date.now(),
    endsAt: Date.now() + minutes * 60_000,
    closed: false,
    votes: {}, // userId -> { choice, weight }
  };

  const payload = buildPollMessage(poll);
  const reply = await interaction.reply({ ...payload, fetchReply: true });
  poll.messageId = reply.id;

  const polls = getPolls();
  polls[pollId] = poll;
  savePolls(polls);

  schedulePollClose(interaction.client, poll);
  await logger.log(
    'info',
    '🗳️ Mở bình chọn mới',
    `<@${interaction.user.id}> mở bình chọn **"${question}"** tại <#${interaction.channelId}> (${minutes} phút).`
  );
}

async function closePoll(client, pollId) {
  if (pollTimers.has(pollId)) {
    clearTimeout(pollTimers.get(pollId));
    pollTimers.delete(pollId);
  }

  const polls = getPolls();
  const poll = polls[pollId];
  if (!poll || poll.closed) return;

  poll.closed = true;
  savePolls(polls);

  const channel = await client.channels.fetch(poll.channelId).catch(() => null);
  if (channel && channel.isTextBased() && poll.messageId) {
    const msg = await channel.messages.fetch(poll.messageId).catch(() => null);
    if (msg) {
      await msg.edit(buildPollMessage(poll)).catch(() => {});
    }
  }
}

function schedulePollClose(client, poll) {
  if (poll.closed) return;
  const remaining = poll.endsAt - Date.now();
  if (remaining <= 0) {
    closePoll(client, poll.id);
    return;
  }
  // setTimeout tối đa ~24.8 ngày (max 1440 phút = 1 ngày nên luôn an toàn)
  const timer = setTimeout(() => closePoll(client, poll.id), Math.min(remaining, 2_000_000_000));
  timer.unref();
  pollTimers.set(poll.id, timer);
}

/** Khôi phục bộ đếm giờ cho các cuộc bình chọn đang mở khi bot bật lại */
function restoreActivePolls(client) {
  const polls = getPolls();
  for (const poll of Object.values(polls)) {
    if (!poll.closed) schedulePollClose(client, poll);
  }
}

/** Xử lý khi thành viên bấm nút bỏ phiếu hoặc Admin bấm kết thúc */
async function handleButton(interaction) {
  if (!interaction.isButton() || !interaction.customId.startsWith('poll:')) return false;

  const parts = interaction.customId.split(':');
  const action = parts[1];
  const pollId = parts[2];

  const polls = getPolls();
  const poll = polls[pollId];
  if (!poll) {
    await interaction.reply({ ...ephemeral, content: '⚠️ Cuộc bình chọn này không còn tồn tại trong dữ liệu.' });
    return true;
  }

  if (action === 'end') {
    if (
      !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) &&
      interaction.user.id !== poll.creatorId
    ) {
      await interaction.reply({ ...ephemeral, content: '⛔ Chỉ Quản trị viên mới được chốt kết quả sớm.' });
      return true;
    }
    poll.closed = true;
    savePolls(polls);
    if (pollTimers.has(pollId)) {
      clearTimeout(pollTimers.get(pollId));
      pollTimers.delete(pollId);
    }
    await interaction.update(buildPollMessage(poll));
    return true;
  }

  if (action === 'v') {
    if (poll.closed || Date.now() >= poll.endsAt) {
      poll.closed = true;
      savePolls(polls);
      await interaction.update(buildPollMessage(poll));
      return true;
    }

    const choiceIdx = parseInt(parts[3], 10);
    const member =
      interaction.member || (await interaction.guild.members.fetch(interaction.user.id).catch(() => null));
    if (!member) return true;

    const { weight, label } = getVoteWeight(member, poll.vipWeighted);
    const prev = poll.votes[member.id];

    if (prev && prev.choice === choiceIdx) {
      delete poll.votes[member.id];
      savePolls(polls);
      await interaction.update(buildPollMessage(poll));
      await interaction.followUp({ ...ephemeral, content: '↩️ Bạn đã rút lại phiếu bầu của mình.' });
      return true;
    }

    poll.votes[member.id] = { choice: choiceIdx, weight };
    savePolls(polls);
    await interaction.update(buildPollMessage(poll));
    await interaction.followUp({
      ...ephemeral,
      content: `✅ Đã ghi nhận lựa chọn **${poll.options[choiceIdx]}** với sức nặng **${label}**!`,
    });
    return true;
  }

  return false;
}

module.exports = { createPoll, handleButton, restoreActivePolls, getVoteWeight };
