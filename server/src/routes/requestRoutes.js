const express = require('express');
const borrowService = require('../services/borrowService');
const { authenticate, requireActiveAccount } = require('../middleware/auth');
const { validate, validateUuidParam } = require('../middleware/validate');
const { createBorrowRequestSchema, pinSchema, reviewSchema } = require('../validators/schemas');

const router = express.Router();

router.use(authenticate);

router.post(
  '/',
  requireActiveAccount,
  validate(createBorrowRequestSchema),
  async (req, res, next) => {
    try {
      const request = await borrowService.createBorrowRequest(req.user.id, req.body);
      res.status(201).json({ request });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/my', async (req, res, next) => {
  try {
    const requests = await borrowService.listMyRequests(req.user.id);
    res.json({ requests });
  } catch (err) {
    next(err);
  }
});

router.get('/received', async (req, res, next) => {
  try {
    const requests = await borrowService.listReceivedRequests(req.user.id);
    res.json({ requests });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', validateUuidParam('id'), async (req, res, next) => {
  try {
    const request = await borrowService.getRequestById(req.params.id, req.user.id);
    res.json({ request });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/approve', validateUuidParam('id'), async (req, res, next) => {
  try {
    const request = await borrowService.approveRequest(req.params.id, req.user.id);
    res.json({ request });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/reject', validateUuidParam('id'), async (req, res, next) => {
  try {
    const request = await borrowService.rejectRequest(req.params.id, req.user.id);
    res.json({ request });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/cancel', validateUuidParam('id'), async (req, res, next) => {
  try {
    const request = await borrowService.cancelRequest(req.params.id, req.user.id);
    res.json({ request });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/regenerate-handover-pin', validateUuidParam('id'), async (req, res, next) => {
  try {
    const request = await borrowService.regenerateHandoverPin(req.params.id, req.user.id);
    res.json({ request });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id/verify-pickup',
  validateUuidParam('id'),
  validate(pinSchema),
  async (req, res, next) => {
    try {
      const request = await borrowService.verifyPickupPin(
        req.params.id,
        req.user.id,
        req.body.pin
      );
      res.json({ request });
    } catch (err) {
      next(err);
    }
  }
);

router.patch('/:id/generate-return-pin', validateUuidParam('id'), async (req, res, next) => {
  try {
    const request = await borrowService.generateReturnPin(req.params.id, req.user.id);
    res.json({ request });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id/complete-return',
  validateUuidParam('id'),
  validate(pinSchema),
  async (req, res, next) => {
    try {
      const request = await borrowService.completeReturnWithPin(
        req.params.id,
        req.user.id,
        req.body.pin
      );
      res.json({ request });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/review',
  validateUuidParam('id'),
  validate(reviewSchema),
  async (req, res, next) => {
    try {
      const review = await borrowService.submitReview(req.params.id, req.user.id, req.body);
      res.status(201).json({ review });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
