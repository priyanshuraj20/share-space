const express = require('express');
const reportService = require('../services/reportService');
const { authenticate, requireActiveAccount } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { createReportSchema } = require('../validators/schemas');

const router = express.Router();

router.post(
  '/',
  authenticate,
  requireActiveAccount,
  validate(createReportSchema),
  async (req, res, next) => {
    try {
      const report = await reportService.createReport(req.user.id, req.body);
      res.status(201).json({ report });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
