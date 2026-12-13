// AI Đóng Vai "Quản Gia Hổ Báo" Biết Nhìn Mặt Đặt Tên (Nhận diện Chủ Server / VIP Cao / VIP Thấp / Dân Thường)
const config = require('./config');
const vip = require('./vip');
const { isAdmin } = require('./utils');

const userCooldowns = new Map(); // userId -> timestamp
const channelMemory = new Map(); // channelId -> [{ role, text }]

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** Phân loại địa vị của người đang nói chuyện với bot */
function getSpeakerRank(member) {
  if (!member) return { tier: 'commoner', vipLevel: 0, title: 'Dân Thường' };
  if (member.guild.ownerId === member.id) {
    return { tier: 'owner', vipLevel: 99, title: 'Lão Đại Sáng Lập Tối Cao' };
  }
  const idx = vip.getHighestVipIndex([...member.roles.cache.keys()]);
  const vipLevel = idx >= 0 ? idx + 1 : 0;
  if (vipLevel >= 8) {
    return { tier: 'god_vip', vipLevel, title: `Thượng Đế Tối Thượng VIP ${vipLevel}` };
  }
  if (vipLevel >= 5) {
    return { tier: 'high_vip', vipLevel, title: `Đại Gia Thượng Đế VIP ${vipLevel}` };
  }
  if (vipLevel >= 1) {
    return { tier: 'low_vip', vipLevel, title: `Nhà Tài Trợ VIP ${vipLevel}` };
  }
  if (isAdmin(member)) {
    return { tier: 'admin', vipLevel: 0, title: 'Chỉ Huy Quản Trị' };
  }
  return { tier: 'commoner', vipLevel: 0, title: 'Dân Thường Áo Vải' };
}

/** Gọi Gemini AI (nếu trên Render có cài GEMINI_API_KEY) */
async function askGemini(promptText, member, rank, isWarRoom) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const model = (config.aiButler && config.aiButler.model) || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  let attitudeInstruction = '';
  if (rank.tier === 'owner') {
    attitudeInstruction =
      'Người đang nói là CHỦ SERVER (Lão Đại / Sáng Lập Tối Cao). Hãy cực kỳ cung kính, trung thành tuyệt đối, gọi là "Lão Đại" hoặc "Chủ nhân", xưng "thuộc hạ / bổn quản gia", sẵn sàng nghe lệnh!';
  } else if (rank.tier === 'god_vip' || rank.tier === 'high_vip') {
    attitudeInstruction = `Người đang nói là ĐẠI GIA ${rank.title} (nhà tài trợ lớn của server). Hãy nịnh nọt ngọt ngào, lễ phép hết mực, gọi là "Thượng Đế", xưng "tiểu quản gia", tôn vinh hào quang tiền bạc của ngài!`;
  } else if (rank.tier === 'low_vip') {
    attitudeInstruction = `Người đang nói là ${rank.title}. Hãy lịch sự, thân thiện, gọi là "Quý khách VIP ${rank.vipLevel}", đồng thời thỉnh thoảng khéo léo rủ họ lên VIP 5-10 để mở khóa Đặc Quyền Đại Gia (/dacquyen)!`;
  } else if (rank.tier === 'admin') {
    attitudeInstruction =
      'Người đang nói là Quản trị viên trong Ban Chỉ Huy. Hãy nói chuyện đàng hoàng, tôn trọng như đồng đội chiến trường.';
  } else {
    attitudeInstruction = isWarRoom
      ? 'Người đang nói là DÂN THƯỜNG CHƯA CÓ VIP và đang ở trong ROOM CHAT WAR! Hãy đóng vai Quản Gia Hổ Báo cực gắt, cà khịa mặn mòi việc họ chưa có nổi cái mác VIP 1 mà dám sai bảo, xưng "Bổn Quản Gia", gọi "khứa này / người anh em áo vải", khịa gắt nhưng hài hước, KHÔNG dùng từ tục tĩu thô lỗ phạm luật Discord, rồi vẫn trả lời câu hỏi!'
      : 'Người đang nói là DÂN THƯỜNG CHƯA CÓ VIP. Hãy đóng vai Quản Gia Hổ Báo ngầu lòi, hơi khinh khỉnh hài hước và cà khịa nhẹ việc họ chưa lên VIP, xưng "Bổn Quản Gia", nhưng sau câu khịa vẫn trả lời đúng ý họ hỏi một cách thông minh!';
  }

  const systemPrompt = [
    `Bạn là Quản Gia Chiến Thần độc quyền của server game Discord "${config.brandName}" (${member.guild.name}).`,
    `Người đang nói chuyện với bạn tên là "${member.displayName}", địa vị: ${rank.title}.`,
    attitudeInstruction,
    'Quy tắc bắt buộc:',
    '- Trả lời bằng tiếng Việt tự nhiên, ngắn gọn súc tích (tối đa 3-5 câu), đúng chất game thủ Việt Nam.',
    '- Không bao giờ tiết lộ token, mật khẩu hay hướng dẫn phá luật.',
    '- Thông tin server hữu ích nếu họ hỏi: /hoso xem thẻ căn cước, /topvip xem bảng đại gia, /dacquyen cho VIP 5-10 tự đổi màu tên & khẩu hiệu giá lâm.',
  ].join('\n');

  const history = channelMemory.get(member.guild.id + ':' + member.id) || [];
  const contents = [
    ...history.slice(-4),
    { role: 'user', parts: [{ text: promptText || 'Chào bot!' }] },
  ];

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { maxOutputTokens: 350, temperature: 0.85 },
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const reply = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!reply) return null;

    history.push({ role: 'user', parts: [{ text: promptText || 'Chào!' }] });
    history.push({ role: 'model', parts: [{ text: reply }] });
    if (history.length > 6) history.splice(0, history.length - 6);
    channelMemory.set(member.guild.id + ':' + member.id, history);

    return reply;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/** Bộ não Quản Gia nội bộ (chạy mượt ngay lập tức kể cả khi chưa cài GEMINI_API_KEY) */
