const prisma = require('../config/prisma');

async function listMyNotifications(userId) {
  return prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 30,
  });
}

async function markAllRead(userId) {
  await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return { message: 'Notifications marked as read' };
}

module.exports = {
  listMyNotifications,
  markAllRead,
};
