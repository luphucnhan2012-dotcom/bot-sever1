// ANTI-NUKE: chống admin bị hack / bot lạ phá server
const { AuditLogEvent, PermissionFlagsBits } = require('discord.js');
const config = require('./config');
const logger = require('./logger');
const { isTrusted } = require('./utils');

const DAY_MS = 24 * 60 * 60 * 1000;

const DANGEROUS_PERMS = [
  PermissionFlagsBits.Administrator,
  PermissionFlagsBits.ManageGuild,
  PermissionFlagsBits.ManageRoles,
  PermissionFlagsBits.ManageChannels,
  PermissionFlagsBits.BanMembers,
  PermissionFlagsBits.KickMembers,
  PermissionFlagsBits.ManageWebhooks,
];
const DANGEROUS_MASK = DANGEROUS_PERMS.reduce((acc, p) => acc | p, 0n);

const LABELS = {
  channelDelete: 'Xóa kênh',
  channelCreate: 'Tạo kênh',
  channelUpdate: 'Sửa kênh',
  roleDelete: 'Xóa role',
  roleCreate: 'Tạo role',
  memberBan: 'Ban thành viên',
  memberKick: 'Kick thành viên',
  webhookCreate: 'Tạo webhook',
  emojiDelete: 'Xóa emoji',
};

const actions = new Map(); // guildId:userId:type -> [{ at, targetId }]
const punished = new Map(); // guildId:userId -> hết hạn lúc
const deletedChannels = new Map(); // channelId -> snapshot
const deletedRoles = new Map(); // roleId -> snapshot

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------- Lưu lại thông tin kênh/role trước khi bị xóa ----------------
function onChannelDelete(channel) {
  if (!channel || !channel.guild) return;
  deletedChannels.set(channel.id, {
    at: Date.now(),
    name: channel.name,
    type: channel.type,
    parentId: channel.parentId,
    position: channel.rawPosition,
    topic: channel.topic ?? undefined,
    nsfw: channel.nsfw ?? undefined,
    rateLimitPerUser: channel.rateLimitPerUser ?? undefined,
    bitrate: channel.bitrate ?? undefined,
    userLimit: channel.userLimit ?? undefined,
    permissionOverwrites: channel.permissionOverwrites
      ? channel.permissionOverwrites.cache.map((o) => ({
          id: o.id,
          type: o.type,
          allow: o.allow.bitfield,
          deny: o.deny.bitfield,
        }))
      : [],
  });
}

function onRoleDelete(role) {
  if (!role || !role.guild) return;
  const memberIds = role.guild.members.cache
    .filter((m) => Array.isArray(m._roles) && m._roles.includes(role.id))
    .map((m) => m.id);
  deletedRoles.set(role.id, {
    at: Date.now(),
    name: role.name,
    color: role.color,
    hoist: role.hoist,
    permissions: role.permissions.bitfield,
    mentionable: role.mentionable,
    position: role.position,
    unicodeEmoji: role.unicodeEmoji || undefined,
    memberIds,
  });
}

setInterval(() => {
  const now = Date.now();
  for (const [id, s] of deletedChannels) if (now - s.at > 15 * 60_000) deletedChannels.delete(id);
  for (const [id, s] of deletedRoles) if (now - s.at > 15 * 60_000) deletedRoles.delete(id);
  for (const [key, until] of punished) if (until < now) punished.delete(key);
  const windowMs = config.antiNuke.windowMs;
  for (const [key, list] of actions) {
    const filtered = list.filter((a) => now - a.at < windowMs);
    if (filtered.length) actions.set(key, filtered);
    else actions.delete(key);
  }
}, 60_000).unref();

async function waitFor(map, id, timeoutMs = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (map.has(id)) return map.get(id);
    await sleep(300);
  }
  return map.get(id) || null;
}

// ---------------- Xử lý kẻ phá ----------------
function isPunished(guildId, userId) {
  return (punished.get(`${guildId}:${userId}`) || 0) > Date.now();
}

