module.exports = {
  // ID phòng Voice bot sẽ tự động vào ngồi 24/7 khi online
  voiceChannelId: '1581407420108906688',

  // Kiểm duyệt tin nhắn (từ cấm nằm trong badwords.js)
  moderation: {
    enabled: true,
    // Các kênh được phép chửi thoải mái (room chat war)
    exemptChannelIds: ['1581405757990113465'],
    // Bỏ qua người có quyền Administrator
    ignoreAdmins: true,
    // Thông báo của bot tự xóa sau bao nhiêu ms (0 = không xóa)
    noticeDeleteAfterMs: 15_000,
    // Hình phạt theo số lần vi phạm (lần 4 trở đi dùng mức cuối)
    punishments: [
      { timeoutMs: 0, label: 'nhắc nhở' },
      { timeoutMs: 60 * 1000, label: '1 phút' },
      { timeoutMs: 60 * 60 * 1000, label: '1 tiếng' },
      { timeoutMs: 24 * 60 * 60 * 1000, label: '24 giờ' },
    ],
  },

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

  // Danh sách Role VIP 1 -> VIP 10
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
};
