FROM node:18-alpine

WORKDIR /app

# Copy root configurations
COPY package.json package-lock.json* ./

# Copy the shared package and web-admin
COPY packages/shared-types ./packages/shared-types
COPY apps/web-admin ./apps/web-admin

# Install dependencies
RUN npm install

# Navigate to web-admin to build
WORKDIR /app/apps/web-admin

# Pass the API URL for build time (if needed by Next.js)
ENV NEXT_PUBLIC_API_URL=http://localhost:4000

# Build Next.js application
RUN npm run build

EXPOSE 3000

CMD ["npm", "run", "start"]
