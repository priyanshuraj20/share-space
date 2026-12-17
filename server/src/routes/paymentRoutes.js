const express = require('express');
const paymentService = require('../services/paymentService');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { createOrderSchema, verifyPaymentSchema } = require('../validators/schemas');

const router = express.Router();

router.use(authenticate);

router.post('/create-order', validate(createOrderSchema), async (req, res, next) => {
  try {
    const order = await paymentService.createOrder(req.body.requestId, req.user.id);
    res.json(order);
  } catch (err) {
    next(err);
  }
});

router.post('/verify', validate(verifyPaymentSchema), async (req, res, next) => {
  try {
    const result = await paymentService.verifyPayment(req.user.id, req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
