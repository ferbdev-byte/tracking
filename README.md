# 📍 FieldPulse — Enterprise Workforce Tracking System

![Next.js](https://img.shields.io/badge/Next.js-16.3-black?logo=next.js)
![React Native](https://img.shields.io/badge/React_Native-Expo-blue?logo=react)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-blue?logo=postgresql)
![Prisma](https://img.shields.io/badge/Prisma-ORM-teal?logo=prisma)

FieldPulse is a complete, high-performance Monorepo solution for real-time GPS tracking of field staff. Built with Enterprise-grade features, it seamlessly handles background location syncing, offline queueing, photo check-ins, and complex RBAC (Role-Based Access Control).

---

## 🌟 Key Features

### 🏢 **Enterprise Multi-Tenancy & RBAC**
- **Organizations & Departments**: Full support for tenant separation.
- **Dynamic Roles**: Advanced Role-Based Access Control (RBAC) separating Owners, Managers, and Staff.

### 📱 **Mobile App (React Native / Expo)**
- **Background GPS**: Persistent tracking even when the app is closed.
- **Offline-First**: Uses local SQLite queuing to store GPS/Check-in data when offline and auto-syncs when the network is restored.
- **Camera & Media**: Native photo check-ins and direct Avatar uploads via Expo Image Picker.

### 🗺️ **Real-time Web Admin (Next.js)**
- **Live Map Dashboard**: High-performance interactive map (Leaflet) with auto-updating markers via Socket.io.
- **Performance Optimized**: Achieves <1.2s LCP with `next/dynamic` lazy loading, Turbopack, and AVIF/WebP image optimizations.
- **Activity Feed**: Real-time log of check-ins, status changes, and employee movements.

### ⚡ **Backend API (Node.js)**
- **High Throughput**: Capable of 1000+ RPS with in-memory `lru-cache` and optimized PostgreSQL indexing `O(1)`.
- **Secure File Storage**: Handles multipart file uploads (Avatars, Check-ins) with automatic validation and compression.

---

## 🏗️ Architecture (Monorepo)

```text
├── apps/
│   ├── mobile/        # React Native (Expo) - Staff application
│   ├── web-admin/     # Next.js (Turbopack) - Manager dashboard
│   └── api-server/    # Express.js & Socket.io - Core backend
├── packages/
│   └── shared-types/  # TypeScript interfaces shared globally
├── prisma/            # PostgreSQL Schema & Migrations
└── docker-compose.yml # Full-stack containerization
```

## 🚀 Quick Start

### 1. Prerequisites
- Node.js (v18+)
- Docker & Docker Compose
- Expo Go (for running Mobile App)

### 2. Setup Database
```bash
docker-compose up -d db
```

### 3. Install & Configure
```bash
npm install
cp .env.example .env
# Push schema to database
cd apps/api-server && npm run db:push && npm run db:generate
```

### 4. Run Development Servers
```bash
# Start Backend API (Port 4000)
npm run dev:api

# Start Web Admin (Port 3000)
npm run dev:web

# Start Mobile Expo Server
cd apps/mobile && npm run start
```

## 📦 Production Deployment
The entire backend (API & Web Admin) can be deployed using Docker.
```bash
docker-compose up -d --build
```
*Note: The Mobile App requires `eas build` to generate standalone APK or IPA files.*

## 📜 UI/UX Component Licensing
The administrative web interface integrates selected UI components and design patterns from [Lucian UX/UI Prompt](https://lucianlabs.dev/uxui-prompt/) by Seokwoooo ([GitHub Repository](https://github.com/Seokwoooo/lucian-uxui-prompt)), released under the **MIT License**.
All integrated components (040, 041, 046, 070, 071, 074, 079, 085, 092, 095, 098, 099, 109, 110, 163, 184, 187) comply with the MIT License terms.

