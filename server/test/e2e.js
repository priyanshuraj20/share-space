require('../src/config/loadEnv');
const assert = require('assert');
const crypto = require('crypto');
const prisma = require('../src/config/prisma');
const { RAZORPAY_KEY_SECRET } = require('../src/config/env');
const app = require('../src/app');

function addDays(base, days) {
  const dt = new Date(base.getTime() + days * 86400000);
  return dt.toISOString().slice(0, 10);
}

async function req(baseUrl, method, path, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function run() {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  let passed = 0;
  let failed = 0;
  const createdResourceIds = [];
  const createdUserEmails = [];

  async function check(name, fn) {
    try {
      await fn();
      console.log(`PASS: ${name}`);
      passed += 1;
    } catch (err) {
      console.error(`FAIL: ${name} -> ${err.message}`);
      failed += 1;
    }
  }

  const today = new Date();
  const yesterday = addDays(today, -1);
  const d1 = addDays(today, 1);
  const d2 = addDays(today, 2);
  const d3 = addDays(today, 3);
  const d4 = addDays(today, 4);
  const d5 = addDays(today, 5);

  let aliceToken;
  let bobToken;
  let tempUserToken;
  let calcResourceId;
  let categories;

  try {
    await check('TEST 0: Health check & seeded categories/resources', async () => {
      const h = await req(baseUrl, 'GET', '/api/health');
      assert.strictEqual(h.status, 200);
      assert.strictEqual(h.data.status, 'ok');

      const c = await req(baseUrl, 'GET', '/api/resources/categories');
      assert.strictEqual(c.status, 200);
      assert.ok(c.data.categories.length >= 7);
      categories = c.data.categories;
    });

    await check('Auth: login Alice & Bob + register temp user + duplicate email (409)', async () => {
      const a = await req(baseUrl, 'POST', '/api/auth/login', {
        body: { email: 'alice@sharespace.local', password: 'password123' },
      });
      const b = await req(baseUrl, 'POST', '/api/auth/login', {
        body: { email: 'bob@sharespace.local', password: 'password123' },
      });
      assert.strictEqual(a.status, 200);
      assert.strictEqual(b.status, 200);
      aliceToken = a.data.token;
      bobToken = b.data.token;

      const email = `temp_${Date.now()}@sharespace.local`;
      createdUserEmails.push(email);
      const reg = await req(baseUrl, 'POST', '/api/auth/register', {
        body: {
          name: 'Temp Tester',
          email,
          password: 'password123',
          community: '  parul   university ',
          inviteCode: 'PARUL2026',
        },
      });
      assert.strictEqual(reg.status, 201);
      assert.strictEqual(reg.data.user.community, 'Parul University');
      assert.strictEqual(reg.data.user.isCommunityVerified, true);
      tempUserToken = reg.data.token;

      const dup = await req(baseUrl, 'POST', '/api/auth/register', {
        body: { name: 'Dup', email, password: 'password123' },
      });
      assert.strictEqual(dup.status, 409);

      // Verify httpOnly accessToken & refreshToken cookies + /api/auth/refresh + /api/auth/logout
      const cookieLogin = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'alice@sharespace.local', password: 'password123' }),
      });
      assert.strictEqual(cookieLogin.status, 200);
      const setCookies = cookieLogin.headers.getSetCookie ? cookieLogin.headers.getSetCookie() : [];
      const cookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');
      assert.ok(cookieHeader.includes('accessToken='));
      assert.ok(cookieHeader.includes('refreshToken='));

      const refreshRes = await fetch(`${baseUrl}/api/auth/refresh`, {
        method: 'POST',
        headers: { Cookie: cookieHeader },
      });
      assert.strictEqual(refreshRes.status, 200);

      const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: { Cookie: cookieHeader },
      });
      assert.strictEqual(logoutRes.status, 200);
    });

    await check('TEST 1 & 2: Create resource & discover via search/category filter', async () => {
      const elec = categories.find((c) => c.name === 'Electronics');
      const created = await req(baseUrl, 'POST', '/api/resources', {
        token: aliceToken,
        body: {
          title: 'E2E Scientific Calculator',
          description: 'Casio fx-991CW for calculus and stats exams',
          categoryId: elec.id,
          condition: 'LIKE_NEW',
          location: 'North Hostel',
          sharingInstructions: 'Meet at hostel lobby',
        },
      });
      assert.strictEqual(created.status, 201);
      calcResourceId = created.data.resource.id;
      createdResourceIds.push(calcResourceId);

      const found = await req(
        baseUrl,
        'GET',
        `/api/resources?search=Calculator&categoryId=${elec.id}&community=North`
      );
      assert.strictEqual(found.status, 200);
      assert.ok(found.data.resources.some((r) => r.id === calcResourceId));

      const detail = await req(baseUrl, 'GET', `/api/resources/${calcResourceId}`);
      assert.strictEqual(detail.status, 200);
      assert.strictEqual(detail.data.resource.title, 'E2E Scientific Calculator');
    });

    await check('Edge cases: own resource borrow, past date, end <= start, unauthorized edit', async () => {
      const own = await req(baseUrl, 'POST', '/api/requests', {
        token: aliceToken,
        body: { resourceId: calcResourceId, startDate: d1, endDate: d3 },
      });
      assert.strictEqual(own.status, 400);

      const past = await req(baseUrl, 'POST', '/api/requests', {
        token: bobToken,
        body: { resourceId: calcResourceId, startDate: yesterday, endDate: d2 },
      });
      assert.strictEqual(past.status, 400);

      const badEnd = await req(baseUrl, 'POST', '/api/requests', {
        token: bobToken,
        body: { resourceId: calcResourceId, startDate: d3, endDate: d3 },
      });
      assert.strictEqual(badEnd.status, 400);

      const badEdit = await req(baseUrl, 'PUT', `/api/resources/${calcResourceId}`, {
        token: bobToken,
        body: { title: 'Unauthorized Edit' },
      });
      assert.strictEqual(badEdit.status, 403);
    });

    await check('TEST 3, 4, 5, 6, 7, 8: Full lifecycle, inclusive overlap & concurrent approval lock', async () => {
      const rBob = await req(baseUrl, 'POST', '/api/requests', {
        token: bobToken,
        body: { resourceId: calcResourceId, startDate: d1, endDate: d3, message: 'Need for exam' },
      });
      const rTemp = await req(baseUrl, 'POST', '/api/requests', {
        token: tempUserToken,
        body: { resourceId: calcResourceId, startDate: d3, endDate: d5, message: 'Inclusive overlap on d3' },
      });
      assert.strictEqual(rBob.status, 201);
      assert.strictEqual(rTemp.status, 201);

      // Unauthorized approve by borrower (TEST 7)
      const unauthApprove = await req(baseUrl, 'PATCH', `/api/requests/${rBob.data.request.id}/approve`, {
        token: bobToken,
      });
      assert.strictEqual(unauthApprove.status, 403);

      // Duplicate PENDING request by same borrower for same item -> 409
      const dupPending = await req(baseUrl, 'POST', '/api/requests', {
        token: bobToken,
        body: { resourceId: calcResourceId, startDate: d4, endDate: d5 },
      });
      assert.strictEqual(dupPending.status, 409);

      // Concurrent approval race test (TEST 6): only 1 can succeed, the other gets 409 or auto-REJECTED
      const [res1, res2] = await Promise.all([
        req(baseUrl, 'PATCH', `/api/requests/${rBob.data.request.id}/approve`, { token: aliceToken }),
        req(baseUrl, 'PATCH', `/api/requests/${rTemp.data.request.id}/approve`, { token: aliceToken }),
      ]);
      const statuses = [res1.status, res2.status].sort();
      assert.deepStrictEqual(statuses, [200, 409]);

      const approvedId = res1.status === 200 ? rBob.data.request.id : rTemp.data.request.id;
      const otherId = res1.status === 200 ? rTemp.data.request.id : rBob.data.request.id;
      const otherBorrowerToken = res1.status === 200 ? tempUserToken : bobToken;
      const approvedBorrowerToken = res1.status === 200 ? bobToken : tempUserToken;

      // Losing overlapping pending request was auto-rejected on approve
      const otherGet = await req(baseUrl, 'GET', `/api/requests/${otherId}`, { token: aliceToken });
      assert.strictEqual(otherGet.status, 200);
      assert.strictEqual(otherGet.data.request.status, 'REJECTED');

      // Cannot approve a rejected request
      const approveRej = await req(baseUrl, 'PATCH', `/api/requests/${otherId}/approve`, {
        token: aliceToken,
      });
      assert.strictEqual(approveRej.status, 409);

      // Cannot delete resource with active APPROVED booking
      const delBlocked = await req(baseUrl, 'DELETE', `/api/resources/${calcResourceId}`, {
        token: aliceToken,
      });
      assert.strictEqual(delBlocked.status, 409);

      // Before payment, handoverPin is hidden from borrower
      const prePayReqs = await req(baseUrl, 'GET', '/api/requests/my', { token: approvedBorrowerToken });
      const prePay = prePayReqs.data.requests.find((x) => x.id === approvedId);
      assert.strictEqual(prePay.handoverPin, undefined);

      // Razorpay create-order + HMAC verify + idempotency
      const orderRes = await req(baseUrl, 'POST', '/api/payments/create-order', {
        token: approvedBorrowerToken,
        body: { requestId: approvedId },
      });
      assert.strictEqual(orderRes.status, 200);
      assert.ok(orderRes.data.orderId);

      const fakePayId = `pay_test_${Date.now()}`;
      const badVerify = await req(baseUrl, 'POST', '/api/payments/verify', {
        token: approvedBorrowerToken,
        body: {
          requestId: approvedId,
          razorpay_order_id: orderRes.data.orderId,
          razorpay_payment_id: fakePayId,
          razorpay_signature: 'invalid_signature',
        },
      });
      assert.strictEqual(badVerify.status, 400);

      const validSig = crypto
        .createHmac('sha256', RAZORPAY_KEY_SECRET)
        .update(`${orderRes.data.orderId}|${fakePayId}`)
        .digest('hex');

      const goodVerify = await req(baseUrl, 'POST', '/api/payments/verify', {
        token: approvedBorrowerToken,
        body: {
          requestId: approvedId,
          razorpay_order_id: orderRes.data.orderId,
          razorpay_payment_id: fakePayId,
          razorpay_signature: validSig,
        },
      });
      assert.strictEqual(goodVerify.status, 200);
      assert.strictEqual(goodVerify.data.request.status, 'CONFIRMED');
      assert.strictEqual(goodVerify.data.request.paymentStatus, 'PAID');

      // Delete resource blocked with 409 when a CONFIRMED booking exists
      const delBlockedConfirmed = await req(baseUrl, 'DELETE', `/api/resources/${calcResourceId}`, {
        token: aliceToken,
      });
      assert.strictEqual(delBlockedConfirmed.status, 409);

      // Idempotency check
      const idempVerify = await req(baseUrl, 'POST', '/api/payments/verify', {
        token: approvedBorrowerToken,
        body: {
          requestId: approvedId,
          razorpay_order_id: orderRes.data.orderId,
          razorpay_payment_id: fakePayId,
          razorpay_signature: validSig,
        },
      });
      assert.strictEqual(idempVerify.status, 200);
      assert.strictEqual(idempVerify.data.alreadyPaid, true);

      // Owner cannot see handoverPin, borrower CAN see handoverPin after payment
      assert.strictEqual(res1.status === 200 ? res1.data.request.handoverPin : res2.data.request.handoverPin, undefined);
      const borrowerReqs = await req(baseUrl, 'GET', '/api/requests/my', { token: approvedBorrowerToken });
      const myApproved = borrowerReqs.data.requests.find((x) => x.id === approvedId);
      assert.match(myApproved.handoverPin, /^\d{6}$/);

      // Wrong pickup PIN decrements attempts
      const wrongPickup = await req(baseUrl, 'PATCH', `/api/requests/${approvedId}/verify-pickup`, {
        token: aliceToken,
        body: { pin: '000000' === myApproved.handoverPin ? '000001' : '000000' },
      });
      assert.strictEqual(wrongPickup.status, 400);
      assert.ok(wrongPickup.data.error.includes('4 attempts left'));

      // Regenerate handover PIN
      const regen = await req(baseUrl, 'PATCH', `/api/requests/${approvedId}/regenerate-handover-pin`, {
        token: approvedBorrowerToken,
      });
      assert.strictEqual(regen.status, 200);
      const freshHandoverPin = regen.data.request.handoverPin;
      assert.match(freshHandoverPin, /^\d{6}$/);

      // Verify pickup with valid PIN -> BORROWED + borrowedAt set + handoverPin cleared
      const borrowed = await req(baseUrl, 'PATCH', `/api/requests/${approvedId}/verify-pickup`, {
        token: aliceToken,
        body: { pin: freshHandoverPin },
      });
      assert.strictEqual(borrowed.status, 200);
      assert.strictEqual(borrowed.data.request.status, 'BORROWED');
      assert.ok(borrowed.data.request.borrowedAt);

      // Borrower cannot complete return before owner generates return PIN
      const noReturnPin = await req(baseUrl, 'PATCH', `/api/requests/${approvedId}/complete-return`, {
        token: approvedBorrowerToken,
        body: { pin: '123456' },
      });
      assert.strictEqual(noReturnPin.status, 400);

      // Owner generates return PIN
      const genRet = await req(baseUrl, 'PATCH', `/api/requests/${approvedId}/generate-return-pin`, {
        token: aliceToken,
      });
      assert.strictEqual(genRet.status, 200);
      const returnPin = genRet.data.request.returnPin;
      assert.match(returnPin, /^\d{6}$/);

      // Wrong return PIN
      const wrongRet = await req(baseUrl, 'PATCH', `/api/requests/${approvedId}/complete-return`, {
        token: approvedBorrowerToken,
        body: { pin: returnPin === '999999' ? '999998' : '999999' },
      });
      assert.strictEqual(wrongRet.status, 400);
      assert.ok(wrongRet.data.error.includes('4 attempts left'));

      // Complete return with valid return PIN -> RETURNED + returnedAt set
      const confRet = await req(baseUrl, 'PATCH', `/api/requests/${approvedId}/complete-return`, {
        token: approvedBorrowerToken,
        body: { pin: returnPin },
      });
      assert.strictEqual(confRet.status, 200);
      assert.strictEqual(confRet.data.request.status, 'RETURNED');
      assert.ok(confRet.data.request.returnedAt);

      // Cannot cancel returned request
      const cancelRet = await req(baseUrl, 'PATCH', `/api/requests/${approvedId}/cancel`, {
        token: approvedBorrowerToken,
      });
      assert.strictEqual(cancelRet.status, 409);

      // One-time 1-5 star rating on RETURNED booking
      const rate1 = await req(baseUrl, 'POST', `/api/requests/${approvedId}/review`, {
        token: approvedBorrowerToken,
        body: { rating: 5, comment: 'Smooth pickup and return!' },
      });
      assert.strictEqual(rate1.status, 201);

      const rateDup = await req(baseUrl, 'POST', `/api/requests/${approvedId}/review`, {
        token: approvedBorrowerToken,
        body: { rating: 4 },
      });
      assert.strictEqual(rateDup.status, 409);

      // Verify notifications were created
      const notifs = await req(baseUrl, 'GET', '/api/notifications', { token: aliceToken });
      assert.strictEqual(notifs.status, 200);
      assert.ok(notifs.data.notifications.length > 0);

      // Verify dashboard stats
      const dash = await req(baseUrl, 'GET', '/api/dashboard/stats', { token: aliceToken });
      assert.strictEqual(dash.status, 200);
      assert.ok(dash.data.stats.totalListed >= 1);
      assert.strictEqual(typeof dash.data.stats.overdueResources, 'number');

      // Verify owner earnings endpoint
      const earn = await req(baseUrl, 'GET', '/api/dashboard/earnings', { token: aliceToken });
      assert.strictEqual(earn.status, 200);
      assert.ok(earn.data.summary.completedCount >= 1);

      // Verify Owner <-> Renter messaging on booking + 403 for non-participant
      const sendMsg = await req(baseUrl, 'POST', `/api/messages/${approvedId}`, {
        token: approvedBorrowerToken,
        body: { content: 'Thanks for lending the calculator!' },
      });
      assert.strictEqual(sendMsg.status, 201);

      const getMsgs = await req(baseUrl, 'GET', `/api/messages/${approvedId}`, {
        token: aliceToken,
      });
      assert.strictEqual(getMsgs.status, 200);
      assert.strictEqual(getMsgs.data.messages.length, 1);

      const convos = await req(baseUrl, 'GET', '/api/messages/conversations', {
        token: aliceToken,
      });
      assert.strictEqual(convos.status, 200);
      assert.ok(convos.data.conversations.some((c) => c.id === approvedId));

      const nonParticipantMsg = await req(baseUrl, 'GET', `/api/messages/${approvedId}`, {
        token: otherBorrowerToken,
      });
      assert.strictEqual(nonParticipantMsg.status, 403);
    });

    await check('IDOR & Reporting: non-owner/non-borrower blocked (403) + report listing (201)', async () => {
      const report = await req(baseUrl, 'POST', '/api/reports', {
        token: bobToken,
        body: { resourceId: calcResourceId, reason: 'Test report', description: 'E2E check' },
      });
      assert.strictEqual(report.status, 201);

      const badDel = await req(baseUrl, 'DELETE', `/api/resources/${calcResourceId}`, {
        token: bobToken,
      });
      assert.strictEqual(badDel.status, 403);
    });

    await check('Edge cases: 5-attempt PIN lockout, payment replay/IDOR, overdue block, soft-delete', async () => {
      // Create a fresh booking for edge-case checks
      const rEdge = await req(baseUrl, 'POST', '/api/requests', {
        token: bobToken,
        body: { resourceId: calcResourceId, startDate: d1, endDate: d2 },
      });
      assert.strictEqual(rEdge.status, 201);
      const edgeId = rEdge.data.request.id;

      // Non-borrower cannot create payment order (403)
      const nonBorrowerPay = await req(baseUrl, 'POST', '/api/payments/create-order', {
        token: aliceToken,
        body: { requestId: edgeId },
      });
      assert.strictEqual(nonBorrowerPay.status, 403);

      // Approve -> create order -> verify with mismatched orderId (replay check -> 400)
      const appEdge = await req(baseUrl, 'PATCH', `/api/requests/${edgeId}/approve`, { token: aliceToken });
      assert.strictEqual(appEdge.status, 200);

      const ordEdge = await req(baseUrl, 'POST', '/api/payments/create-order', {
        token: bobToken,
        body: { requestId: edgeId },
      });
      assert.strictEqual(ordEdge.status, 200);

      const replaySig = crypto
        .createHmac('sha256', RAZORPAY_KEY_SECRET)
        .update(`order_wrong_replay|pay_test_replay`)
        .digest('hex');
      const replayRes = await req(baseUrl, 'POST', '/api/payments/verify', {
        token: bobToken,
        body: {
          requestId: edgeId,
          razorpay_order_id: 'order_wrong_replay',
          razorpay_payment_id: 'pay_test_replay',
          razorpay_signature: replaySig,
        },
      });
      assert.strictEqual(replayRes.status, 400);

      // Complete valid payment -> CONFIRMED
      const payId = `pay_edge_${Date.now()}`;
      const goodSig = crypto
        .createHmac('sha256', RAZORPAY_KEY_SECRET)
        .update(`${ordEdge.data.orderId}|${payId}`)
        .digest('hex');
      const verRes = await req(baseUrl, 'POST', '/api/payments/verify', {
        token: bobToken,
        body: {
          requestId: edgeId,
          razorpay_order_id: ordEdge.data.orderId,
          razorpay_payment_id: payId,
          razorpay_signature: goodSig,
        },
      });
      assert.strictEqual(verRes.status, 200);
      assert.strictEqual(verRes.data.request.status, 'CONFIRMED');

      // Exhaust 5 wrong pickup PIN attempts -> 5th returns "Max attempts reached", 6th blocked even with valid PIN
      const bobList = await req(baseUrl, 'GET', '/api/requests/my', { token: bobToken });
      const realPin = bobList.data.requests.find((x) => x.id === edgeId).handoverPin;
      const wrongPin = realPin === '000000' ? '000001' : '000000';

      for (let i = 0; i < 5; i += 1) {
        const w = await req(baseUrl, 'PATCH', `/api/requests/${edgeId}/verify-pickup`, {
          token: aliceToken,
          body: { pin: wrongPin },
        });
        assert.strictEqual(w.status, 400);
      }
      const lockedOut = await req(baseUrl, 'PATCH', `/api/requests/${edgeId}/verify-pickup`, {
        token: aliceToken,
        body: { pin: realPin },
      });
      assert.strictEqual(lockedOut.status, 400);
      assert.ok(lockedOut.data.error.includes('Max attempts reached'));

      // Cancel CONFIRMED booking succeeds
      const cancelConfirmed = await req(baseUrl, 'PATCH', `/api/requests/${edgeId}/cancel`, {
        token: bobToken,
      });
      assert.strictEqual(cancelConfirmed.status, 200);
      assert.strictEqual(cancelConfirmed.data.request.status, 'CANCELLED');

      // Overdue borrower blocked from creating new requests (403)
      const tempUser = await prisma.user.findFirst({ where: { email: createdUserEmails[0] } });
      await prisma.borrowRequest.create({
        data: {
          resourceId: calcResourceId,
          ownerId: (await prisma.user.findUnique({ where: { email: 'alice@sharespace.local' } })).id,
          borrowerId: tempUser.id,
          startDate: new Date(Date.now() - 5 * 86400000),
          endDate: new Date(Date.now() - 1 * 86400000),
          status: 'BORROWED',
        },
      });
      const overdueBlocked = await req(baseUrl, 'POST', '/api/requests', {
        token: tempUserToken,
        body: { resourceId: calcResourceId, startDate: d3, endDate: d4 },
      });
      assert.strictEqual(overdueBlocked.status, 403);

      // Clear overdue to test soft-delete after all active bookings are gone
      await prisma.borrowRequest.updateMany({
        where: { resourceId: calcResourceId, status: 'BORROWED' },
        data: { status: 'RETURNED' },
      });
      const softDel = await req(baseUrl, 'DELETE', `/api/resources/${calcResourceId}`, {
        token: aliceToken,
      });
      assert.strictEqual(softDel.status, 200);

      const getAfterDel = await req(baseUrl, 'GET', `/api/resources/${calcResourceId}`);
      assert.strictEqual(getAfterDel.status, 404);
    });
  } finally {
    // Cleanup E2E test records so demo data remains clean
    if (createdResourceIds.length > 0) {
      await prisma.report.deleteMany({ where: { resourceId: { in: createdResourceIds } } });
      await prisma.borrowRequest.deleteMany({ where: { resourceId: { in: createdResourceIds } } });
      await prisma.resource.deleteMany({ where: { id: { in: createdResourceIds } } });
    }
    if (createdUserEmails.length > 0) {
      await prisma.user.deleteMany({ where: { email: { in: createdUserEmails } } });
    }
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
