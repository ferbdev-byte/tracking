import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth';
import { PrismaClient } from '@prisma/client';
import { AuthorizationService, AuthUser } from '../services/AuthorizationService';

const prisma = new PrismaClient();
const authService = new AuthorizationService();

export interface AuthorizedRequest extends AuthRequest {
  authUser?: AuthUser;
}

/**
 * Middleware to load the full authentication context for RBAC from DB.
 * Depends on req.user being populated by the initial authenticate middleware.
 */
export const loadAuthContext = async (req: AuthorizedRequest, res: Response, next: NextFunction) => {
  if (!req.user || !req.user.userId) {
    return res.status(401).json({ error: 'Unauthorized: Initial auth context missing' });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      include: { rbacRole: true }
    });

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

    req.authUser = {
      id: user.id,
      organizationId: user.organizationId,
      roleId: user.roleId || 'SYSTEM_SUPER_ADMIN',
      role: user.rbacRole ? user.rbacRole.name : user.role, // The code of the role, e.g. 'ADMIN', 'MANAGER', 'EMPLOYEE', 'SUPER_ADMIN'
      departmentId: user.departmentId,
      teamId: user.teamId
    };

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
