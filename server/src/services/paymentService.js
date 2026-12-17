const crypto = require('crypto');
const Razorpay = require('razorpay');
const prisma = require('../config/prisma');
const { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } = require('../config/env');
const { HttpError } = require('../utils/errors');

function getRazorpayClient() {
  if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
    throw new HttpError(500, 'Razorpay credentials are not configured on the server');
  }
  return new Razorpay({
    key_id: RAZORPAY_KEY_ID,
    key_secret: RAZORPAY_KEY_SECRET,
  });
}

function computeBookingAmountInr(reqRow) {
  const days = Math.max(
    1,
    Math.round((reqRow.endDate.getTime() - reqRow.startDate.getTime()) / 86400000)
  );
  const deposit = reqRow.resource?.depositAmount ?? 100;
  const dailyRate = reqRow.resource?.dailyRate ?? 0;
  return Math.max(1, deposit + dailyRate * days);
}

async function createOrder(requestId, borrowerId) {
  const reqRow = await prisma.borrowRequest.findUnique({
    where: { id: requestId },
    include: { resource: true },
  });
  if (!reqRow) {
    throw new HttpError(404, 'Borrow request not found');
  }
  if (reqRow.borrowerId !== borrowerId) {
    throw new HttpError(403, 'Only the borrower can pay for this request');
  }
  if (reqRow.paymentStatus === 'PAID') {
    throw new HttpError(409, 'This booking has already been paid');
  }
  if (reqRow.status !== 'APPROVED') {
    throw new HttpError(409, 'Payment is only allowed for APPROVED requests');
  }

  const amountInr = computeBookingAmountInr(reqRow);
  const razorpay = getRazorpayClient();

  const order = await razorpay.orders.create({
    amount: amountInr * 100,
    currency: 'INR',
    receipt: `ss_${reqRow.id.slice(0, 32)}`,
    notes: {
      requestId: reqRow.id,
      resourceId: reqRow.resourceId,
    },
  });

  await prisma.borrowRequest.update({
    where: { id: reqRow.id },
    data: {
      razorpayOrderId: order.id,
      paidAmount: amountInr,
    },
  });

  return {
    orderId: order.id,
    amount: order.amount,
    amountInr,
    currency: order.currency,
    keyId: RAZORPAY_KEY_ID,
  };
}

async function verifyPayment(
  borrowerId,
  { requestId, razorpay_order_id, razorpay_payment_id, razorpay_signature }
) {
  const reqRow = await prisma.borrowRequest.findUnique({
    where: { id: requestId },
    include: { resource: true },
  });
  if (!reqRow) {
    throw new HttpError(404, 'Borrow request not found');
  }
  if (reqRow.borrowerId !== borrowerId) {
    throw new HttpError(403, 'Only the borrower can verify payment for this request');
  }

  // Idempotency: already paid -> return 200 without double-charging
  if (reqRow.paymentStatus === 'PAID') {
    return { request: reqRow, alreadyPaid: true };
  }

  if (reqRow.status !== 'APPROVED') {
    throw new HttpError(409, 'Only APPROVED requests can be confirmed via payment');
  }

  // Prevent cross-request payment replay
  if (!reqRow.razorpayOrderId || reqRow.razorpayOrderId !== razorpay_order_id) {
    throw new HttpError(400, 'Order ID does not match this borrow request');
  }

  if (!RAZORPAY_KEY_SECRET) {
    throw new HttpError(500, 'Razorpay secret is not configured');
  }

  const expectedSig = crypto
    .createHmac('sha256', RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  const sigBuf = Buffer.from(razorpay_signature, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new HttpError(400, 'Invalid Razorpay payment signature');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.borrowRequest.update({
      where: { id: reqRow.id },
      data: {
        paymentStatus: 'PAID',
        status: 'CONFIRMED',
        razorpayPaymentId: razorpay_payment_id,
      },
      include: {
        resource: {
          select: {
            id: true,
            title: true,
            condition: true,
            location: true,
            status: true,
            depositAmount: true,
            dailyRate: true,
            category: { select: { id: true, name: true } },
          },
        },
        owner: { select: { id: true, name: true, email: true, community: true, phone: true } },
        borrower: { select: { id: true, name: true, email: true, community: true, phone: true } },
        review: { select: { id: true, rating: true, comment: true, createdAt: true } },
      },
    });

    await tx.notification.create({
      data: {
        userId: reqRow.ownerId,
        title: 'Booking Confirmed & Paid',
        message: `${res.borrower.name} paid ₹${reqRow.paidAmount} deposit for "${reqRow.resource.title}". Ready for pickup PIN verification.`,
      },
    });

    return res;
  });

  return { request: updated, alreadyPaid: false };
}

async function refundDeposit(razorpayPaymentId, depositAmountInr) {
  if (!razorpayPaymentId || !RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
    return null;
  }
  const amountPaise = Math.max(1, depositAmountInr) * 100;
  const razorpay = getRazorpayClient();

  try {
    const refund = await razorpay.payments.refund(razorpayPaymentId, { amount: amountPaise });
    return refund?.id || null;
  } catch (err) {
    // Razorpay Test UPI/Card payments may still be in "authorized" state; capture then refund
    if (err?.statusCode === 400) {
      try {
        await razorpay.payments.capture(razorpayPaymentId, amountPaise, 'INR');
        const refund = await razorpay.payments.refund(razorpayPaymentId, { amount: amountPaise });
        return refund?.id || null;
      } catch (retryErr) {
        console.warn(
          'Razorpay test refund fallback (non-blocking):',
          retryErr?.error?.description || retryErr?.message || 'Test refund unavailable'
        );
        return null;
      }
    }
    console.warn(
      'Razorpay test refund fallback (non-blocking):',
      err?.error?.description || err?.message || 'Test refund unavailable'
    );
    return null;
  }
}

module.exports = {
  createOrder,
  verifyPayment,
  refundDeposit,
};
