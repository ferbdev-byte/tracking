import { resolveAuthSession } from './AuthSessions';
import { Server, Socket } from 'socket.io';
import { prisma } from '../db';
import { AuthUser } from './AuthorizationService';
import jwt from 'jsonwebtoken';
import { isPointInPolygon } from '../utils/geo';
import { geofenceAlertsOn } from '../utils/orgSettings';
import { roleCode } from '../utils/roleCode';
import { allowedWebOrigins } from '../utils/corsOrigins';
import { privateLiveEvent, loadLiveSubject, canTrackLiveAt, LiveSubject } from '../utils/liveTrackingPrivacy';
import { rejectLiveGpsPoint as rejectGpsPoint } from './DeveloperGpsPrivacy';
import { AuthorizationService } from './AuthorizationService';

const authService = new AuthorizationService();
export const LIVE_VIEWER_TTL_MS = 2 * 60 * 1000;
// Upload rhythm told to the phone: one employee's page gets each fix at once, the dashboard keeps the app's normal 5 s.
export const LIVE_VIEWER_FAST_MS = 1000;
export const LIVE_VIEWER_TEAM_MS = 5000;
const MAX_TEAM_WATCH = 50;

export class SocketService {
  private io: Server;
  private activeLocationUsers = new Map<string, number>();
  private presenceSockets = new Map<string, Set<string>>();
  private readonly MAX_TRACKED_USERS = 500;
  private liveViewers = new Map<string, number>(); // `${organizationId}:${userId}` -> expiry (ms)
  private watchBudget = new Map<string, { from: number; used: number }>(); // per viewer and kind of watch

  constructor(io: Server) {
    this.io = io;
  }

  private cleanActiveLocationUsers(): void {
    const cutoff = Date.now() - 2 * 60 * 1000; // 2 minutes window
    for (const [userId, timestamp] of this.activeLocationUsers.entries()) {
      if (timestamp < cutoff) {
        this.activeLocationUsers.delete(userId);
      }
    }
  }

  private recordLocationActivity(userId: string): void {
    this.cleanActiveLocationUsers();
    if (this.activeLocationUsers.size >= this.MAX_TRACKED_USERS) {
      // Evict oldest entry
      const oldestKey = this.activeLocationUsers.keys().next().value;
      if (oldestKey) {
        this.activeLocationUsers.delete(oldestKey);
      }
    }
    this.activeLocationUsers.set(userId, Date.now());
  }

  /**
   * B239 live view: an admin page watching one employee re-sends `watch_employee` while it is open; the entry expires by itself.
   * Same rights as the history page (tracking.history on that user), and only while the employee may be tracked right now.
   */
  async watchEmployee(viewer: AuthUser, userId: unknown, now = Date.now()): Promise<boolean> {
    if (typeof userId !== 'string' || !userId || userId.length > 64) return false;
    try {
      if (!await authService.canAccessResource(viewer, 'tracking.history', 'User', userId)) return false;
      if (!canTrackLiveAt(await loadLiveSubject(viewer.organizationId, userId, now), now)) return false;
    } catch { return false; }
    this.liveViewers.set(`${viewer.organizationId}:${userId}`, now + LIVE_VIEWER_TTL_MS);
    this.io.to(`org:${viewer.organizationId}:user:${userId}`).emit('live_viewer', { ttlMs: LIVE_VIEWER_TTL_MS, everyMs: LIVE_VIEWER_FAST_MS });
    return true;
  }

