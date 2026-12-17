require('./loadEnv');

const PORT = Number(process.env.PORT) || 5000;
const NODE_ENV = process.env.NODE_ENV || 'development';
const JWT_SECRET = process.env.JWT_SECRET || (NODE_ENV === 'production' ? '' : 'sharespace-dev-secret');
const JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET ||
  (NODE_ENV === 'production' ? JWT_SECRET : 'sharespace-dev-refresh-secret');
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';
const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || '';
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || '';

if (NODE_ENV === 'production' && !JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable must be set in production');
}

module.exports = {
  PORT,
  NODE_ENV,
  JWT_SECRET,
  JWT_REFRESH_SECRET,
  ACCESS_TOKEN_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
  CORS_ORIGIN,
  MAX_LOAN_DAYS: 30,
  RAZORPAY_KEY_ID,
  RAZORPAY_KEY_SECRET,
};
