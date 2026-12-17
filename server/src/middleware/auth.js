const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');
const { JWT_SECRET } = require('../config/env');
const { HttpError } = require('../utils/errors');

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  phone: true,
  community: true,
  avatarUrl: true,
  isCommunityVerified: true,
  accountStatus: true,
  createdAt: true,
};

function extractAccessToken(req) {
  if (req.cookies?.accessToken) {
    return req.cookies.accessToken;
  }
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

async function authenticate(req, _res, next) {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      throw new HttpError(401, 'Authentication token required');
    }

    let payload;
    try {
      payload = jwt.verify(token, JWT_SECRET);
    } catch {
      throw new HttpError(401, 'Invalid or expired token');
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: USER_SELECT,
    });

    if (!user) {
      throw new HttpError(401, 'User account not found');
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

async function optionalAuthenticate(req, _res, next) {
  const token = extractAccessToken(req);
  if (!token) {
    return next();
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: USER_SELECT,
    });
    if (user) req.user = user;
  } catch {
    // Ignore invalid optional token on public browse
  }
  next();
}

function requireActiveAccount(req, _res, next) {
  if (!req.user || req.user.accountStatus === 'SUSPENDED') {
    return next(new HttpError(403, 'Your account is suspended and cannot perform this action'));
  }
  next();
}

module.exports = {
  authenticate,
  optionalAuthenticate,
  requireActiveAccount,
};