  /**
   * B239 dashboard: the open dashboard re-sends the people on its map. The rule is the one of watchEmployee, asked once for the
   * whole list. A phone that is already tracking then answers with where it is now, so a person standing still is not shown as
   * lost signal. Only one employee's page asks for faster uploads: the dashboard keeps the app's normal rhythm, so nothing is
   * remembered for it.
   */
  async watchTeam(viewer: AuthUser, userIds: unknown, now = Date.now()): Promise<number> {
    if (!Array.isArray(userIds)) return 0;
    const ids = [...new Set(userIds)].slice(0, MAX_TEAM_WATCH).filter((id): id is string => typeof id === 'string' && !!id && id.length <= 64);
    let watched = 0;
    try {
      for (const userId of await authService.accessibleIds(viewer, 'tracking.history', 'User', ids)) {
        if (!canTrackLiveAt(await loadLiveSubject(viewer.organizationId, userId, now), now)) continue;
        this.io.to(`org:${viewer.organizationId}:user:${userId}`).emit('live_viewer', { ttlMs: LIVE_VIEWER_TTL_MS, everyMs: LIVE_VIEWER_TEAM_MS });
        watched++;
      }
    } catch {
      // a database error ends this round; the dashboard asks again in 20 s
    }
    return watched;
  }

  /**
   * At most `max` watch requests per viewer in each `windowMs`, counted across all of that viewer's tabs and sockets, so
   * opening many sockets does not multiply the database work.
   */
  private takeWatch(key: string, max: number, windowMs: number, now: number): boolean {
    const slot = this.watchBudget.get(key);
    if (slot && now - slot.from < windowMs) {
      if (slot.used >= max) return false;
      slot.used++;
      return true;
    }
    if (this.watchBudget.size >= this.MAX_TRACKED_USERS) this.watchBudget.clear(); // bounded memory; a cleared viewer just starts a new window
    this.watchBudget.set(key, { from: now, used: 1 });
    return true;
  }

  /** Milliseconds left of "someone is watching this employee" (0 = nobody). Sent as a duration so a wrong phone clock cannot stretch it. */
  liveViewerMs(organizationId: string, userId: string, now = Date.now()): number {
    const key = `${organizationId}:${userId}`;
    const left = (this.liveViewers.get(key) || 0) - now;
    if (left <= 0) this.liveViewers.delete(key);
    return Math.max(0, left);
  }

  getStats() {
    this.cleanActiveLocationUsers();
    return {
      connectedSockets: this.io?.engine?.clientsCount || this.io?.sockets?.sockets?.size || 0,
      activeLocationStreamingUsers: this.activeLocationUsers.size
    };
  }

  /**
   * Determine rooms an authenticated user is allowed to join based on their Role,
   * Organization, and Assignments.
   * - Everyone gets a private user room
   * - Admins get an org-wide admin room
   * - Managers get rooms for their assigned departments and teams
   */
  async getAuthorizedRooms(user: AuthUser): Promise<string[]> {
    const rooms: string[] = [];
    const orgPrefix = `org:${user.organizationId}`;

    // 1. Private User Room (for self-events and directed notifications)
    rooms.push(`${orgPrefix}:user:${user.id}`);

    // 2. Admin Room
    if (['ADMIN', 'SUPER_ADMIN', 'IT'].includes(user.role)) {
      rooms.push(`${orgPrefix}:admins`);
    } 
    // 3. Manager Rooms
    else if (user.role === 'MANAGER') {
      const assignments = await prisma.managerAssignment.findMany({
        where: {
          userId: user.id,
          organizationId: user.organizationId
        }
      });

      assignments.forEach((assignment: any) => {
        if (assignment.departmentId) {
          rooms.push(`${orgPrefix}:department:${assignment.departmentId}`);
        }
        if (assignment.teamId) {
          rooms.push(`${orgPrefix}:team:${assignment.teamId}`);
        }
      });
    }

    return rooms;
  }

