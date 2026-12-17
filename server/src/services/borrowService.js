const crypto = require('crypto');
const prisma = require('../config/prisma');
const { MAX_LOAN_DAYS } = require('../config/env');
const { HttpError } = require('../utils/errors');
const { validateBorrowDates, formatDateOnly, getTodayUtcDate } = require('../utils/dates');
const paymentService = require('./paymentService');

const MAX_PIN_ATTEMPTS = 5;

const REQUEST_INCLUDE = {
  resource: {
    select: {
      id: true,
      title: true,
      condition: true,
      location: true,
      status: true,
      category: { select: { id: true, name: true } },
    },
  },
  owner: { select: { id: true, name: true, email: true, community: true, phone: true } },
  borrower: { select: { id: true, name: true, email: true, community: true, phone: true } },
  review: { select: { id: true, rating: true, comment: true, createdAt: true } },
};

const ALLOWED_TRANSITIONS = {
  PENDING: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['BORROWED', 'CANCELLED'],
  BORROWED: ['RETURNED'],
  RETURNED: [],
  REJECTED: [],
  CANCELLED: [],
};

function generateSixDigitPin() {
  return crypto.randomInt(100000, 1000000).toString();
}

function sanitizeForViewer(row, viewerId) {
  if (!row) return row;
  const copy = { ...row };
  if (viewerId === row.ownerId) {
    delete copy.handoverPin;
  }
  if (viewerId === row.borrowerId) {
    delete copy.returnPin;
    // Hide handoverPin until deposit payment is confirmed
    if (row.status !== 'CONFIRMED' || row.paymentStatus !== 'PAID') {
      delete copy.handoverPin;
    }
  }
  return copy;
}

function assertTransition(current, next) {
  const allowed = ALLOWED_TRANSITIONS[current] || [];
  if (!allowed.includes(next)) {
    throw new HttpError(409, `Invalid status transition from ${current} to ${next}`);
  }
}

async function createNotification(tx, userId, title, message) {
  await tx.notification.create({
    data: { userId, title, message },
  });
}

async function createBorrowRequest(borrowerId, { resourceId, startDate: startStr, endDate: endStr, message }) {
  const { startDate, endDate } = validateBorrowDates(startStr, endStr, MAX_LOAN_DAYS);

  const resource = await prisma.resource.findFirst({
    where: { id: resourceId, status: { not: 'DELETED' } },
  });
  if (!resource) {
    throw new HttpError(404, 'Resource not found');
  }
  if (resource.status !== 'AVAILABLE') {
    throw new HttpError(409, 'Resource is currently unavailable for borrowing');
  }
  if (resource.ownerId === borrowerId) {
    throw new HttpError(400, 'You cannot borrow your own item');
  }

  const today = getTodayUtcDate();
  const overdueBooking = await prisma.borrowRequest.findFirst({
    where: {
      borrowerId,
      status: 'BORROWED',
      endDate: { lt: today },
    },
    select: { id: true },
  });
  if (overdueBooking) {
    throw new HttpError(403, 'You have overdue borrowed items and cannot create new requests');
  }

  const duplicatePending = await prisma.borrowRequest.findFirst({
    where: {
      resourceId,
      borrowerId,
      status: 'PENDING',
    },
  });
  if (duplicatePending) {
    throw new HttpError(409, 'You already have a pending request for this item');
  }

  const blockingBooking = await prisma.borrowRequest.findFirst({
    where: {
      resourceId,
      status: { in: ['APPROVED', 'CONFIRMED', 'BORROWED'] },
      startDate: { lte: endDate },
      endDate: { gte: startDate },
    },
  });
  if (blockingBooking) {
    throw new HttpError(409, 'Item already booked for these dates');
  }

  return prisma.$transaction(async (tx) => {
    const created = await tx.borrowRequest.create({
      data: {
        resourceId,
        ownerId: resource.ownerId,
        borrowerId,
        startDate,
        endDate,
        message: message || null,
        status: 'PENDING',
      },
      include: REQUEST_INCLUDE,
    });

    await createNotification(
      tx,
      resource.ownerId,
      'New Borrowing Request',
      `${created.borrower.name} requested "${resource.title}" (${formatDateOnly(startDate)} to ${formatDateOnly(endDate)}).`
    );

    return sanitizeForViewer(created, borrowerId);
  });
}

