// Chống Giả Mạo Chủ Server & Admin (Anti-Impersonation)
const { PermissionFlagsBits } = require('discord.js');
const config = require('./config');
const logger = require('./logger');
const { isTrusted, isAdmin } = require('./utils');

const alertCooldown = new Map(); // guildId:userId -> timestamp

/** Chuẩn hóa tên để bắt các trò dùng chữ gần giống, bỏ dấu, chèn ký tự đặc biệt */
function skeletonName(str) {
  if (!str) return '';
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/[1|!l]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/[4@]/g, 'a')
    .replace(/[5$]/g, 's')
    .replace(/[^a-z0-9]/g, '');
}

/** Lấy danh sách những người cần được bảo vệ tên (Chủ server + Whitelist + Admin) */
function getProtectedTargets(guild) {
  const targets = [];
  for (const m of guild.members.cache.values()) {
    if (m.user.bot) continue;
    if (isTrusted(guild, m.id) || isAdmin(m)) {
      const names = new Set([
        skeletonName(m.displayName),
        skeletonName(m.user.globalName),
        skeletonName(m.user.username),
      ]);
      for (const skel of names) {
        if (skel.length >= (config.antiImpersonation.minNameLength || 3)) {
          targets.push({ id: m.id, tag: m.user.tag, displayName: m.displayName, skel });
        }
      }
    }
  }
  return targets;
}

/** Kiểm tra 1 thành viên có đang đặt tên giả mạo Admin/Chủ server không */
async function checkMember(member) {
  const cfg = config.antiImpersonation;
  if (!cfg || !cfg.enabled || !member || !member.guild || member.user?.bot) return false;

  // Bỏ qua chính Chủ server, Whitelist và Admin thật
  if (isTrusted(member.guild, member.id) || isAdmin(member)) return false;

  // Nếu đã bị đổi thành tên cảnh báo rồi thì bỏ qua
  if (member.nickname === cfg.renameTo) return false;

  const candidateNames = [
    { raw: member.displayName, skel: skeletonName(member.displayName) },
    { raw: member.user.globalName, skel: skeletonName(member.user.globalName) },
  ].filter((x) => x.raw && x.skel.length >= (cfg.minNameLength || 3));

  if (!candidateNames.length) return false;

  const targets = getProtectedTargets(member.guild);
  let matchedAdmin = null;
  let offendingName = null;

  for (const cand of candidateNames) {
    for (const admin of targets) {
      if (admin.id === member.id) continue;
      // Trùng khớp hoàn toàn sau khi lọc ký tự lách luật (VD: "! Tran Hoang" vs "1.Tran_Hoang")
      if (cand.skel === admin.skel) {
        matchedAdmin = admin;
        offendingName = cand.raw;
        break;
      }
    }
    if (matchedAdmin) break;
  }

  if (!matchedAdmin) return false;

  let renamed = false;
  if (member.manageable && member.guild.members.me?.permissions.has(PermissionFlagsBits.ManageNicknames)) {
    renamed = await member
      .setNickname(cfg.renameTo, `[Chống giả mạo] Nhái tên của ${matchedAdmin.tag}`)
      .then(() => true)
      .catch(() => false);
  }

  const key = `${member.guild.id}:${member.id}`;
  const now = Date.now();
  if (now - (alertCooldown.get(key) || 0) >= 60_000) {
    alertCooldown.set(key, now);
    await logger.log(
      'danger',
      '🎭 PHÁT HIỆN GIẢ MẠO ADMIN / CHỦ SERVER',
      `**Đối tượng:** <@${member.id}> (\`${member.user.tag}\` • ID: \`${member.id}\`)\n` +
        `**Tên dùng để mạo danh:** \`${offendingName}\`\n` +
        `**Giống với Quản trị viên:** <@${matchedAdmin.id}> (\`${matchedAdmin.displayName}\`)\n` +
        `**Xử lý tự động:** ${
          renamed
            ? `✅ Đã ép đổi biệt danh thành **${cfg.renameTo}**`
            : '⚠️ Không tự đổi biệt danh được (kiểm tra vị trí role bot)'
        }`,
      {
        content: `<@${member.guild.ownerId}> ⚠️ Cảnh báo có tài khoản nghi vấn giả mạo Ban Quản Trị!`,
        pingUserIds: [member.guild.ownerId],
      }
    );
  }

  return true;
}

module.exports = { checkMember, skeletonName };
