import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
// Example of importing from shared types
import { User, LocationPayload } from '@tracking/shared-types';
import routes from './routes';
import path from 'path';
import { setupCronJobs } from './jobs/cron';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
app.set('trust proxy', 1);
const httpServer = createServer(app);

const isProduction = process.env.NODE_ENV === 'production';
const corsOptions = {
  origin: '*',
};

const io = new Server(httpServer, {
  cors: { origin: '*' },
});

export const getIo = () => io;

// 1. Helmet (Security Headers)
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// 2. CORS
app.use(cors(corsOptions));

// 3. JSON parser
app.use(express.json());

// 3.5. Simple Request Logger & In-Memory Metrics
import { metricsMiddleware } from './middleware/metrics';

app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url} ${res.statusCode} - ${duration}ms`);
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
    res.status(200).json({ status: 'ok', time: new Date().toISOString() });
  } catch (error) {
    console.error('Health check DB error:', error);
    res.status(503).json({ status: 'error', message: 'Database unavailable' });
  }
});

// 4. General API Rate Limiter
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_API || '300', 10),
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/v1', apiLimiter);

app.use('/api/v1', routes);

import { SocketService } from './services/SocketService';

export const socketService = new SocketService(io);

// Khởi chạy các Cron Job tự động hóa
setupCronJobs();

io.on('connection', (socket) => {
  socketService.handleConnection(socket);
});

export { io, httpServer };

const PORT = process.env.PORT || 4000;

// Prevent auto-start if imported in tests
if (require.main === module) {
  if (process.env.NODE_ENV === 'production' && process.env.TEST_MODE_MOCK_STORAGE === 'true') {
    console.error('🚨 [CRITICAL WARNING] Server is starting in PRODUCTION mode but TEST_MODE_MOCK_STORAGE is TRUE! All uploaded files will be written to ephemeral local disk and WILL BE LOST on restart.');
  }
  httpServer.listen(PORT as number, '0.0.0.0', async () => {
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