async function listMyRequests(borrowerId) {
  const rows = await prisma.borrowRequest.findMany({
    where: { borrowerId },
    include: REQUEST_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });
  return rows.map((r) => sanitizeForViewer(r, borrowerId));
}

async function listReceivedRequests(ownerId) {
  const rows = await prisma.borrowRequest.findMany({
    where: { ownerId },
    include: REQUEST_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });
  return rows.map((r) => sanitizeForViewer(r, ownerId));
}

async function getRequestById(id, userId) {
  const reqRow = await prisma.borrowRequest.findUnique({
    where: { id },
    include: REQUEST_INCLUDE,
  });
  if (!reqRow) {
    throw new HttpError(404, 'Borrow request not found');
  }
  if (reqRow.borrowerId !== userId && reqRow.ownerId !== userId) {
    throw new HttpError(403, 'Not authorized to view this borrow request');
  }
  return sanitizeForViewer(reqRow, userId);
}

async function approveRequest(requestId, ownerId) {
  return prisma.$transaction(async (tx) => {
    const reqRow = await tx.borrowRequest.findUnique({
      where: { id: requestId },
      include: { resource: true },
    });
    if (!reqRow) {
      throw new HttpError(404, 'Borrow request not found');
    }
    if (reqRow.ownerId !== ownerId) {
      throw new HttpError(403, 'Only the resource owner can approve this request');
    }

    const lockedRows = await tx.$queryRaw`
      SELECT id, status FROM resources WHERE id = ${reqRow.resourceId}::uuid FOR UPDATE
    `;
    const lockedResource = lockedRows[0];
    if (!lockedResource || lockedResource.status !== 'AVAILABLE') {
      throw new HttpError(409, 'Resource is no longer available for approval');
    }

    const current = await tx.borrowRequest.findUnique({ where: { id: requestId } });
    assertTransition(current.status, 'APPROVED');

    const conflict = await tx.borrowRequest.findFirst({
      where: {
        resourceId: reqRow.resourceId,
        id: { not: requestId },
        status: { in: ['APPROVED', 'CONFIRMED', 'BORROWED'] },
        startDate: { lte: reqRow.endDate },
        endDate: { gte: reqRow.startDate },
      },
    });
    if (conflict) {
      throw new HttpError(409, 'Item already booked for these dates');
    }

    const handoverPin = generateSixDigitPin();
    const updated = await tx.borrowRequest.update({
      where: { id: requestId },
      data: {
        status: 'APPROVED',
        handoverPin,
        handoverPinAttempts: 0,
      },
      include: REQUEST_INCLUDE,
    });

    // Auto-reject overlapping PENDING requests for the same resource
    const overlappingPending = await tx.borrowRequest.findMany({
      where: {
        resourceId: reqRow.resourceId,
        id: { not: requestId },
        status: 'PENDING',
        startDate: { lte: reqRow.endDate },
        endDate: { gte: reqRow.startDate },
      },
      select: { id: true, borrowerId: true },
    });

    if (overlappingPending.length > 0) {
      await tx.borrowRequest.updateMany({
        where: { id: { in: overlappingPending.map((p) => p.id) } },
        data: { status: 'REJECTED' },
      });

      for (const p of overlappingPending) {
        await createNotification(
          tx,
          p.borrowerId,
          'Request Auto-Rejected',
          `Your request for "${reqRow.resource.title}" was automatically rejected because another booking was approved for overlapping dates.`
        );
      }
    }

    await createNotification(
      tx,
      reqRow.borrowerId,
      'Request Approved',
      `Your request for "${reqRow.resource.title}" was approved. Share your Handover PIN at pickup.`
    );

    return sanitizeForViewer(updated, ownerId);
  });
}

async function rejectRequest(requestId, ownerId) {
  return prisma.$transaction(async (tx) => {
    const reqRow = await tx.borrowRequest.findUnique({
      where: { id: requestId },
      include: { resource: true },
    });
    if (!reqRow) throw new HttpError(404, 'Borrow request not found');
    if (reqRow.ownerId !== ownerId) {
      throw new HttpError(403, 'Only the resource owner can reject this request');
    }
    assertTransition(reqRow.status, 'REJECTED');

    const updated = await tx.borrowRequest.update({
      where: { id: requestId },
      data: { status: 'REJECTED' },
      include: REQUEST_INCLUDE,
    });

    await createNotification(
      tx,
      reqRow.borrowerId,
      'Request Rejected',
      `Your request for "${reqRow.resource.title}" was rejected.`
    );

    return sanitizeForViewer(updated, ownerId);
  });
}