async function punish(guild, executorId, reason) {
  const pKey = `${guild.id}:${executorId}`;
  if (isPunished(guild.id, executorId)) return;
  punished.set(pKey, Date.now() + 10 * 60_000);

  const cfg = config.antiNuke;
  const member = await guild.members.fetch(executorId).catch(() => null);
  let action;
  let tag = executorId;

  if (!member) {
    action = 'Không tìm thấy thành viên trong server';
  } else {
    tag = member.user.tag;
    if (member.user.bot || cfg.punishment === 'ban') {
      action = await member
        .ban({ reason: `[ANTI-NUKE] ${reason}` })
        .then(() => '🔨 Đã BAN')
        .catch((err) => `❌ Không ban được: ${err.message}`);
    } else {
      try {
        const keep = member.roles.cache.filter((r) => r.managed && r.id !== guild.id).map((r) => r.id);
        await member.roles.set(keep, `[ANTI-NUKE] ${reason}`);
        action = '✂️ Đã gỡ toàn bộ role';
        await member
          .timeout(DAY_MS, `[ANTI-NUKE] ${reason}`)
          .then(() => {
            action += ' + mute 1 ngày';
          })
          .catch(() => {});
      } catch {
        action = await member
          .ban({ reason: `[ANTI-NUKE] ${reason}` })
          .then(() => '🔨 Gỡ role thất bại -> đã BAN')
          .catch(
            (err) =>
              `❌ KHÔNG XỬ LÝ ĐƯỢC (role của người này cao hơn bot - hãy kéo role bot lên trên cùng!): ${err.message}`
          );
      }
    }
  }

  await logger.log(
    'danger',
    '🚨 ANTI-NUKE: PHÁT HIỆN PHÁ SERVER',
    `**Người thực hiện:** <@${executorId}> (${tag})\n**Hành vi:** ${reason}\n**Xử lý:** ${action}`,
    { content: `<@${guild.ownerId}> ⚠️ Có người đang phá server!`, pingUserIds: [guild.ownerId] }
  );

  if (cfg.restoreDeleted) {
    await revertAll(guild, executorId);
  }
}

// ---------------- Khôi phục ----------------
async function restoreRoles(guild, roleIds) {
  const idMap = new Map();
  for (const oldId of roleIds) {
    const snap = await waitFor(deletedRoles, oldId);
    if (!snap) continue;
    try {
      const role = await guild.roles.create({
        name: snap.name,
        color: snap.color,
        hoist: snap.hoist,
        permissions: snap.permissions,
        mentionable: snap.mentionable,
        unicodeEmoji: snap.unicodeEmoji,
        reason: '[ANTI-NUKE] Khôi phục role bị xóa',
      });
      await role.setPosition(Math.max(1, snap.position)).catch(() => {});
      idMap.set(oldId, role.id);
      deletedRoles.delete(oldId);
      let given = 0;
      for (const memberId of snap.memberIds.slice(0, 300)) {
        const m = guild.members.cache.get(memberId);
        if (m) {
          await m.roles.add(role, '[ANTI-NUKE] Trả lại role').catch(() => {});
          given++;
        }
      }
      await logger.log('success', '♻️ Đã khôi phục role', `**${snap.name}** và trả lại cho ${given} thành viên.`);
    } catch (err) {
      await logger.log('warn', '⚠️ Không khôi phục được role', `${snap.name}: ${err.message}`);
    }
  }
  return idMap;
}

async function restoreChannels(guild, channelIds, roleIdMap) {
  const snaps = [];
  for (const id of channelIds) {
    const snap = await waitFor(deletedChannels, id);
    if (snap) snaps.push({ id, snap });
  }
  // Khôi phục danh mục trước, rồi tới kênh con
  snaps.sort((a, b) => (a.snap.type === 4 ? -1 : 0) - (b.snap.type === 4 ? -1 : 0));
  const channelIdMap = new Map();

  for (const { id, snap } of snaps) {
    try {
      let parent = null;
      if (snap.parentId) {
        parent = channelIdMap.get(snap.parentId) || (guild.channels.cache.has(snap.parentId) ? snap.parentId : null);
      }
      const permissionOverwrites = snap.permissionOverwrites
        .map((o) => ({ ...o, id: roleIdMap.get(o.id) || o.id }))
        .filter((o) => o.type === 1 || guild.roles.cache.has(o.id));

      const created = await guild.channels.create({
        name: snap.name,
        type: snap.type,
        parent,
        topic: snap.topic,
        nsfw: snap.nsfw,
        rateLimitPerUser: snap.rateLimitPerUser,
        bitrate: snap.bitrate,
        userLimit: snap.userLimit,
        permissionOverwrites,
        position: snap.position,
        reason: '[ANTI-NUKE] Khôi phục kênh bị xóa',
      });
      channelIdMap.set(id, created.id);
      deletedChannels.delete(id);
      await logger.log('success', '♻️ Đã khôi phục kênh', `<#${created.id}> (${snap.name})`);
    } catch (err) {
      await logger.log('warn', '⚠️ Không khôi phục được kênh', `${snap.name}: ${err.message}`);
    }
  }
}

