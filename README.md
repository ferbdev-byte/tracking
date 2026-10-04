# FieldPulse — Real-time Workforce Tracking & Check-in System

A complete Monorepo for real-time GPS tracking of field staff, featuring offline queuing, background tracking, photo check-ins, and a real-time admin dashboard.

## Architecture

- **Mobile App (`apps/mobile`)**: Built with React Native & Expo. Features SQLite queue for offline syncing and background GPS tracking.
- **API Server (`apps/api-server`)**: Node.js & Express.js. Connects to PostgreSQL via Prisma. Broadcasts location updates via Socket.io.
- **Web Admin (`apps/web-admin`)**: Next.js & Tailwind CSS. Uses Leaflet to display live map markers of field staff.
- **Shared Types (`packages/shared-types`)**: TypeScript interfaces shared across all workspace apps.

## Prerequisites

- Node.js (v18+)
- Docker and Docker Compose
- Expo Go (for running Mobile App)

## Local Development Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Setup Database (Docker):**
   ```bash
   docker-compose up -d db
   ```

3. **Configure Environment:**
   Copy `.env.example` to `.env` in the root folder, and `.env` in `apps/api-server`.

4. **Initialize Database (Prisma):**
   ```bash
   cd apps/api-server
   npm run db:push
   npm run db:generate
   ```

5. **Start Development Servers:**
   - **FieldPulse Web Admin**: `npm run dev:web`
   - **FieldPulse Mobile**: `npm run dev:mobile`

## Production Deployment (Docker Compose)

The entire backend (DB, API, Web Admin) can be deployed using Docker.

```bash
docker-compose up -d --build
```
- API will be exposed on port `4000`
- Web Admin will be exposed on port `3000`

*Note: For the Mobile App, you need to use `eas build` to generate an APK or IPA.*