async function cancelRequest(requestId, borrowerId) {
  const reqRow = await prisma.borrowRequest.findUnique({
    where: { id: requestId },
    include: { resource: true },
  });
  if (!reqRow) throw new HttpError(404, 'Borrow request not found');
  if (reqRow.borrowerId !== borrowerId) {
    throw new HttpError(403, 'Only the borrower can cancel this request');
  }
  assertTransition(reqRow.status, 'CANCELLED');

  let refundId = null;
  if (reqRow.paymentStatus === 'PAID' && reqRow.razorpayPaymentId) {
    refundId = await paymentService.refundDeposit(
      reqRow.razorpayPaymentId,
      reqRow.paidAmount || reqRow.resource?.depositAmount || 100
    );
  }

  const updated = await prisma.borrowRequest.update({
    where: { id: requestId },
    data: {
      status: 'CANCELLED',
      handoverPin: null,
      handoverPinAttempts: 0,
      ...(refundId ? { refundId, paymentStatus: 'REFUNDED' } : {}),
    },
    include: REQUEST_INCLUDE,
  });

  return sanitizeForViewer(updated, borrowerId);
}

async function regenerateHandoverPin(requestId, borrowerId) {
  const reqRow = await prisma.borrowRequest.findUnique({ where: { id: requestId } });
  if (!reqRow) throw new HttpError(404, 'Borrow request not found');
  if (reqRow.borrowerId !== borrowerId) {
    throw new HttpError(403, 'Only the borrower can regenerate the handover PIN');
  }
  if (reqRow.status !== 'CONFIRMED') {
    throw new HttpError(409, 'Handover PIN can only be regenerated for CONFIRMED bookings');
  }

  const updated = await prisma.borrowRequest.update({
    where: { id: requestId },
    data: {
      handoverPin: generateSixDigitPin(),
      handoverPinAttempts: 0,
    },
    include: REQUEST_INCLUDE,
  });

  return sanitizeForViewer(updated, borrowerId);
}

async function verifyPickupPin(requestId, ownerId, pin) {
  const reqRow = await prisma.borrowRequest.findUnique({
    where: { id: requestId },
    include: { resource: true },
  });
  if (!reqRow) throw new HttpError(404, 'Borrow request not found');
  if (reqRow.ownerId !== ownerId) {
    throw new HttpError(403, 'Only the item owner can verify pickup PIN');
  }
  assertTransition(reqRow.status, 'BORROWED');

  if (reqRow.handoverPinAttempts >= MAX_PIN_ATTEMPTS) {
    throw new HttpError(400, 'Max attempts reached. Ask the borrower to regenerate the handover PIN.');
  }

  if (!reqRow.handoverPin || reqRow.handoverPin !== pin) {
    const nextAttempts = reqRow.handoverPinAttempts + 1;
    await prisma.borrowRequest.update({
      where: { id: requestId },
      data: { handoverPinAttempts: nextAttempts },
    });
    const left = MAX_PIN_ATTEMPTS - nextAttempts;
    throw new HttpError(
      400,
      left > 0
        ? `Invalid PIN. ${left} attempt${left === 1 ? '' : 's'} left`
        : 'Max attempts reached. Ask the borrower to regenerate the handover PIN.'
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.borrowRequest.update({
      where: { id: requestId },
      data: {
        status: 'BORROWED',
        borrowedAt: new Date(),
        handoverPin: null,
        handoverPinAttempts: 0,
      },
      include: REQUEST_INCLUDE,
    });

    await createNotification(
      tx,
      reqRow.borrowerId,
      'Pickup Verified',
      `Pickup verified for "${reqRow.resource.title}". Enjoy your borrow!`
    );

    return res;
  });

  return sanitizeForViewer(updated, ownerId);
}