  /**
   * Helper to emit an event to the authorized scope of a specific resource owner.
   * e.g., when Employee A checks in, this emits to:
   *  - Employee A's private room
   *  - Admin room of Employee A's organization
   *  - Manager rooms for Employee A's department/team
   */
  async emitToAuthorizedScope(
    event: string,
    data: any,
    resourceOrgId: string,
    resourceOwnerId?: string,
    resourceDepartmentId?: string | null,
    resourceTeamId?: string | null,
    liveSubject?: LiveSubject
  ) {
    // Location events follow the shared tracking rule for their owner (overtime to 22:00, shiftless flag).
    if (!liveSubject && ['user_location_update', 'user_locations_batch'].includes(event) && (resourceOwnerId || data?.userId)) {
      const firstPoint = event === 'user_locations_batch' ? Math.min(...(data?.locations || []).map((p: any) => new Date(p.deviceTime).getTime())) : new Date(data?.deviceTime).getTime();
      try { liveSubject = await loadLiveSubject(resourceOrgId, resourceOwnerId || data.userId, Number.isFinite(firstPoint) ? firstPoint : Date.now()); } catch { return; }
    }
    data = privateLiveEvent(event, data, Date.now(), liveSubject);
    if (data === null) return;
    const gpsOwnerId = resourceOwnerId || data?.userId;
    if (gpsOwnerId && ['user_location_update', 'new_checkin', 'new_activity', 'geofence_violation'].includes(event)) {
      try {
        if (await rejectGpsPoint(resourceOrgId, gpsOwnerId, new Date(data.deviceTime || data.timestamp || Date.now()).getTime())) {
          if (event === 'user_location_update') return;
          data = { ...data, latitude: null, longitude: null };
        }
      } catch { return; }
    }
    const orgPrefix = `org:${resourceOrgId}`;

    let target = this.io.to(`${orgPrefix}:admins`);

    if (resourceOwnerId) {
      target = target.to(`${orgPrefix}:user:${resourceOwnerId}`);
    }

    if (resourceDepartmentId) {
      target = target.to(`${orgPrefix}:department:${resourceDepartmentId}`);
    }

    if (resourceTeamId) {
      target = target.to(`${orgPrefix}:team:${resourceTeamId}`);
    }

    target.emit(event, data);
  }

  /**
   * Handles a new socket connection, fetches full auth context, and joins rooms.
   */
  async handleConnection(socket: Socket) {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) {
        socket.disconnect(true);
        return;
      }

      const secret = process.env.JWT_SECRET;
      if (!secret) {
        socket.disconnect(true);
        return;
      }

      const payload = jwt.verify(token, secret, {
        algorithms: ['HS256']
      }) as { userId: string; iat?: number; exp?: number };
      
