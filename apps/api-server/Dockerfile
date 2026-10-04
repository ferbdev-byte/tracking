FROM node:18-alpine

WORKDIR /app

# Copy root configurations
COPY package.json package-lock.json* ./

# Copy the shared package and api-server
COPY packages/shared-types ./packages/shared-types
COPY apps/api-server ./apps/api-server

# Install dependencies (this will respect npm workspaces)
RUN npm install

# Navigate to api-server to build
WORKDIR /app/apps/api-server

# Generate Prisma Client
RUN npx prisma generate

# Build TypeScript
RUN npm run build

# Expose port
EXPOSE 4000

# Start server. Assuming we push DB schema from host for now, or add a startup script.
CMD ["npm", "run", "start"]
