const prisma = require('../config/prisma');
const { getTodayUtcDate } = require('../utils/dates');

async function getUserDashboardStats(userId) {
  const today = getTodayUtcDate();

  const [
    totalListed,
    availableResources,
    pendingIncoming,
    pendingOutgoing,
    currentlyBorrowed,
    overdueResources,
    completedReturns,
  ] = await Promise.all([
    prisma.resource.count({ where: { ownerId: userId, status: { not: 'DELETED' } } }),
    prisma.resource.count({ where: { ownerId: userId, status: 'AVAILABLE' } }),
    prisma.borrowRequest.count({ where: { ownerId: userId, status: 'PENDING' } }),
    prisma.borrowRequest.count({ where: { borrowerId: userId, status: 'PENDING' } }),
    prisma.borrowRequest.count({
      where: {
        OR: [{ ownerId: userId }, { borrowerId: userId }],
        status: 'BORROWED',
      },
    }),
    prisma.borrowRequest.count({
      where: {
        OR: [{ ownerId: userId }, { borrowerId: userId }],
        status: 'BORROWED',
        endDate: { lt: today },
      },
    }),
    prisma.borrowRequest.count({
      where: {
        OR: [{ borrowerId: userId }, { ownerId: userId }],
        status: 'RETURNED',
      },
    }),
  ]);

  return {
    totalListed,
    availableResources,
    pendingIncoming,
    pendingOutgoing,
    currentlyBorrowed,
    overdueResources,
    completedReturns,
  };
}

async function getOwnerEarnings(ownerId) {
  const bookings = await prisma.borrowRequest.findMany({
    where: {
      ownerId,
      status: { in: ['APPROVED', 'BORROWED', 'RETURN_REQUESTED', 'RETURNED'] },
    },
    include: {
      resource: { select: { id: true, title: true, dailyRate: true } },
      borrower: { select: { id: true, name: true, email: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });

  let completedRevenue = 0;
  let activeExpectedRevenue = 0;
  let completedCount = 0;
  let activeCount = 0;

  const items = bookings.map((b) => {
    const days = Math.max(1, Math.round((b.endDate.getTime() - b.startDate.getTime()) / 86400000));
    const rate = b.resource?.dailyRate || 0;
    const total = days * rate;

    if (b.status === 'RETURNED') {
      completedRevenue += total;
      completedCount += 1;
    } else {
      activeExpectedRevenue += total;
      activeCount += 1;
    }

    return {
      id: b.id,
      resourceTitle: b.resource?.title,
      borrowerName: b.borrower?.name,
      startDate: b.startDate,
      endDate: b.endDate,
      days,
      dailyRate: rate,
      totalAmount: total,
      status: b.status,
    };
  });

  return {
    summary: {
      completedRevenue,
      activeExpectedRevenue,
      completedCount,
      activeCount,
    },
    items,
  };
}

module.exports = { getUserDashboardStats, getOwnerEarnings };
