import express from 'express';
import compression from 'compression';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { devBodyParser, devToolsEnabled } from './middleware/requireDeveloper';
// Example of importing from shared types
import { User, LocationPayload } from '@tracking/shared-types';
import routes from './routes';
import path from 'path';
import { setupCronJobs } from './jobs/cron';
import { allowedWebOrigins } from './utils/corsOrigins';

import { initSocket, getIO, socketService } from './services/SocketService';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
app.set('trust proxy', 1);
const httpServer = createServer(app);

const isProduction = process.env.NODE_ENV === 'production';

// Check JWT_SECRET strength (warning only, do not mutate)
if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) {
  console.warn('⚠️ [SECURITY WARNING] JWT_SECRET is shorter than 32 characters. Consider using a 256-bit strong secret.');
}

const corsOriginEnv = process.env.CORS_ORIGIN;
const allowedOrigins = allowedWebOrigins(corsOriginEnv);

if (!corsOriginEnv) {
  console.warn('⚠️ [CORS] Warning: CORS_ORIGIN is not configured. Allowing all origins for compatibility.');
}

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    // 1. Allow requests with no origin (native mobile apps, curl, server-to-server)
    if (!origin) {
      return callback(null, true);
    }
    // 2. If CORS_ORIGIN not set, allow all origins without blocking web-admin
    if (!allowedOrigins || allowedOrigins.includes('*')) {
      return callback(null, true);
    }
    // 3. Match against allowed whitelist
    const lowerOrigin = origin.toLowerCase();
    if (allowedOrigins.includes(lowerOrigin)) {
      return callback(null, true);
    }
    // Deny unauthorized web origins
    return callback(new Error(`Origin ${origin} blocked by CORS policy`));
  },
  credentials: true,
  // B255: the browser keeps a preflight answer 2 h (Chrome caps it at 2 h) instead of sending an OPTIONS (~130 ms) before each call
  maxAge: 7200,
};

const { io } = initSocket(httpServer);
export const getIo = getIO;

// 1. Helmet (Security Headers)
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// 2. CORS
app.use(cors(corsOptions));

// 2.5 Bank provider webhooks: raw body, authenticated per connection (must precede the JSON parser)
import bankWebhookRouter from './routes/bankWebhook';
app.use('/api/v1/bank-webhooks', bankWebhookRouter);

// 2.6 Public website API (write-only requests for advice): own small body limit and site-key check, so it also precedes the global JSON parser
import publicSiteRouter from './routes/publicSite';
app.use('/api/v1/public/site', publicSiteRouter);

// 2.7 Operations hub (read-only counts of waiting accounting work): its own key (HUB_READ_TOKEN, else the hub's HUB_WRITE_TOKEN), so it precedes authenticate; off until a key is set
import hubAccountingRouter from './routes/hubAccounting';
app.use('/api/v1/hub/accounting', hubAccountingRouter);

// 2.8 Operations hub publishing its blog posts: its own write key (HUB_WRITE_TOKEN) and its own body parser read after the key; off until the key is set
import hubWebsiteRouter from './routes/hubWebsite';
app.use('/api/v1/hub/website', hubWebsiteRouter);

// 2.9 Nén phản hồi (gzip/brotli khi trình duyệt hỗ trợ): dữ liệu JSON nhẹ đi 3–9 lần trên mạng di động.
//     Ngưỡng 1 KB (gói nhỏ không đáng nén); bỏ qua luồng sự kiện (text/event-stream) để không bị giữ đệm.
app.use(compression({ threshold: 1024, filter: (req, res) => String(res.getHeader('Content-Type') || '').includes('text/event-stream') ? false : compression.filter(req, res) }));

// 3. JSON parser with payload limits
app.use('/api/v1/dev', devToolsEnabled, devBodyParser);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 3.2. Global Input Sanitization (Anti-Prototype Pollution & Null Bytes)
import { sanitizeInput, createApiRateLimiter } from './middleware/apiSecurity';
app.use(sanitizeInput);

// 3.3. Server-Timing (B255): after the body parsers, so the request's database-call count survives their stream events
import { serverTiming } from './utils/requestTiming';
app.use(serverTiming);

// 3.5. Simple Request Logger & In-Memory Metrics
import { metricsMiddleware } from './middleware/metrics';
import { requestLine } from './utils/safeErrorLog';

// Logs the route PATTERN, never req.url: the query string (search text, ids, tokens) must not reach the server log.
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    console.log(requestLine(req, res.statusCode, Date.now() - start));
  });
  next();
});
app.use(metricsMiddleware);

// Health Checks (No Auth, No Rate Limit)
import { prisma } from './db';

app.get('/', (req, res) => {
  res.status(200).send('OK');
});

app.get('/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    // instance: the random id tests/helpers/apiServer.ts gives an API it starts, to tell it from another server on the port; unset in production, so left out
    res.status(200).json({ status: 'ok', time: new Date().toISOString(), instance: process.env.API_TEST_INSTANCE_ID });
  } catch (error) {
    console.error('Health check DB error:', error);
    res.status(503).json({ status: 'error', message: 'Database unavailable' });
  }
});

// 4. User-Aware API Rate Limiter (Protects office NAT IPs while isolating attackers); /location/batch has its own budget (B239)
const apiLimiter = createApiRateLimiter();
app.use('/api/v1', apiLimiter);

app.use('/api/v1', routes);

// Khởi chạy các Cron Job tự động hóa
// CRON_ENABLED=0 turns cron off on a parallel instance (e.g. during a region move) so jobs never run twice.
if (process.env.CRON_ENABLED !== '0') {
  setupCronJobs();
} else {
  console.log('[CRON] disabled on this instance (CRON_ENABLED=0)');
}

export { app, io, httpServer, socketService };

const PORT = process.env.PORT || 4000;
// Render needs every interface; tests and e2e on a dev machine set API_LISTEN_HOST=127.0.0.1 to keep the API off the LAN and Tailscale.
const LISTEN_HOST = process.env.API_LISTEN_HOST || '0.0.0.0';

// Prevent auto-start if imported in tests
if (require.main === module) {
  if (process.env.NODE_ENV === 'production' && process.env.TEST_MODE_MOCK_STORAGE === 'true') {
    console.error('🚨 [CRITICAL WARNING] Server is starting in PRODUCTION mode but TEST_MODE_MOCK_STORAGE is TRUE! All uploaded files will be written to ephemeral local disk and WILL BE LOST on restart.');
  }
  httpServer.listen(PORT as number, LISTEN_HOST, async () => {
    console.log(`API Server running on port ${PORT}`);

    if (process.env.PERF_LOG === '1') {
      try {
        const t1 = Date.now();
        await prisma.$queryRaw`SELECT 1`;
        const d1 = Date.now() - t1;

        const t2 = Date.now();
        await prisma.$queryRaw`SELECT 1`;
        const d2 = Date.now() - t2;

        const t3 = Date.now();
        await prisma.$queryRaw`SELECT 1`;
        const d3 = Date.now() - t3;

        console.log(`[perf] startup: query1=${d1}ms query2=${d2}ms query3=${d3}ms`);
      } catch (e) {
        // Không log gì khác
      }
    }
  });
}
