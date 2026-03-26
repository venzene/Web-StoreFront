FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy application code
COPY . .

# Create directories for uploads and invoices
RUN mkdir -p images data/invoices

# Expose port
EXPOSE 3000

# Start the application
CMD ["node", "app.js"]