      const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        include: { rbacRole: true }
      });

      if (!user || !user.organizationId || !user.isActive) {
        socket.disconnect(true);
        return;
      }

      // Check if session has been revoked (compared in SECONDS)
      if (user.sessionsRevokedAt && payload.iat !== undefined) {
        const revokedSec = Math.floor(new Date(user.sessionsRevokedAt).getTime() / 1000);
        if (revokedSec > payload.iat) {
          socket.disconnect(true);
          return;
        }
      }

      if (user.role !== 'SUPER_ADMIN' && (!user.roleId || !user.rbacRole)) {
        socket.disconnect(true);
        return;
      }

      const authSession = await resolveAuthSession(token, user, payload.exp);
      if (authSession) await socket.join(`auth-session:${authSession.id}`);

      const authUser: AuthUser = {
        id: user.id,
        organizationId: user.organizationId,
        roleId: user.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : user.roleId!,
        role: roleCode(user),
        departmentId: user.departmentId,
        teamId: user.teamId,
        allowTrackingWithoutShift: user.allowTrackingWithoutShift ?? false
      };

      if (socket.disconnected) return;
      (socket as any).authUser = authUser;

      const rooms = await this.getAuthorizedRooms(authUser);
      rooms.forEach(room => socket.join(room));

      const presenceKey = `${authUser.organizationId}:${authUser.id}`;
      const connections = this.presenceSockets.get(presenceKey) || new Set<string>();
      const firstConnection = connections.size === 0;
      connections.add(socket.id);
      this.presenceSockets.set(presenceKey, connections);
      // Presence belongs to the user, not to an individual tab or reconnecting socket.
      if (firstConnection) this.emitToAuthorizedScope(
        'user_presence',
        { userId: authUser.id, isOnline: true, timestamp: new Date() },
        authUser.organizationId,
        undefined, // Don't send to self-only, send to admins/managers
        authUser.departmentId,
        authUser.teamId
      );

      socket.on('disconnect', () => {
        const remaining = this.presenceSockets.get(presenceKey);
        if (!remaining?.delete(socket.id) || remaining.size > 0) return;
        this.presenceSockets.delete(presenceKey);
        // Only the last connection going away changes user presence.
        this.emitToAuthorizedScope(
          'user_presence',
          { userId: authUser.id, isOnline: false, timestamp: new Date() },
          authUser.organizationId,
          undefined,
          authUser.departmentId,
          authUser.teamId
        );
      });

      // Re-check on each packet and periodically for receive-only clients on another process.
      let checkingSession = false;
      const validateSession = async () => {
        if (checkingSession || socket.disconnected) return;
        checkingSession = true;
        try { await resolveAuthSession(token, user, payload.exp); }
        catch { socket.disconnect(true); }
        finally { checkingSession = false; }
      };
      socket.use(async (_packet, next) => {
        try { await resolveAuthSession(token, user, payload.exp); next(); }
        catch { socket.disconnect(true); next(new Error('SESSION_REVOKED')); }
      });
      const sessionTimer = setInterval(() => { void validateSession(); }, 15000);
      sessionTimer.unref();
      socket.on('disconnect', () => clearInterval(sessionTimer));

      // Per-socket rate limiter timestamp to prevent WebSocket flooding / event loop starvation
      let lastLocationUpdateAt = 0;

      socket.on('client_location_update', async (data: any) => {
        // 1. Rate Limiting: Max 4 updates per second per socket (250ms interval)
        // Drops excess burst updates silently without disconnecting the socket
        const now = Date.now();
        if (now - lastLocationUpdateAt < 250) {
          return;
        }
        lastLocationUpdateAt = now;

        // 2. Strict Input Validation & Sanitization
        if (!data || typeof data !== 'object') return;
        const latitude = Number(data.latitude);
        const longitude = Number(data.longitude);
        const accuracy = Number(data.accuracy || 0);
        // Optional (newer apps): let the viewer's dot turn and show speed. Out-of-range values are simply left out.
        const speed = Number(data.speed), heading = Number(data.heading);

        if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return;
        if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return;
        if (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100000) return;

        let deviceTime = new Date().toISOString();
        if (typeof data.deviceTime === 'string') {
          const parsed = new Date(data.deviceTime);
          if (!isNaN(parsed.getTime())) {
            deviceTime = parsed.toISOString();
          }
        }

        try {
          if (await rejectGpsPoint(authUser.organizationId, authUser.id, new Date(deviceTime).getTime())) return;
        } catch { return; }
        let liveSubject: LiveSubject;
        try { liveSubject = await loadLiveSubject(authUser.organizationId, authUser.id, deviceTime); } catch { return; }
        if (!canTrackLiveAt(liveSubject, deviceTime) || !canTrackLiveAt(liveSubject, now)) return;
        this.recordLocationActivity(authUser.id);
        this.emitToAuthorizedScope(
          'user_location_update',
          {
            userId: authUser.id,
            latitude,
            longitude,
            accuracy,
            ...(data.speed != null && Number.isFinite(speed) && speed >= 0 && speed <= 100 ? { speed } : {}),
            ...(data.heading != null && Number.isFinite(heading) && heading >= 0 && heading <= 360 ? { heading } : {}),
            deviceTime,
            serverReceivedAt: new Date().toISOString(),
          },
          authUser.organizationId,
          authUser.id,
          authUser.departmentId,
          authUser.teamId,
          liveSubject
        );

        // [NEW] GEOFENCE VIOLATION CHECK (REAL-TIME)
        try {
          const geofences = await prisma.geofence.findMany({
            where: { organizationId: authUser.organizationId, isActive: true }
          });
          
          if (geofences.length > 0) {
            let isInsideAny = false;
            for (const fence of geofences) {
              if (fence.polygon) {
                const coords = (fence.polygon as any).coordinates?.[0]; // [[lng, lat]]
                if (coords && isPointInPolygon(latitude, longitude, coords)) {
                  isInsideAny = true;
                  break;
                }
              }
            }
            
            if (!isInsideAny && await geofenceAlertsOn(authUser.organizationId)) {
              this.emitToAuthorizedScope(
                'geofence_violation',
                {
                  userId: authUser.id,
                  userName: (user as any).fullName || 'Nhân viên',
                  latitude,
                  longitude,
                  timestamp: new Date().toISOString()
                },
                authUser.organizationId,
                undefined, 
                authUser.departmentId,
                authUser.teamId
              );
            }
          }
        } catch (err) {
          console.error('[Geofence Socket] Error checking violation:', err);
        }
      });

      // One open page re-sends every 20 s; anything faster is dropped before it reaches the database. The budget is per
      // viewer, not per socket: 4 single watches in 5 s (several employee pages open at once) and one dashboard list in 15 s.
      socket.on('watch_employee', (data: any) => {
        const now = Date.now();
        if (this.takeWatch(`e:${authUser.id}`, 4, 5000, now)) void this.watchEmployee(authUser, data?.userId, now);
      });
      socket.on('watch_dashboard', (data: any) => {
        const now = Date.now();
        if (this.takeWatch(`t:${authUser.id}`, 1, 15000, now)) void this.watchTeam(authUser, data?.userIds, now);
      });

      socket.emit('ready');
    } catch (error) {
      console.error('Socket authentication failed:', error);
      socket.disconnect(true);
    }
  }

  /**
   * Disconnect all active sockets for a specific user and emit force_logout
   */
  disconnectUserSockets(organizationId: string, userId: string): void {
    const userRoom = `org:${organizationId}:user:${userId}`;
    this.io.to(userRoom).emit('force_logout', { userId });
    this.io.in(userRoom).disconnectSockets(true);
  }
}

