const express = require('express');
const authService = require('../services/authService');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { registerSchema, loginSchema, updateProfileSchema } = require('../validators/schemas');

const router = express.Router();

router.post('/register', validate(registerSchema), async (req, res, next) => {
  try {
    const { token, refreshToken, user } = await authService.register(req.body);
    authService.setAuthCookies(res, token, refreshToken);
    res.status(201).json({ user, token });
  } catch (err) {
    next(err);
  }
});

router.post('/login', validate(loginSchema), async (req, res, next) => {
  try {
    const { token, refreshToken, user } = await authService.login(req.body);
    authService.setAuthCookies(res, token, refreshToken);
    res.json({ user, token });
  } catch (err) {
    next(err);
  }
});

router.post('/refresh', async (req, res, next) => {
  try {
    const tokenFromCookie = req.cookies?.refreshToken;
    const { token, refreshToken, user } = await authService.refreshSession(tokenFromCookie);
    authService.setAuthCookies(res, token, refreshToken);
    res.json({ user, token });
  } catch (err) {
    authService.clearAuthCookies(res);
    next(err);
  }
});

router.post('/logout', (_req, res) => {
  authService.clearAuthCookies(res);
  res.json({ message: 'Logged out successfully' });
});

router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

router.put('/profile', authenticate, validate(updateProfileSchema), async (req, res, next) => {
  try {
    const user = await authService.updateProfile(req.user.id, req.body);
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
