# ===================================
# Web-StoreFront Dockerfile
# Multi-stage build for production EC2 deployment
# ===================================

# Stage 1: Build stage (generate Prisma client)
FROM node:20-alpine AS builder

WORKDIR /app

# Install dependencies needed for Prisma
RUN apk add --no-cache openssl

# Copy package files
COPY package*.json ./
COPY prisma ./prisma/

# Install all dependencies (including devDependencies for Prisma)
RUN npm ci

# Generate Prisma client
RUN npx prisma generate

# Stage 2: Production stage
FROM node:20-alpine AS production

WORKDIR /app

# Install dependencies needed for runtime
RUN apk add --no-cache openssl dumb-init

# Create non-root user for security
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copy package files
COPY package*.json ./

# Install only production dependencies
RUN npm ci --only=production && npm cache clean --force

# Copy Prisma schema and generated client from builder
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY prisma ./prisma/

# Copy application source code
COPY --chown=nodejs:nodejs . .

# Create directories for uploads and invoices with proper permissions
RUN mkdir -p images data/invoices && \
    chown -R nodejs:nodejs images data

# Switch to non-root user
USER nodejs

# Expose the application port
EXPOSE 3001

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:3001/ || exit 1

# Use dumb-init to handle signals properly
ENTRYPOINT ["dumb-init", "--"]

# Start the application
CMD ["node", "app.js"]
