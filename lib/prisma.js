/**
 * Prisma Client Singleton
 * 
 * This module ensures only one Prisma Client instance is created
 * during development (prevents hot-reload from creating multiple connections)
 * and provides a single export for use throughout the application.
 */

const { PrismaClient } = require('@prisma/client');

// Prevent multiple instances during development hot-reloading
const globalForPrisma = globalThis;

const prisma = globalForPrisma.prisma ?? new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
});

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

module.exports = prisma;
