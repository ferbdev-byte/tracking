import { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';

/**
 * Key generator for rate-limiting:
 * Verifies JWT token with HS256 to securely identify authenticated users.
 * Never trusts unverified claims. Falls back to ip:${req.ip} on any verification failure.
 * Works seamlessly with 'trust proxy' on Render to avoid NAT IP collision.
 */
export const getUserRateLimitKey = (req: Request): string => {
  // 1. If authUser or user is already loaded and validated by auth middleware
  const authUser = (req as any).authUser;
  if (authUser?.id) {
    return `usr:${authUser.id}`;
  }
  const user = (req as any).user;
  if (user?.userId) {
    return `usr:${user.userId}`;
  }

  // 2. If token is in Authorization header, securely verify it before trusting userId
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    const secret = process.env.JWT_SECRET;
    if (token && secret) {
      try {
        const payload = jwt.verify(token, secret, {
          algorithms: ['HS256'],
        }) as { userId: string };
        if (payload && payload.userId) {
          return `usr:${payload.userId}`;
        }
      } catch {
        // Token invalid/expired/tampered -> fallback to client IP
      }
    }
  }

  // 3. Fallback to client IP (Render trust proxy ensures this is the real client IP)
  const clientIp = req.ip || req.socket.remoteAddress || 'anonymous';
  return `ip:${clientIp}`;
};

/**
 * Standard User-Aware Rate Limiter for general API traffic
 */
export const createUserAwareRateLimiter = (options: {
  windowMs?: number;
  max?: number;
  message?: string;
}) => {
  return rateLimit({
    windowMs: options.windowMs || 15 * 60 * 1000,
    max: options.max || parseInt(process.env.RATE_LIMIT_API || '400', 10),
    keyGenerator: getUserRateLimitKey,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: options.message || 'Quá nhiều yêu cầu. Vui lòng thử lại sau.' },
  });
};

/**
 * B239: live location uploads get their own per-user budget. A phone whose page an admin is watching sends a point every
 * 2.5 s (360 per 15 min), which would otherwise eat the shared budget that attendance and check-ins also need.
 */
export const LOCATION_BATCH_LIMIT = 1200;
export const createApiRateLimiter = (max = parseInt(process.env.RATE_LIMIT_API || '400', 10)) => {
  const general = createUserAwareRateLimiter({ windowMs: 15 * 60 * 1000, max });
  const locations = createUserAwareRateLimiter({ windowMs: 15 * 60 * 1000, max: LOCATION_BATCH_LIMIT });
  return (req: Request, res: Response, next: NextFunction) =>
    (req.method === 'POST' && req.path === '/location/batch' ? locations : general)(req, res, next);
};

/**
 * Rate Limiter for individual photo uploads & check-ins (/checkins).
 * Set to 120 requests / 10 minutes per user/IP to allow offline sync retries
 * while preventing malicious storage/S3 flooding DoS.
 */
export const checkinUploadLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 120, // 120 check-in requests per 10 minutes per user
  keyGenerator: getUserRateLimitKey,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Bạn đang gửi lượt chấm công quá nhanh. Vui lòng thử lại sau ít phút.' },
});

/**
 * Recursive sanitizer to neutralize prototype pollution & harmful null bytes.
 * Safely preserves Date, Buffer, arrays, and primitive types without mutation.
 */
function cleanObject(obj: any, depth = 0): any {
  if (depth > 10) return obj; // Prevent circular recursion
  if (!obj || typeof obj !== 'object') {
    if (typeof obj === 'string') {
      return obj.replace(/\0/g, '');
    }
    return obj;
  }

  // Preserve Date, Buffer, and binary streams without corrupting them
  if (obj instanceof Date || Buffer.isBuffer(obj)) {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(item => cleanObject(item, depth + 1));
  }

  const cleaned: Record<string, any> = {};
  for (const key of Object.keys(obj)) {
    // Block Prototype Pollution
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      continue;
    }
    cleaned[key] = cleanObject(obj[key], depth + 1);
  }
  return cleaned;
}

/**
 * Global input sanitization middleware
 */
export const sanitizeInput = (req: Request, _res: Response, next: NextFunction) => {
  if (req.body && typeof req.body === 'object') {
    req.body = cleanObject(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = cleanObject(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = cleanObject(req.params);
  }
  next();
};
