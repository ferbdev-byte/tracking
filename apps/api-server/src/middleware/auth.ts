import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export interface AuthRequest extends Request {
  user?: { userId: string; role: string; iat?: number; exp?: number };
}

export const authenticate = (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing or invalid token format' });
  }

  const token = authHeader.split(' ')[1];
  const secret = process.env.JWT_SECRET;
  
  if (!secret) {
    console.error('JWT_SECRET is not defined');
    return res.status(500).json({ error: 'Internal server error' });
  }

  try {
    const payload = jwt.verify(token, secret, {
      algorithms: ['HS256']
    }) as { userId: string; role: string; iat?: number; exp?: number };
    req.user = payload;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
  }
};

export const requireAdmin = (req: AuthRequest, res: Response, next: NextFunction) => {
  const currentRole = (req as any).authUser?.role || req.user?.role;
  if (!currentRole) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  
  if (currentRole !== 'ADMIN' && currentRole !== 'IT' && currentRole !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'Forbidden: Admin or IT access required' });
  }

  next();
};

/** Roles that may open the web admin; same list as canUseWebAdmin in apps/web-admin/src/lib/auth.ts. */
export const WEB_ADMIN_ROLES = ['ADMIN', 'IT', 'SUPER_ADMIN', 'ACCOUNTANT'];
/** Every role code an account can hold (User.role). */
const ROLE_CODES = [...WEB_ADMIN_ROLES, 'MANAGER', 'OFFICE', 'EMPLOYEE', 'USER'];

/**
 * Routes used only by the web admin: the server refuses other roles (MANAGER, EMPLOYEE, USER, custom roles) even when
 * their RBAC row carries the permission, so a changed browser cannot reach them. Runs after loadAuthContext.
 */
export const requireWebAdmin = (req: AuthRequest, res: Response, next: NextFunction) => {
  // The JWT carries the account's role code (ADMIN, SUPER_ADMIN, ACCOUNTANT...), the same value the web admin checks.
  // authUser.role is the RBAC role's display name, which need not be one of these codes, so it is only a fallback.
  const tokenRole = String(req.user?.role || '').toUpperCase();
  const ctxRole = String((req as any).authUser?.role || '').toUpperCase();
  // A token naming any known code decides (a MANAGER token is refused even if its role row is named "ADMIN").
  const currentRole = ROLE_CODES.includes(tokenRole) ? tokenRole : ctxRole;
  if (!currentRole) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  if (!WEB_ADMIN_ROLES.includes(currentRole)) {
    return res.status(403).json({ error: 'Forbidden: Vai này không dùng trang quản lý web', code: 'WEB_ADMIN_ROLE_REQUIRED' });
  }
  next();
};
