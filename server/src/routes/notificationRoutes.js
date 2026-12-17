const express = require('express');
const notificationService = require('../services/notificationService');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    const notifications = await notificationService.listMyNotifications(req.user.id);
    res.json({ notifications });
  } catch (err) {
    next(err);
  }
});

router.patch('/read-all', async (req, res, next) => {
  try {
    const result = await notificationService.markAllRead(req.user.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
