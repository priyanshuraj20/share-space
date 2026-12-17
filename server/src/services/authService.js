const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');
const {
  NODE_ENV,
  JWT_SECRET,
  JWT_REFRESH_SECRET,
  ACCESS_TOKEN_EXPIRES_IN,
  REFRESH_TOKEN_EXPIRES_IN,
} = require('../config/env');
const { HttpError } = require('../utils/errors');

const VALID_INVITE_CODES = new Set(['PARUL2026', 'CAMPUS2026', 'SHARESPACE2026']);

function normalizeCommunity(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return null;
  return cleaned
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

function shouldAutoVerify(email, inviteCode) {
  const lowerEmail = String(email || '').toLowerCase();
  if (
    lowerEmail.endsWith('.edu') ||
    lowerEmail.endsWith('.ac.in') ||
    lowerEmail.endsWith('.edu.in')
  ) {
    return true;
  }
  if (inviteCode && VALID_INVITE_CODES.has(inviteCode.trim().toUpperCase())) {
    return true;
  }
  return false;
}

function signAccessToken(user) {
  return jwt.sign({ userId: user.id, role: user.role }, JWT_SECRET, {
    expiresIn: ACCESS_TOKEN_EXPIRES_IN,
  });
}

function signRefreshToken(user) {
  return jwt.sign({ userId: user.id, type: 'refresh' }, JWT_REFRESH_SECRET, {
    expiresIn: REFRESH_TOKEN_EXPIRES_IN,
  });
}

function getCookieOptions(maxAgeMs) {
  const isProd = NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
    maxAge: maxAgeMs,
  };
}

function setAuthCookies(res, accessToken, refreshToken) {
  res.cookie('accessToken', accessToken, getCookieOptions(15 * 60 * 1000));
  res.cookie('refreshToken', refreshToken, getCookieOptions(7 * 24 * 60 * 60 * 1000));
}

function clearAuthCookies(res) {
  const isProd = NODE_ENV === 'production';
  const base = {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
  };
  res.clearCookie('accessToken', base);
  res.clearCookie('refreshToken', base);
}

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    community: user.community,
    avatarUrl: user.avatarUrl,
    isCommunityVerified: Boolean(user.isCommunityVerified),
    accountStatus: user.accountStatus,
    createdAt: user.createdAt,
  };
}

async function register({ name, email, password, phone, community, inviteCode }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new HttpError(409, 'Email is already registered');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const normalizedCommunity = normalizeCommunity(community);
  const isCommunityVerified = shouldAutoVerify(email, inviteCode);

  const user = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash,
      role: 'USER',
      phone: phone || null,
      community: normalizedCommunity,
      isCommunityVerified,
      accountStatus: 'ACTIVE',
    },
  });

  const safe = sanitizeUser(user);
  return {
    token: signAccessToken(safe),
    refreshToken: signRefreshToken(safe),
    user: safe,
  };
}

async function login({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, 'Invalid email or password');
  }

  const safe = sanitizeUser(user);
  return {
    token: signAccessToken(safe),
    refreshToken: signRefreshToken(safe),
    user: safe,
  };
}

async function refreshSession(refreshToken) {
  if (!refreshToken) {
    throw new HttpError(401, 'Refresh token missing');
  }

  let payload;
  try {
    payload = jwt.verify(refreshToken, JWT_REFRESH_SECRET);
  } catch {
    throw new HttpError(401, 'Invalid or expired refresh token');
  }

  const user = await prisma.user.findUnique({ where: { id: payload.userId } });
  if (!user) {
    throw new HttpError(401, 'User account not found');
  }

  const safe = sanitizeUser(user);
  return {
    token: signAccessToken(safe),
    refreshToken: signRefreshToken(safe),
    user: safe,
  };
}

async function updateProfile(userId, data) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.phone !== undefined && { phone: data.phone || null }),
      ...(data.community !== undefined && { community: normalizeCommunity(data.community) }),
      ...(data.avatarUrl !== undefined && { avatarUrl: data.avatarUrl || null }),
    },
  });
  return sanitizeUser(user);
}

module.exports = {
  register,
  login,
  refreshSession,
  updateProfile,
  setAuthCookies,
  clearAuthCookies,
};