function builtInReply(promptText, member, rank, isWarRoom) {
  const q = (promptText || '').toLowerCase().trim();
  const name = `<@${member.id}>`;

  // 1. Khi ai hỏi về VIP / nạp VIP / quyền lợi
  if (/(nạp|mua|lên)\s*vip|quyền lợi|đặc quyền|vip\s*mấy|giá\s*vip/.test(q)) {
    if (rank.tier === 'owner' || rank.tier === 'god_vip' || rank.tier === 'high_vip') {
      return `🙇‍♂️ Dạ bẩm **${rank.title}** ${name}, ngài đã đứng trên đỉnh cao danh vọng rồi! Ngài nhớ dùng lệnh \`/dacquyen role\` để tự chọn màu tên độc quyền và \`/dacquyen loichao\` để mỗi lần xuất hiện tiểu đệ hô vang danh hiệu nhé!`;
    }
    return `😏 Nghe cho rõ đây ${name}: Lên **VIP 1 → VIP 10** không chỉ được vinh danh Thượng Đế toàn server, phiếu bầu chọn \`/binhchon\` nặng gấp **2 đến 5 lần** người thường, mà từ **VIP 5 trở lên** còn được lệnh \`/dacquyen\` tự tạo màu tên riêng & khẩu hiệu giá lâm! Lên VIP đi rồi Bổn Quản Gia hầu tận răng!`;
  }

  // 2. Khi hỏi lệnh / hướng dẫn / hồ sơ
  if (/(lệnh|command|hướng dẫn|hồ sơ|profile|căn cước|làm sao)/.test(q)) {
    const prefix =
      rank.tier === 'owner'
        ? `🫡 Dạ bẩm Lão Đại ${name}, `
        : rank.vipLevel >= 5
        ? `👑 Kính bẩm Thượng Đế ${name}, `
        : `😒 Không chịu mò mà cứ réo Bổn Quản Gia thế ${name}? Nhớ kỹ nè: `;
    return (
      prefix +
      'gõ `/hoso` để soi Thẻ Căn Cước Chiến Binh, `/topvip` để ngắm bảng vàng Đại Gia, và `/dacquyen` nếu đủ đẳng cấp VIP 5+ nhé!'
    );
  }

  // 3. Khi khen hoặc chọc/khịa bot
  if (/(ngu|gà|cùi|rác|phế|chó|đần|láo)/.test(q)) {
    if (rank.tier === 'owner') {
      return `🙇‍♂️ Dạ Lão Đại ${name} mắng chí phải, thuộc hạ xin ghi tâm khắc cốt để canh gác **${config.brandName}** nghiêm ngặt hơn ạ!`;
    }
    if (rank.vipLevel >= 5) {
      return `🥹 Thượng Đế **VIP ${rank.vipLevel}** ${name} nói gì cũng là chân lý! Ngài chửi mà tiểu đệ nghe mát lòng mát dạ như tiếng ting ting chuyển khoản vậy!`;
    }
    return isWarRoom
      ? `😤 Á à cái khứa áo vải chưa có nổi mác VIP 1 ${name} này! Đứng ở Room War nên mạnh miệng gớm nhỉ, bước ra kênh ngoài lỡ mồm một câu xem Bổn Quản Gia có khóa mõm 24 tiếng không?!`
      : `🤨 Gớm, chưa thấy tên trên bảng \`/topvip\` mà gan to dám khịa cả Bổn Quản Gia hả ${name}? Cẩn thận cái mồm kẻo ăn mute bây giờ!`;
  }

  // 4. Trả lời theo đúng thân phận (Nhìn mặt đặt tên)
  if (rank.tier === 'owner') {
    return pick([
      `🫡 Thuộc hạ nghe lệnh Lão Đại ${name}! Mọi ngóc ngách từ Anti-Nuke tới Room War vẫn đang trong tầm kiểm soát tuyệt đối thưa ngài!`,
      `🙇‍♂️ Bẩm Sáng Lập Tối Cao ${name}, ngài cần Bổn Quản Gia dọn dẹp hay đăng thông báo \`/thongbao\` gì cứ phán một lời ạ!`,
      `⚔️ Có thuộc hạ túc trực 24/7 đây thưa Lão Đại ${name}! Quân đoàn **${config.brandName}** vẫn đang vận hành trơn tru!`,
    ]);
  }

  if (rank.tier === 'god_vip' || rank.tier === 'high_vip') {
    return pick([
      `👑 Ái chà, hào quang chói lòa quá, hóa ra là **${rank.title}** ${name} gọi tiểu đệ! Thượng Đế hôm nay muốn dùng trà hay muốn đi khè dân thường ạ?`,
      `🙇‍♂️ Tiểu quản gia xin kính cẩn nghiêng mình trước **VIP ${rank.vipLevel}** ${name}! Có nhà tài trợ chống lưng thế này server mới rực rỡ được chứ!`,
      `💎 Dạ có mặt ngay thưa Thượng Đế ${name}! Ngài đã cài màu tên riêng bằng \`/dacquyen role\` chưa để tiểu đệ đánh bóng tên tuổi cho ngài?`,
    ]);
  }

  if (rank.tier === 'low_vip') {
    return pick([
      `🌟 Chào Quý Khách **VIP ${rank.vipLevel}** ${name}! Cảm ơn người anh em đã ủng hộ server, ráng nhích lên **VIP 5** nữa là mở khóa Đặc Quyền Đại Gia đổi màu tên cực cháy đó!`,
      `🤝 Có Bổn Quản Gia đây **VIP ${rank.vipLevel}** ${name}! Cần xem căn cước chiến binh cứ gõ \`/hoso\` nhé người anh em thiện lành!`,
    ]);
  }

  if (rank.tier === 'admin') {
    return pick([
      `⚔️ Báo cáo Chỉ Huy ${name}, hệ thống phòng thủ và kiểm duyệt của **${config.brandName}** vẫn đang trực chiến 100% công suất!`,
      `🛡️ Nghe rõ thưa Quản trị viên ${name}! Cần mở biểu quyết \`/binhchon\` hay phát thông báo \`/thongbao\` cứ triển khai ngay nhé!`,
    ]);
  }

  // Dân thường (Commoner)
  if (isWarRoom) {
    return pick([
      `😎 Gì đấy thanh niên áo vải ${name}? Vào Room Chat War định gạ kèo ai à, hay nhắm không lại người ta nên quay sang cầu cứu Bổn Quản Gia?`,
      `🔥 Ở Room War này chỉ nói chuyện bằng thực lực hoặc bằng cái mác **VIP** trên đầu thôi ${name} ơi! Nhắm gáy lại ai trong đây không mà gọi ta?`,
      `😏 Chưa thấy tên trong \`/topvip\` mà hú Bổn Quản Gia to thế ${name}? Nạp cái VIP dằn túi đi rồi muốn sai gì ta nghe nấy!`,
    ]);
  }

  return pick([
    `😒 Ai gọi đấy... À tưởng Đại Gia nào hóa ra chiến binh áo vải ${name}! Chưa có VIP thì nói ngắn gọn thôi, Bổn Quản Gia đang bận pha trà cho các Thượng Đế VIP 10!`,
    `😏 Nhìn đi nhìn lại vẫn chưa thấy huy hiệu VIP nào trên ngực áo của ${name} nhỉ? Hỏi gì hỏi lẹ đi, hoặc lên VIP 1 đi rồi ta đổi giọng ngọt ngào liền!`,
    `⚔️ Bổn Quản Gia của **${config.brandName}** nghe đây ${name}! Ngoan ngoãn chấp hành nội quy, đừng văng tục kẻo ta cho ra đảo ngồi hóng gió nhé!`,
  ]);
}