async function revertCreated(guild, type, targetIds) {
  for (const id of targetIds) {
    if (!id) continue;
    try {
      if (type === 'channelCreate') {
        const ch = await guild.channels.fetch(id).catch(() => null);
        if (ch) await ch.delete('[ANTI-NUKE] Xóa kênh do kẻ phá tạo');
      } else if (type === 'roleCreate') {
        const role = await guild.roles.fetch(id).catch(() => null);
        if (role) await role.delete('[ANTI-NUKE] Xóa role do kẻ phá tạo');
      } else if (type === 'memberBan') {
        await guild.members.unban(id, '[ANTI-NUKE] Gỡ ban do kẻ phá ban');
      } else if (type === 'webhookCreate') {
        await deleteWebhook(guild, id);
      }
    } catch {
      // bỏ qua
    }
  }
}

/** Hoàn tác mọi thứ kẻ phá đã làm trong khoảng thời gian theo dõi */
async function revertAll(guild, executorId) {
  const prefix = `${guild.id}:${executorId}:`;
  const byType = {};
  for (const [key, list] of actions) {
    if (!key.startsWith(prefix)) continue;
    byType[key.slice(prefix.length)] = list.map((a) => a.targetId).filter(Boolean);
    actions.delete(key);
  }

  const roleIdMap = byType.roleDelete ? await restoreRoles(guild, byType.roleDelete) : new Map();
  if (byType.channelDelete) await restoreChannels(guild, byType.channelDelete, roleIdMap);
  for (const type of ['memberBan', 'channelCreate', 'roleCreate', 'webhookCreate']) {
    if (byType[type]) await revertCreated(guild, type, byType[type]);
  }
}

async function deleteWebhook(guild, webhookId) {
  const hooks = await guild.fetchWebhooks().catch(() => null);
  const hook = hooks && hooks.get(webhookId);
  if (hook) {
    await hook.delete('[ANTI-NUKE] Webhook do người không được tin tưởng tạo').catch(() => {});
    return true;
  }
  return false;
}

// ---------------- Đếm hành động ----------------
async function track(guild, executorId, type, targetId) {
  const cfg = config.antiNuke;
  const key = `${guild.id}:${executorId}:${type}`;
  const now = Date.now();
  const list = (actions.get(key) || []).filter((a) => now - a.at < cfg.windowMs);
  list.push({ at: now, targetId });
  actions.set(key, list);

  // Người đã bị xử lý mà vẫn còn hành động (lệnh đang chạy dở) -> hoàn tác ngay
  if (isPunished(guild.id, executorId)) {
    if (cfg.restoreDeleted) await revertAll(guild, executorId);
    return;
  }

  const limit = cfg.limits[type];
  if (limit && list.length >= limit) {
    await punish(guild, executorId, `${LABELS[type] || type} ${list.length} lần trong ${Math.round(cfg.windowMs / 1000)} giây`);
  }
}

function getChange(entry, key) {
  return (entry.changes || []).find((c) => c.key === key);
}