async function generateReturnPin(requestId, ownerId) {
  const reqRow = await prisma.borrowRequest.findUnique({
    where: { id: requestId },
    include: { resource: true },
  });
  if (!reqRow) throw new HttpError(404, 'Borrow request not found');
  if (reqRow.ownerId !== ownerId) {
    throw new HttpError(403, 'Only the item owner can generate a return PIN');
  }
  if (reqRow.status !== 'BORROWED') {
    throw new HttpError(409, 'Return PIN can only be generated for BORROWED items');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.borrowRequest.update({
      where: { id: requestId },
      data: {
        returnPin: generateSixDigitPin(),
        returnPinAttempts: 0,
      },
      include: REQUEST_INCLUDE,
    });

    await createNotification(
      tx,
      reqRow.borrowerId,
      'Return PIN Ready',
      `Owner generated the return PIN for "${reqRow.resource.title}". Enter it to complete return.`
    );

    return res;
  });

  return sanitizeForViewer(updated, ownerId);
}

async function completeReturnWithPin(requestId, borrowerId, pin) {
  const reqRow = await prisma.borrowRequest.findUnique({
    where: { id: requestId },
    include: { resource: true },
  });
  if (!reqRow) throw new HttpError(404, 'Borrow request not found');
  if (reqRow.borrowerId !== borrowerId) {
    throw new HttpError(403, 'Only the borrower can complete return');
  }
  assertTransition(reqRow.status, 'RETURNED');

  if (!reqRow.returnPin) {
    throw new HttpError(400, 'Owner has not generated a return PIN yet');
  }
  if (reqRow.returnPinAttempts >= MAX_PIN_ATTEMPTS) {
    throw new HttpError(400, 'Max attempts reached. Ask the owner to generate a new return PIN.');
  }

  if (reqRow.returnPin !== pin) {
    const nextAttempts = reqRow.returnPinAttempts + 1;
    await prisma.borrowRequest.update({
      where: { id: requestId },
      data: { returnPinAttempts: nextAttempts },
    });
    const left = MAX_PIN_ATTEMPTS - nextAttempts;
    throw new HttpError(
      400,
      left > 0
        ? `Invalid PIN. ${left} attempt${left === 1 ? '' : 's'} left`
        : 'Max attempts reached. Ask the owner to generate a new return PIN.'
    );
  }

  let refundId = null;
  if (reqRow.paymentStatus === 'PAID' && reqRow.razorpayPaymentId) {
    refundId = await paymentService.refundDeposit(
      reqRow.razorpayPaymentId,
      reqRow.resource.depositAmount || 100
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.borrowRequest.update({
      where: { id: requestId },
      data: {
        status: 'RETURNED',
        returnedAt: new Date(),
        returnPin: null,
        returnPinAttempts: 0,
        ...(refundId ? { refundId, paymentStatus: 'REFUNDED' } : {}),
      },
      include: REQUEST_INCLUDE,
    });

    if (reqRow.resource.status !== 'DELETED') {
      await tx.resource.update({
        where: { id: reqRow.resourceId },
        data: { status: 'AVAILABLE' },
      });
    }

    await createNotification(
      tx,
      reqRow.ownerId,
      'Return Completed',
      `${res.borrower.name} completed the return for "${reqRow.resource.title}".`
    );

    return res;
  });

  return sanitizeForViewer(updated, borrowerId);
}

async function submitReview(requestId, borrowerId, { rating, comment }) {
  const reqRow = await prisma.borrowRequest.findUnique({
    where: { id: requestId },
    include: { review: true },
  });
  if (!reqRow) throw new HttpError(404, 'Borrow request not found');
  if (reqRow.borrowerId !== borrowerId) {
    throw new HttpError(403, 'Only the borrower can rate this booking');
  }
  if (reqRow.status !== 'RETURNED') {
    throw new HttpError(409, 'You can only rate a booking after it is returned');
  }
  if (reqRow.review) {
    throw new HttpError(409, 'You have already rated this booking');
  }

  return prisma.review.create({
    data: {
      borrowRequestId: requestId,
      reviewerId: borrowerId,
      revieweeId: reqRow.ownerId,
      resourceId: reqRow.resourceId,
      rating,
      comment: comment || null,
    },
  });
}

module.exports = {
  createBorrowRequest,
  listMyRequests,
  listReceivedRequests,
  getRequestById,
  approveRequest,
  rejectRequest,
  cancelRequest,
  regenerateHandoverPin,
  verifyPickupPin,
  generateReturnPin,
  completeReturnWithPin,
  submitReview,
};
