const express = require('express');
const resourceService = require('../services/resourceService');
const { authenticate, optionalAuthenticate, requireActiveAccount } = require('../middleware/auth');
const { validate, validateUuidParam } = require('../middleware/validate');
const { resourceSchema, resourceUpdateSchema } = require('../validators/schemas');

const router = express.Router();

router.get('/categories', async (_req, res, next) => {
  try {
    const categories = await resourceService.listCategories();
    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

router.get('/', optionalAuthenticate, async (req, res, next) => {
  try {
    const resources = await resourceService.listResources(req.query, req.user || null);
    res.json({ resources });
  } catch (err) {
    next(err);
  }
});

router.get('/my', authenticate, async (req, res, next) => {
  try {
    const resources = await resourceService.listMyResources(req.user.id);
    res.json({ resources });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', validateUuidParam('id'), async (req, res, next) => {
  try {
    const resource = await resourceService.getResourceById(req.params.id);
    res.json({ resource });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  authenticate,
  requireActiveAccount,
  validate(resourceSchema),
  async (req, res, next) => {
    try {
      const resource = await resourceService.createResource(req.user.id, req.body);
      res.status(201).json({ resource });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/:id',
  authenticate,
  requireActiveAccount,
  validateUuidParam('id'),
  validate(resourceUpdateSchema),
  async (req, res, next) => {
    try {
      const resource = await resourceService.updateResource(req.params.id, req.user.id, req.body);
      res.json({ resource });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/:id', authenticate, validateUuidParam('id'), async (req, res, next) => {
  try {
    const result = await resourceService.deleteResource(req.params.id, req.user.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
