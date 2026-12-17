const express = require('express');
const dashboardService = require('../services/dashboardService');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.get('/stats', authenticate, async (req, res, next) => {
  try {
    const stats = await dashboardService.getUserDashboardStats(req.user.id);
    res.json({ stats });
  } catch (err) {
    next(err);
  }
});

router.get('/earnings', authenticate, async (req, res, next) => {
  try {
    const earnings = await dashboardService.getOwnerEarnings(req.user.id);
    res.json(earnings);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
