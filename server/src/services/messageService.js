const prisma = require('../config/prisma');
const { HttpError } = require('../utils/errors');

async function assertParticipant(borrowRequestId, userId) {
  const reqRow = await prisma.borrowRequest.findUnique({
    where: { id: borrowRequestId },
    include: {
      resource: { select: { id: true, title: true } },
      owner: { select: { id: true, name: true, email: true } },
      borrower: { select: { id: true, name: true, email: true } },
    },
  });

  if (!reqRow) {
    throw new HttpError(404, 'Booking not found');
  }
  if (reqRow.ownerId !== userId && reqRow.borrowerId !== userId) {
    throw new HttpError(403, 'Not authorized to access messages for this booking');
  }
  return reqRow;
}

async function listConversations(userId) {
  const requests = await prisma.borrowRequest.findMany({
    where: {
      OR: [{ ownerId: userId }, { borrowerId: userId }],
    },
    include: {
      resource: { select: { id: true, title: true } },
      owner: { select: { id: true, name: true, email: true } },
      borrower: { select: { id: true, name: true, email: true } },
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: { sender: { select: { id: true, name: true } } },
      },
    },
    orderBy: { updatedAt: 'desc' },
  });

  return requests.map((r) => ({
    id: r.id,
    status: r.status,
    startDate: r.startDate,
    endDate: r.endDate,
    resource: r.resource,
    owner: r.owner,
    borrower: r.borrower,
    roleInBooking: r.ownerId === userId ? 'OWNER' : 'RENTER',
    lastMessage: r.messages[0] || null,
  }));
}

async function listMessages(borrowRequestId, userId) {
  await assertParticipant(borrowRequestId, userId);

  return prisma.message.findMany({
    where: { borrowRequestId },
    include: {
      sender: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'asc' },
  });
}

async function sendMessage(borrowRequestId, senderId, content) {
  const reqRow = await assertParticipant(borrowRequestId, senderId);
  const recipientId = reqRow.ownerId === senderId ? reqRow.borrowerId : reqRow.ownerId;

  return prisma.$transaction(async (tx) => {
    const msg = await tx.message.create({
      data: {
        borrowRequestId,
        senderId,
        content,
      },
      include: {
        sender: { select: { id: true, name: true } },
      },
    });

    await tx.notification.create({
      data: {
        userId: recipientId,
        title: 'New Message',
        message: `${msg.sender.name} sent a message about "${reqRow.resource.title}".`,
      },
    });

    return msg;
  });
}

module.exports = {
  listConversations,
  listMessages,
  sendMessage,
};