// ---------------- Xử lý nhật ký kiểm tra (Audit Log) ----------------
async function handleAuditLog(entry, guild) {
  const cfg = config.antiNuke;
  if (!cfg || !cfg.enabled || !guild) return;
  const executorId = entry.executorId;
  if (!executorId || isTrusted(guild, executorId)) return;

  switch (entry.action) {
    case AuditLogEvent.ChannelDelete:
      return track(guild, executorId, 'channelDelete', entry.targetId);
    case AuditLogEvent.ChannelCreate:
      return track(guild, executorId, 'channelCreate', entry.targetId);
    case AuditLogEvent.ChannelUpdate:
      return track(guild, executorId, 'channelUpdate', entry.targetId);
    case AuditLogEvent.RoleDelete:
      return track(guild, executorId, 'roleDelete', entry.targetId);
    case AuditLogEvent.RoleCreate:
      return track(guild, executorId, 'roleCreate', entry.targetId);
    case AuditLogEvent.MemberBanAdd:
      return track(guild, executorId, 'memberBan', entry.targetId);
    case AuditLogEvent.MemberKick:
      return track(guild, executorId, 'memberKick', entry.targetId);
    case AuditLogEvent.EmojiDelete:
      return track(guild, executorId, 'emojiDelete', entry.targetId);

    case AuditLogEvent.MemberPrune:
      return punish(guild, executorId, 'Prune (kick hàng loạt) thành viên');

    case AuditLogEvent.WebhookCreate: {
      if (cfg.deleteUnauthorizedWebhooks) {
        const deleted = await deleteWebhook(guild, entry.targetId);
        await logger.log(
          'warn',
          '🪝 Webhook lạ',
          `<@${executorId}> đã tạo webhook${deleted ? ' -> bot đã xóa' : ''}.\n(Muốn người này được tạo webhook, hãy thêm vào /whitelist)`
        );
      }
      return track(guild, executorId, 'webhookCreate', entry.targetId);
    }

    case AuditLogEvent.BotAdd: {
      if (!cfg.blockBotAdd) return;
      const botId = entry.targetId;
      await guild.members
        .ban(botId, { reason: '[ANTI-NUKE] Bot được add bởi người không được tin tưởng' })
        .catch(() => {});
      return punish(guild, executorId, `Tự ý add bot <@${botId}> vào server (bot đã bị ban)`);
    }

    case AuditLogEvent.RoleUpdate: {
      if (!cfg.blockDangerousPermissions) return;
      const change = getChange(entry, 'permissions');
      if (!change) return;
      const oldPerms = BigInt(change.old || 0);
      const newPerms = BigInt(change.new || 0);
      const added = newPerms & ~oldPerms;
      if ((added & DANGEROUS_MASK) === 0n) return;

      const role = guild.roles.cache.get(entry.targetId);
      if (role) await role.setPermissions(oldPerms, '[ANTI-NUKE] Hoàn tác quyền nguy hiểm').catch(() => {});
      await logger.log(
        'danger',
        '⛔ Hoàn tác cấp quyền nguy hiểm',
        `<@${executorId}> đã cấp quyền nguy hiểm cho role **${role ? role.name : entry.targetId}** -> bot đã hoàn tác.`
      );
      if (added & PermissionFlagsBits.Administrator) {
        return punish(guild, executorId, `Cấp quyền Administrator cho role ${role ? role.name : entry.targetId}`);
      }
      return;
    }

    case AuditLogEvent.MemberRoleUpdate: {
      if (!cfg.blockDangerousPermissions) return;
      const change = getChange(entry, '$add');
      if (!change || !Array.isArray(change.new)) return;
      let gaveAdmin = false;
      for (const r of change.new) {
        const role = guild.roles.cache.get(r.id);
        if (!role || role.managed) continue;
        if ((role.permissions.bitfield & DANGEROUS_MASK) === 0n) continue;
        const target = await guild.members.fetch(entry.targetId).catch(() => null);
        if (target) await target.roles.remove(role, '[ANTI-NUKE] Gỡ role nguy hiểm được cấp trái phép').catch(() => {});
        await logger.log(
          'danger',
          '⛔ Gỡ role nguy hiểm',
          `<@${executorId}> đã cấp role **${role.name}** (có quyền nguy hiểm) cho <@${entry.targetId}> -> bot đã gỡ.`
        );
        if (role.permissions.has(PermissionFlagsBits.Administrator)) gaveAdmin = true;
      }
      if (gaveAdmin) return punish(guild, executorId, 'Cấp role Administrator cho người khác');
      return;
    }

    case AuditLogEvent.GuildUpdate: {
      if (!cfg.protectServerName) return;
      const change = getChange(entry, 'name');
      if (!change || !change.old) return;
      await guild.setName(change.old, '[ANTI-NUKE] Khôi phục tên server').catch(() => {});
      await logger.log('danger', '⛔ Khôi phục tên server', `<@${executorId}> đổi tên server thành **${change.new}** -> bot đã đổi lại **${change.old}**.`);
      return;
    }

    default:
      return;
  }
}

module.exports = { onChannelDelete, onRoleDelete, handleAuditLog };
