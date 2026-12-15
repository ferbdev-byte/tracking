import { Request } from 'express';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';

const SENSITIVE_KEYS = new Set([
  'password',
  'hashedpassword',
  'token',
  'secret',
  'authorization',
  'accesstoken',
  'refreshtoken',
  'pushtoken',
  'passwordhash',
  'apikey',
  'clientsecret',
  'cookie',
  'setcookie'
]);

/**
 * Sanitize metadata: strips sensitive keys and truncates to 2KB max
 */
export function sanitizeAuditMetadata(metadata: any): string | null {
  if (!metadata) return null;
  try {
    const sanitizeObject = (obj: any): any => {
      if (obj === null || obj === undefined) return obj;
      if (typeof obj !== 'object') return obj;
      if (Array.isArray(obj)) return obj.map(sanitizeObject);

      const cleaned: Record<string, any> = {};
      for (const [key, val] of Object.entries(obj)) {
        if (SENSITIVE_KEYS.has(key.toLowerCase().replace(/[_-]/g, ''))) {
          continue;
        }
        cleaned[key] = typeof val === 'object' ? sanitizeObject(val) : val;
      }
      return cleaned;
    };

    let serialized: string;
    if (typeof metadata === 'string') {
      try {
        const parsed = JSON.parse(metadata);
        serialized = JSON.stringify(sanitizeObject(parsed));
      } catch {
        serialized = '[unstructured metadata omitted]';
      }
    } else {
      serialized = JSON.stringify(sanitizeObject(metadata));
    }

    // Limit to max 2KB (2048 bytes)
    if (Buffer.byteLength(serialized, 'utf8') > 2048) {
      serialized = Buffer.from(serialized, 'utf8').subarray(0, 2000).toString('utf8') + '...[truncated]';
    }
    return serialized;
  } catch (err) {
    console.error('[audit] Error sanitizing metadata:', err);
    return null;
  }
}

export interface AuditLogParams {
  req: Request | AuthorizedRequest;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: any;
  /** Who acted when the request carries no authUser yet (login). */
  actor?: { id: string; organizationId: string | null };
}

/**
 * Fire-and-forget audit logger. Runs in background, never awaits in main flow.
 */
export function logAuditEvent(params: AuditLogParams): void {
  Promise.resolve().then(async () => {
    try {
      const authUser = params.actor || (params.req as any).authUser;
      if (!authUser || !authUser.organizationId || !authUser.id) {
        return;
      }

      // ipAddress from req.ip (trust proxy enabled in Express)
      const ipAddress = params.req.ip || null;
      const sanitizedMeta = sanitizeAuditMetadata(params.metadata);

      await prisma.auditLog.create({
        data: {
          organizationId: authUser.organizationId,
          actorUserId: authUser.id,
          action: params.action,
          resourceType: params.resourceType,
          resourceId: params.resourceId || null,
          metadata: sanitizedMeta,
          ipAddress
        }
      });
    } catch (err) {
      console.error('[audit] Failed to write AuditLog record:', err);
    }
  }).catch((err) => {
    console.error('[audit] Unhandled error in logAuditEvent:', err);
  });
}
