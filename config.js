module.exports = {
  // ===================== KÊNH & PHÒNG =====================
  // Phòng Voice bot tự vào ngồi 24/7
  voiceChannelId: '1581407420108906688',
  // Kênh nhận nhật ký (log) hoạt động của bot
  logChannelId: '1581753361064009858',
  // Kênh chào mừng thành viên mới (để trống '' = tắt)
  welcomeChannelId: '',
  welcomeMessage: 'Chào mừng {user} đã gia nhập **{server}**! Bạn là thành viên thứ **{count}** 🎉',

  // ===================== WHITELIST =====================
  // Những người được tin tưởng: không bị anti-nuke xử lý (chủ server luôn được tin tưởng sẵn).
  // Có thể thêm bằng lệnh /whitelist them (chỉ chủ server dùng được).
  whitelistUserIds: [],

  // ===================== LỌC TỪ CẤM =====================
  moderation: {
    enabled: true,
    // Các kênh được phép chửi thoải mái (room chat war)
    exemptChannelIds: ['1581405757990113465'],
    // Bỏ qua người có quyền Administrator
    ignoreAdmins: true,
    // Thông báo của bot tự xóa sau bao nhiêu ms (0 = không xóa)
    noticeDeleteAfterMs: 15_000,
    // Cứ bao nhiêu ngày không vi phạm thì được trừ 1 lần vi phạm
    decayDays: 7,
    // Hình phạt theo số lần vi phạm (lần 4 trở đi dùng mức cuối)
    punishments: [
      { timeoutMs: 0, label: 'nhắc nhở' },
      { timeoutMs: 60 * 1000, label: '1 phút' },
      { timeoutMs: 60 * 60 * 1000, label: '1 tiếng' },
      { timeoutMs: 24 * 60 * 60 * 1000, label: '24 giờ' },
    ],
  },

  // ===================== CHỐNG SPAM =====================
  antiSpam: {
    enabled: true,
    ignoreAdmins: true,
    // Các kênh không áp dụng chống spam (để trống = áp dụng mọi kênh)
    exemptChannelIds: [],
    // Gửi quá 5 tin trong 5 giây -> mute
    maxMessages: 5,
    intervalMs: 5_000,
    // Gửi cùng 1 nội dung 3 lần trong 30 giây -> mute
    maxDuplicates: 3,
    duplicateIntervalMs: 30_000,
    // Tag từ 5 người/role trở lên trong 1 tin -> mute
    maxMentions: 5,
    // Tag @everyone / @here khi không có quyền -> mute
    blockEveryone: true,
    // Chặn link mời server khác (link mời của chính server này vẫn được phép)
    blockInvites: true,
    // Chặn link lừa đảo (free nitro, steam giả...)
    blockScamLinks: true,
    // Thời gian mute khi spam / tag hàng loạt
    spamTimeoutMs: 10 * 60 * 1000,
    // Thời gian mute khi gửi link lừa đảo (thường là acc bị hack)
    scamTimeoutMs: 24 * 60 * 60 * 1000,
  },

  // ===================== CHỐNG RAID (tràn acc vào server) =====================
  antiRaid: {
    enabled: true,
    // 8 người vào trong 10 giây -> bật chế độ chống raid
    joinThreshold: 8,
    joinIntervalMs: 10_000,
    // Chế độ chống raid kéo dài bao lâu (trong thời gian này ai vào cũng bị kick)
    raidModeDurationMs: 10 * 60 * 1000,
    // Acc tạo chưa đủ số ngày này sẽ bị kick (0 = tắt)
    minAccountAgeDays: 3,
  },

  // ===================== ANTI-NUKE (chống phá server) =====================
  antiNuke: {
    enabled: true,
    // Cách xử lý kẻ phá: 'strip' = gỡ hết role + mute 1 ngày | 'ban' = ban luôn
    // (Bot phá server luôn bị ban)
    punishment: 'strip',
    // Giới hạn hành động trong 60 giây. Đạt tới con số này -> xử lý ngay
    windowMs: 60_000,
    limits: {
      channelDelete: 2,
      channelCreate: 4,
      channelUpdate: 6,
      roleDelete: 2,
      roleCreate: 4,
      memberBan: 3,
      memberKick: 3,
      webhookCreate: 2,
      emojiDelete: 3,
    },
    // Tự khôi phục kênh/role bị xóa và gỡ ban cho người bị ban oan
    restoreDeleted: true,
    // Người không có trong whitelist add bot vào server -> kick bot + xử lý người add
    blockBotAdd: true,
    // Người không có trong whitelist cấp quyền nguy hiểm cho role -> hoàn tác
    blockDangerousPermissions: true,
    // Người không có trong whitelist đổi tên server -> đổi lại
    protectServerName: true,
    // Xóa webhook do người không có trong whitelist tạo
    deleteUnauthorizedWebhooks: true,
  },

  // ===================== THÔNG BÁO VIP =====================
  // Tên hiển thị trên Embed
  brandName: '⚔️ STEEL WARRIOR',
  thankYouTitle: 'Cảm Ơn Thượng Đế !!!',

  // Icon đứng trước role VIP (có thể đổi thành custom emoji của server, ví dụ: '<:vip:123456789>')
  vipEmoji: '👑',

  // Màu viền Embed (Hex)
  embedColor: 0x2b2d31,

  // Link GIF hiển thị trong Embed
  gifUrl:
    'https://media.discordapp.net/attachments/1555829743394361374/1581393175074054344/pay-day.gif?ex=6b1ef2a9&is=6b1da129&hm=bdd34d2f595019bdfa99a958df3dff078eec31ae156b129c2ef31c355f947bc1',

  // Danh sách Role VIP 1 -> VIP 10 (thứ tự từ thấp đến cao)
  vipRoles: [
    { name: 'VIP 1', id: '1581398666315304960' },
    { name: 'VIP 2', id: '1581398903931142224' },
    { name: 'VIP 3', id: '1581398975129460938' },
    { name: 'VIP 4', id: '1581399049880215624' },
    { name: 'VIP 5', id: '1581399116813045760' },
    { name: 'VIP 6', id: '1581399533726994542' },
    { name: 'VIP 7', id: '1581399598780522496' },
    { name: 'VIP 8', id: '1581399660495634522' },
    { name: 'VIP 9', id: '1581399716724482088' },
    { name: 'VIP 10', id: '1581399776551895060' },
  ],

  // ===================== ĐẶC QUYỀN ĐẠI GIA (VIP 5 -> VIP 10) =====================
  vipPerks: {
    enabled: true,
    // Bậc VIP tối thiểu được tạo Role riêng & Lời chào xuất hiện (5 = từ VIP 5 trở lên)
    minVipTier: 5,
    // Cooldown giữa 2 lần phát lời chào xuất hiện (30 phút để tránh làm phiền kênh)
    greetingCooldownMs: 30 * 60 * 1000,
    // Tự động thả icon vương miện dưới tin nhắn của VIP cao (từ VIP 8 trở lên, có cooldown 3 phút)
    autoReactMinTier: 8,
    autoReactEmoji: '👑',
    autoReactCooldownMs: 3 * 60 * 1000,
  },

  // ===================== CHỐNG GIẢ MẠO CHỦ SERVER & ADMIN =====================
  antiImpersonation: {
    enabled: true,
    renameTo: '⚠️ Nghi Vấn Giả Mạo',
    // Độ dài tên tối thiểu để so khớp chống nhái (tránh bắt nhầm tên quá ngắn 1-2 ký tự)
    minNameLength: 3,
  },

  // ===================== NHIỆT KẾ HÓNG BIẾN (ROOM CHAT WAR) =====================
  warThermometer: {
    enabled: true,
    warChannelId: '1581405757990113465',
    // Kênh sảnh nhận thông báo hóng biến (có thể đặt trực tiếp bằng lệnh /nhietke kenh:#kênh)
    announceChannelId: '',
    // Đo trong khung 60 giây:
    windowMs: 60_000,
    // >= 15 tin nhắn từ >= 2 người trong 60s -> Báo động ĐANG CĂNG
    hotMessages: 15,
    // >= 30 tin nhắn từ >= 2 người trong 60s -> Báo động ĐẠI CHIẾN BÙNG NỔ
    volcanoMessages: 30,
    minParticipants: 2,
    // Thời gian nghỉ giữa 2 lần hú cả server (15 phút)
    cooldownMs: 15 * 60 * 1000,
  },

  // ===================== BẦU CHỌN ƯU TIÊN PHIẾU VIP =====================
  pollWeights: {
    normal: 1, // Dân thường
    vip1_4: 2, // VIP 1 -> VIP 4
    vip5_7: 3, // VIP 5 -> VIP 7
    vip8_10: 5, // VIP 8 -> VIP 10 & Chủ server
  },

  // ===================== AI QUẢN GIA HỔ BÁO =====================
  aiButler: {
    enabled: true,
    model: 'gemini-2.5-flash',
    cooldownMs: 4_000,
  },
};
