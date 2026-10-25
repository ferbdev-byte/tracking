import { Request, Response, NextFunction } from 'express';

interface RouteStat {
  routePattern: string;
  totalRequests: number;
  errors4xx: number;
  errors5xx: number;
  latencies: number[];
  latencyIndex: number;
}

export interface ServerErrorEntry {
  timestamp: string;
  method: string;
  routePattern: string;
  status: number;
  message: string;
}

export interface RouteMetricSummary {
  routePattern: string;
  totalRequests: number;
  errors4xx: number;
  errors5xx: number;
  p50: number;
  p95: number;
}

export interface SystemMetricsReport {
  totalRequests: number;
  total5xxErrors: number;
  routes: RouteMetricSummary[];
  recentErrors: ServerErrorEntry[];
}

const MAX_ROUTES = 50;
const RING_BUFFER_SIZE = 100;
const MAX_ERRORS_HISTORY = 20;

const routeStatsMap = new Map<string, RouteStat>();
const recent5xxErrors: ServerErrorEntry[] = [];

/**
 * Sanitize error message:
 * - Truncate to 150 chars max
 * - Strip tokens, passwords, secrets, authorizations, emails, db connection strings, host:port
 */
export function sanitizeErrorMessage(rawMessage: string): string {
  if (!rawMessage || typeof rawMessage !== 'string') {
    return 'Internal Server Error';
  }

  let msg = rawMessage.slice(0, 150);

  // 1. Strip postgresql connection strings
  msg = msg.replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[DATABASE_URI_REDACTED]');

  // 2. Strip host:port (e.g. db.render.com:5432, localhost:5432)
  msg = msg.replace(/(?:[a-zA-Z0-9.-]+):[0-9]{2,5}\b/g, '[HOST_PORT_REDACTED]');

  // 3. Strip JWT tokens
  msg = msg.replace(/ey[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]+/g, '[TOKEN_REDACTED]');

  // 4. Strip email addresses
  msg = msg.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[EMAIL_REDACTED]');

  // 5. Strip passwords, secrets, authorizations, bearer tokens
  msg = msg.replace(/(?:password|secret|authorization|token)\s*[:=]\s*[^\s,;]+/gi, '[SECRET_REDACTED]');

  return msg.trim() || 'Internal Server Error';
}

function calculatePercentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(index, sorted.length - 1))];
}

function getOrCreateRouteStat(routePattern: string): RouteStat {
  let stat = routeStatsMap.get(routePattern);
  if (!stat) {
    if (routeStatsMap.size >= MAX_ROUTES) {
      if (routePattern !== 'other') return getOrCreateRouteStat('other');
      routeStatsMap.delete(routeStatsMap.keys().next().value!);
    }
    stat = {
      routePattern,
      totalRequests: 0,
      errors4xx: 0,
      errors5xx: 0,
      latencies: [],
      latencyIndex: 0
    };
    routeStatsMap.set(routePattern, stat);
  }
  return stat;
}

/**
 * Lightweight in-memory request metrics middleware:
 * - Runs synchronously inside res.on('finish')
 * - No await, no DB writes, no slow down
 * - Normalizes route by req.baseUrl + req.route?.path
 */
export function metricsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const startTime = Date.now();

  res.on('finish', () => {
    try {
      const durationMs = Math.max(0, Date.now() - startTime);

      // Determine normalized route pattern (Express route definition)
      let pattern = (req.baseUrl || '') + (req.route?.path || '');
      if (!pattern || pattern.trim() === '') {
        pattern = 'other';
      }

      const stat = getOrCreateRouteStat(pattern);
      stat.totalRequests++;

      // Record latency into ring buffer
      if (stat.latencies.length < RING_BUFFER_SIZE) {
        stat.latencies.push(durationMs);
      } else {
        stat.latencies[stat.latencyIndex] = durationMs;
        stat.latencyIndex = (stat.latencyIndex + 1) % RING_BUFFER_SIZE;
      }

      if (res.statusCode >= 400 && res.statusCode < 500) stat.errors4xx++;

      // Record 5xx errors
      if (res.statusCode >= 500) {
        stat.errors5xx++;

        const rawMsg =
          (res.locals && res.locals.errorMessage) ||
          res.statusMessage ||
          'Internal Server Error';

        const cleanMsg = sanitizeErrorMessage(String(rawMsg));

        if (recent5xxErrors.length >= MAX_ERRORS_HISTORY) {
          recent5xxErrors.shift();
        }

        recent5xxErrors.push({
          timestamp: new Date().toISOString(),
          method: req.method,
          routePattern: pattern,
          status: res.statusCode,
          message: cleanMsg
        });
      }
    } catch {
      // Must never crash request pipeline
    }
  });

  next();
}

/**
 * Capture error message onto response locals so metricsMiddleware can record it
 */
export function captureMetricsError(res: Response, error: any): void {
  if (res && res.locals && error) {
    res.locals.errorMessage = error.message || String(error);
  }
}

/**
 * Retrieve current collected in-memory metrics
 */
export function getRequestMetrics(): SystemMetricsReport {
  let totalRequests = 0;
  let total5xxErrors = 0;
  const routes: RouteMetricSummary[] = [];

  for (const stat of routeStatsMap.values()) {
    totalRequests += stat.totalRequests;
    total5xxErrors += stat.errors5xx;

    routes.push({
      routePattern: stat.routePattern,
      totalRequests: stat.totalRequests,
      errors4xx: stat.errors4xx,
      errors5xx: stat.errors5xx,
      p50: calculatePercentile(stat.latencies, 50),
      p95: calculatePercentile(stat.latencies, 95)
    });
  }

  // Sort routes by total requests descending
  routes.sort((a, b) => b.totalRequests - a.totalRequests);

  return {
    totalRequests,
    total5xxErrors,
    routes,
    recentErrors: [...recent5xxErrors].reverse() // Newest first
  };
}