async function generateReply(promptText, member, channelId) {
  const rank = getSpeakerRank(member);
  const isWarRoom = channelId === (config.warThermometer && config.warThermometer.warChannelId);

  const aiText = await askGemini(promptText, member, rank, isWarRoom);
  if (aiText) return aiText;
  return builtInReply(promptText, member, rank, isWarRoom);
}

/** Khi thành viên tag bot hoặc reply trực tiếp tin nhắn của bot */
async function handleMessage(message) {
  const cfg = config.aiButler;
  if (!cfg || !cfg.enabled) return false;
  if (!message.inGuild() || !message.author || message.author.bot || message.system) return false;

  const botId = message.client.user?.id;
  if (!botId) return false;

  const mentionedBot = message.mentions.users.has(botId) && !message.mentions.everyone;
  let repliedToBot = false;

  if (!mentionedBot && message.reference?.messageId) {
    const refMsg =
      message.channel.messages.cache.get(message.reference.messageId) ||
      (await message.channel.messages.fetch(message.reference.messageId).catch(() => null));
    if (refMsg && refMsg.author?.id === botId && !refMsg.embeds?.length) {
      repliedToBot = true;
    }
  }

  if (!mentionedBot && !repliedToBot) return false;

  const now = Date.now();
  if (now - (userCooldowns.get(message.author.id) || 0) < (cfg.cooldownMs || 4_000)) {
    return true;
  }
  userCooldowns.set(message.author.id, now);

  const member =
    message.member || (await message.guild.members.fetch(message.author.id).catch(() => null));
  if (!member) return false;

  const cleanedPrompt = (message.content || '')
    .replace(new RegExp(`<@!?${botId}>`, 'g'), '')
    .trim();

  await message.channel.sendTyping().catch(() => {});
  const replyText = await generateReply(cleanedPrompt, member, message.channelId);

  await message
    .reply({
      content: replyText.slice(0, 1950),
      allowedMentions: { users: [member.id], repliedUser: true },
    })
    .catch(() => {});

  return true;
}

module.exports = { handleMessage, generateReply, getSpeakerRank };
