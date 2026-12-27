import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth';
import type { Role, User } from '@prisma/client';
import { prisma } from '../db';
import { AuthorizationService, AuthUser } from '../services/AuthorizationService';
import { authUserCache, invalidateAuthUserCache, invalidatePermissionCache } from '../utils/authCache';
import { roleCode } from '../utils/roleCode';

export { invalidateAuthUserCache, invalidatePermissionCache };

const authService = new AuthorizationService();

export interface AuthorizedRequest extends AuthRequest {
  authUser?: AuthUser;
}

// B255: the account and its RBAC role are read at once (one round trip; `include` read the role after the account), and the
// calls a page sends together share that one read until it ends (the 30 s cache below is filled from it as before).
const reading = new Map<string, Promise<(User & { rbacRole: Role | null }) | null>>();
function readAccount(id: string) {
  let read = reading.get(id);
  if (!read) {
    read = Promise.all([prisma.user.findUnique({ where: { id } }), prisma.role.findFirst({ where: { users: { some: { id } } } })])
      .then(([user, rbacRole]) => (user ? { ...user, rbacRole } : null))
      .finally(() => reading.delete(id));
    reading.set(id, read);
  }
  return read;
}

/**
 * Middleware to load the full authentication context for RBAC from DB.
 * Uses an in-memory cache (TTL 30s) per active user to prevent redundant DB hits.
 * Depends on req.user being populated by the initial authenticate middleware.
 */
export const loadAuthContext = async (req: AuthorizedRequest, res: Response, next: NextFunction) => {
  if (!req.user || !req.user.userId) {
    return res.status(401).json({ error: 'Unauthorized: Initial auth context missing' });
  }

  const tokenIat = req.user.iat;

  // 1. Fast path: check in-memory cache
  const cachedUser = authUserCache.get(req.user.userId);
  if (cachedUser) {
    if (cachedUser.sessionsRevokedAt && tokenIat !== undefined) {
      const revokedSec = Math.floor(new Date(cachedUser.sessionsRevokedAt).getTime() / 1000);
      if (revokedSec > tokenIat) {
        authUserCache.delete(req.user.userId);
        return res.status(401).json({ error: 'Phiên đăng nhập đã bị thu hồi', code: 'SESSION_REVOKED' });
      }
    }
    req.authUser = cachedUser;
    return next();
  }

  try {
    const user = await readAccount(req.user.userId);

    if (!user) {
      return res.status(401).json({ error: 'Unauthorized: User not found' });
    }

    if (!user.organizationId) {
      return res.status(403).json({ error: 'Forbidden: Incomplete user organization context' });
    }

    if (user.role !== 'SUPER_ADMIN' && (!user.roleId || !user.rbacRole)) {
      return res.status(403).json({ error: 'Forbidden: Incomplete user role context' });
    }

    if (!user.isActive) {
      return res.status(403).json({ error: 'Unauthorized: Account has been disabled', code: 'ACCOUNT_DISABLED' });
    }

    // Check if token was issued before session revocation (compared in SECONDS)
    if (user.sessionsRevokedAt && tokenIat !== undefined) {
      const revokedSec = Math.floor(new Date(user.sessionsRevokedAt).getTime() / 1000);
      if (revokedSec > tokenIat) {
        return res.status(401).json({ error: 'Phiên đăng nhập đã bị thu hồi', code: 'SESSION_REVOKED' });
      }
    }

    const authUser: AuthUser = {
      id: user.id,
      username: user.username,
      organizationId: user.organizationId,
      roleId: user.roleId || 'SYSTEM_SUPER_ADMIN',
      role: roleCode(user), // The code of the role, e.g. 'ADMIN', 'MANAGER', 'EMPLOYEE', 'SUPER_ADMIN'; never the RBAC display name
      departmentId: user.departmentId,
      teamId: user.teamId,
      sessionsRevokedAt: user.sessionsRevokedAt || null,
      allowTrackingWithoutShift: user.allowTrackingWithoutShift ?? false
    };

    // Cache only valid, active user context
    authUserCache.set(user.id, authUser);

    req.authUser = authUser;

    next();
  } catch (error) {
    console.error('Failed to load auth context:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * Middleware to enforce a specific permission.
 * MUST be used after authenticate and loadAuthContext.
 */
export const requirePermission = (permission: string) => {
  return async (req: AuthorizedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(403).json({ error: 'Forbidden: Missing full auth context' });
    }

    try {
      const hasPerm = await authService.hasPermission(req.authUser, permission);
      
      if (!hasPerm) {
        console.error(`[Permission Denied] User ${req.authUser.id} (Role: ${req.authUser.role}, RoleId: ${req.authUser.roleId}) tried to perform '${permission}'`);
        return res.status(403).json({ error: 'Forbidden: Missing required permission' });
      }
      
      next();
    } catch (error) {
      console.error('Permission check failed:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  };
};
