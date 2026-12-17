const express = require('express');
const messageService = require('../services/messageService');
const { authenticate } = require('../middleware/auth');
const { validate, validateUuidParam } = require('../middleware/validate');
const { createMessageSchema } = require('../validators/schemas');

const router = express.Router();

router.use(authenticate);

router.get('/conversations', async (req, res, next) => {
  try {
    const conversations = await messageService.listConversations(req.user.id);
    res.json({ conversations });
  } catch (err) {
    next(err);
  }
});

router.get('/:requestId', validateUuidParam('requestId'), async (req, res, next) => {
  try {
    const messages = await messageService.listMessages(req.params.requestId, req.user.id);
    res.json({ messages });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:requestId',
  validateUuidParam('requestId'),
  validate(createMessageSchema),
  async (req, res, next) => {
    try {
      const message = await messageService.sendMessage(
        req.params.requestId,
        req.user.id,
        req.body.content
      );
      res.status(201).json({ message });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
