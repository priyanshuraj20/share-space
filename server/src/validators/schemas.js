const { z } = require('zod');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  community: z.string().trim().max(120).optional().or(z.literal('')),
  inviteCode: z.string().trim().max(50).optional().or(z.literal('')),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(30).optional().nullable(),
  community: z.string().trim().max(120).optional().nullable(),
  avatarUrl: z.string().trim().url('Avatar must be a valid URL').optional().nullable().or(z.literal('')),
});

const resourceSchema = z.object({
  title: z.string().trim().min(2, 'Title is required').max(120),
  description: z.string().trim().min(5, 'Description must be at least 5 characters').max(2000),
  categoryId: z.string().uuid('Valid categoryId is required'),
  condition: z.enum(['NEW', 'LIKE_NEW', 'GOOD', 'FAIR']),
  location: z.string().trim().min(2, 'Location is required').max(150),
  imageUrl: z.string().trim().url('Image URL must be valid').optional().nullable().or(z.literal('')),
  sharingInstructions: z.string().trim().max(1000).optional().nullable().or(z.literal('')),
  dailyRate: z.coerce.number().int().min(0, 'Daily rate must be 0 or more').max(100000).optional(),
  status: z.enum(['AVAILABLE', 'UNAVAILABLE']).optional(),
});

const resourceUpdateSchema = resourceSchema.partial();

const createBorrowRequestSchema = z.object({
  resourceId: z.string().uuid('Valid resourceId is required'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'startDate must be YYYY-MM-DD'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'endDate must be YYYY-MM-DD'),
  message: z.string().trim().max(500).optional().or(z.literal('')),
});

const createReportSchema = z.object({
  resourceId: z.string().uuid('Valid resourceId is required'),
  reason: z.string().trim().min(3, 'Reason is required').max(120),
  description: z.string().trim().max(1000).optional().or(z.literal('')),
});

const createMessageSchema = z.object({
  content: z.string().trim().min(1, 'Message cannot be empty').max(1000),
});

const pinSchema = z.object({
  pin: z.string().trim().regex(/^\d{6}$/, 'PIN must be a 6-digit number'),
});

const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1, 'Rating must be 1 to 5').max(5, 'Rating must be 1 to 5'),
  comment: z.string().trim().max(500).optional().or(z.literal('')),
});

const createOrderSchema = z.object({
  requestId: z.string().uuid('Valid requestId is required'),
});

const verifyPaymentSchema = z.object({
  requestId: z.string().uuid('Valid requestId is required'),
  razorpay_order_id: z.string().min(1, 'razorpay_order_id is required'),
  razorpay_payment_id: z.string().min(1, 'razorpay_payment_id is required'),
  razorpay_signature: z.string().min(1, 'razorpay_signature is required'),
});

module.exports = {
  registerSchema,
  loginSchema,
  updateProfileSchema,
  resourceSchema,
  resourceUpdateSchema,
  createBorrowRequestSchema,
  createReportSchema,
  createMessageSchema,
  pinSchema,
  reviewSchema,
  createOrderSchema,
  verifyPaymentSchema,
};
