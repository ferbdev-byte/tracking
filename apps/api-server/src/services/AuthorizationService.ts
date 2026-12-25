import { PrismaClient } from '@prisma/client';
import { prisma } from '../db';
import { permissionCache } from '../utils/authCache';

export interface AuthUser {
  id: string;
  username?: string;
  organizationId: string;
  roleId: string;
  role: string;
  departmentId?: string | null;
  teamId?: string | null;
  sessionsRevokedAt?: Date | null;
  allowTrackingWithoutShift?: boolean;
}

export class AuthorizationService {
  private db: PrismaClient;

  constructor(dbClient?: PrismaClient) {
    this.db = dbClient || prisma;
  }

  // Resource ownership mapping for EMPLOYEE self-scope
  private resourceMappings: Record<string, string> = {
    'User': 'id',
    'Location': 'userId',
    'Checkin': 'userId',
    'Attendance': 'userId',
    'Task': 'assignedTo',
    'Activity': 'userId',
    'Notification': 'userId',
    'AuditLog': 'actorUserId',
    'LeaveRequest': 'userId',
    'DailyReport': 'userId',
    'WeeklyAvailability': 'userId',
    'WorkShift': 'userId',
    'ExemptDayOff': 'userId'
  };

  async hasPermission(user: AuthUser, permissionAction: string): Promise<boolean> {
    if (!user || !user.roleId) return false;
    
    if (user.role === 'SUPER_ADMIN' || user.role === 'IT') return true;

    const cacheKey = `${user.roleId}:${permissionAction}`;
    const cached = permissionCache.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }

    const count = await this.db.rolePermission.count({
      where: {
        roleId: user.roleId,
        permission: {
          action: permissionAction
        }
      }
    });

    const hasPerm = count > 0;
    permissionCache.set(cacheKey, hasPerm);

    return hasPerm;
  }

  async resolveScope(user: AuthUser, permissionAction: string, resource: string): Promise<any> {
    // A scope MUST always enforce the organization boundary
    const baseScope = { organizationId: user.organizationId };

    if (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN' || user.role === 'IT') {
      // ADMIN/IT: entire organization
      return baseScope;
    }

    if (user.role === 'MANAGER') {
      const assignments = await this.db.managerAssignment.findMany({
        where: {
          userId: user.id,
          organizationId: user.organizationId
        }
      });

      const departmentIds = assignments.map((a: any) => a.departmentId).filter(Boolean) as string[];
      const teamIds = assignments.map((a: any) => a.teamId).filter(Boolean) as string[];

      const ownerField = this.resourceMappings[resource];
      if (!ownerField) {
        throw new Error(`Resource ${resource} needs mapping for Employee/Self scope.`);
      }

      if (resource === 'User') {
        const userConditions: any[] = [{ id: user.id }]; // Can always access self
        if (departmentIds.length > 0) {
          userConditions.push({ departmentId: { in: departmentIds } });
        }
        if (teamIds.length > 0) {
          userConditions.push({ teamId: { in: teamIds } });
        }
        return {
          AND: [
            baseScope,
            { OR: userConditions }
          ]
        };
      } else {
        const userRelationField = this.getUserRelationField(resource);
        if (!userRelationField) {
          throw new Error(`Resource ${resource} needs relation mapping for Manager scope.`);
        }

        const userConditions: any[] = [];
        if (departmentIds.length > 0) {
          userConditions.push({ departmentId: { in: departmentIds } });
        }
        if (teamIds.length > 0) {
          userConditions.push({ teamId: { in: teamIds } });
        }

        const conditions: any[] = [{ [ownerField]: user.id }]; // Self access
        if (userConditions.length > 0) {
          conditions.push({
            [userRelationField]: {
              OR: userConditions
            }
          });
        }

        return {
          AND: [
            baseScope,
            { OR: conditions }
          ]
        };
      }
    }

    // OFFICE (Văn phòng, B116) sees only its own rows, like an employee.
    if (user.role === 'EMPLOYEE' || user.role === 'USER' || user.role === 'OFFICE') {
      const ownerField = this.resourceMappings[resource];
      if (!ownerField) {
         throw new Error(`Resource ${resource} needs mapping for Employee scope.`);
      }

      return {
        AND: [
          baseScope,
          { [ownerField]: user.id }
        ]
      };
    }

    // Default deny for unknown roles
    return {
       AND: [
         baseScope,
         { id: 'DENY_UNKNOWN_ROLE' } 
       ]
    };
  }

  private getUserRelationField(resource: string): string | null {
    // Maps resource name to the Prisma relation field name pointing to User
    const relationMappings: Record<string, string> = {
      'Location': 'user',
      'Checkin': 'user',
      'Attendance': 'user',
      'Task': 'user',
      'Activity': 'user',
      'Notification': 'user',
      'AuditLog': 'actor',
      'LeaveRequest': 'user',
      'DailyReport': 'user',
      'WeeklyAvailability': 'user',
      'WorkShift': 'user'
    };
    return relationMappings[resource] || null;
  }

  async canAccessResource(
    user: AuthUser,
    permissionAction: string,
    resource: string,
    targetId: string
  ): Promise<boolean> {
    // 1. Permission Check
    const hasPerm = await this.hasPermission(user, permissionAction);
    if (!hasPerm) return false;

    // 2. Scope Resolution (Handles Organization boundary & Role scope)
    const scope = await this.resolveScope(user, permissionAction, resource);

    // 3. Target Resource Validation
    const modelDelegate = (this.db as any)[resource.charAt(0).toLowerCase() + resource.slice(1)];
    if (!modelDelegate) {
      throw new Error(`Model ${resource} not found in Prisma client.`);
    }

    const count = await modelDelegate.count({
      where: {
        AND: [
          { id: targetId },
          scope
        ]
      }
    });

    return count > 0;
  }

  /** canAccessResource for a list: which of targetIds this user may reach, in one query instead of one per id. */
  async accessibleIds(user: AuthUser, permissionAction: string, resource: string, targetIds: string[]): Promise<string[]> {
    if (!targetIds.length || !await this.hasPermission(user, permissionAction)) return [];
    const scope = await this.resolveScope(user, permissionAction, resource);
    const modelDelegate = (this.db as any)[resource.charAt(0).toLowerCase() + resource.slice(1)];
    if (!modelDelegate) {
      throw new Error(`Model ${resource} not found in Prisma client.`);
    }
    const rows = await modelDelegate.findMany({ where: { AND: [{ id: { in: targetIds } }, scope] }, select: { id: true } });
    return rows.map((row: { id: string }) => row.id);
  }
}