let ioInstance: Server | null = null;
let socketServiceInstance: SocketService | null = null;

export function initSocket(httpServer: any): { io: Server; socketService: SocketService } {
  if (!ioInstance) {
    const corsOriginEnv = process.env.CORS_ORIGIN;
    const allowedOrigins = allowedWebOrigins(corsOriginEnv);

    ioInstance = new Server(httpServer, {
      cors: { 
        origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
          // Allow requests with no origin (native mobile apps)
          if (!origin) return callback(null, true);
          // If CORS_ORIGIN not set, allow all
          if (!allowedOrigins || allowedOrigins.includes('*')) return callback(null, true);
          // Check whitelist
          if (allowedOrigins.includes(origin.toLowerCase())) return callback(null, true);
          return callback(new Error(`Origin ${origin} blocked by Socket CORS policy`));
        },
        methods: ['GET', 'POST']
      },
      maxHttpBufferSize: 1e6 // 1MB payload limit protection
    });
    socketServiceInstance = new SocketService(ioInstance);
    ioInstance.on('connection', (socket) => {
      socketServiceInstance?.handleConnection(socket);
    });
  }
  return { io: ioInstance, socketService: socketServiceInstance! };
}

export function getIO(): Server {
  if (!ioInstance) {
    throw new Error('Socket.io has not been initialized. Call initSocket(httpServer) first.');
  }
  return ioInstance;
}

export const getIo = getIO;

export const io = new Proxy({} as Server, {
  get(_target, prop) {
    const instance = getIO() as any;
    const value = instance[prop];
    if (typeof value === 'function') {
      return value.bind(instance);
    }
    return value;
  }
});

export function getSocketService(): SocketService {
  if (!socketServiceInstance) {
    throw new Error('SocketService has not been initialized. Call initSocket(httpServer) first.');
  }
  return socketServiceInstance;
}

export const socketService = new Proxy({} as SocketService, {
  get(_target, prop) {
    const instance = getSocketService() as any;
    const value = instance[prop];
    if (typeof value === 'function') {
      return value.bind(instance);
    }
    return value;
  }
});

