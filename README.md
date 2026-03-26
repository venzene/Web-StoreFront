# E-commerce Store

A full-featured Node.js e-commerce application built with Express.js, MongoDB, and EJS templating.

## Features

- **User Authentication** - Signup, login, logout with secure session management
- **Product Management** - Admin can add, edit, and delete products with image uploads
- **Shopping Cart** - Add/remove products, view cart totals
- **Checkout & Payments** - Secure payment processing via Stripe
- **Order Management** - View order history and download PDF invoices
- **Email Notifications** - Welcome emails and password reset via MSG91
- **CSRF Protection** - Secure forms with double-submit cookie pattern
- **Pagination** - Browse products with paginated results

## Tech Stack

- **Runtime**: Node.js
- **Framework**: Express.js
- **Database**: MongoDB with Mongoose ODM
- **View Engine**: EJS
- **Authentication**: express-session with connect-mongodb-session
- **Payments**: Stripe
- **Email**: MSG91
- **File Uploads**: Multer
- **PDF Generation**: PDFKit

## Prerequisites

- Node.js (v18 or higher recommended)
- MongoDB database (local or Atlas)
- Stripe account (for payments)
- MSG91 account (for emails)

## Environment Setup

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd Web-StoreFront
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create a `.env` file based on `.env.example`:
   ```bash
   cp .env.example .env
   ```

4. Configure your environment variables in `.env`:

   | Variable | Description | Where to get it |
   |----------|-------------|-----------------|
   | `MONGODB_URI` | MongoDB connection string | [MongoDB Atlas](https://cloud.mongodb.com/) or local MongoDB |
   | `SESSION_SECRET` | Random string for session encryption | Generate a secure random string |
   | `STRIPE_SECRET_KEY` | Stripe secret API key | [Stripe Dashboard](https://dashboard.stripe.com/apikeys) |
   | `STRIPE_PUBLISHABLE_KEY` | Stripe publishable API key | [Stripe Dashboard](https://dashboard.stripe.com/apikeys) |
   | `MSG91_AUTH_KEY` | MSG91 authentication key | [MSG91 Dashboard](https://control.msg91.com/) |
   | `MSG91_EMAIL_FROM` | Verified sender email address | Configure in MSG91 Email settings |
   | `MSG91_EMAIL_FROM_NAME` | Sender display name | Your store name |
   | `PORT` | Server port (optional, defaults to 3000) | - |
   | `BASE_URL` | Base URL for email links | Your domain (e.g., `https://yourstore.com`) |

## Running the Application

### Development Mode
Uses nodemon for auto-reloading:
```bash
npm run dev
```

### Production Mode
```bash
npm start
```

The server will start at `http://localhost:3000` (or your configured PORT).

## Project Structure

```
Web-StoreFront/
├── controllers/      # Route handlers
│   ├── admin.js      # Admin product management
│   ├── auth.js       # Authentication logic
│   ├── error.js      # Error page handlers
│   └── shop.js       # Shop, cart, orders logic
├── middleware/       # Custom middleware
│   └── is-auth.js    # Authentication check
├── models/           # Mongoose schemas
│   ├── order.js      # Order model
│   ├── product.js    # Product model
│   └── user.js       # User model
├── public/           # Static assets
│   ├── css/          # Stylesheets
│   └── js/           # Client-side JavaScript
├── routes/           # Express routes
│   ├── admin.js      # Admin routes
│   ├── auth.js       # Auth routes
│   └── shop.js       # Shop routes
├── util/             # Utility modules
│   └── msg91.js      # MSG91 email service
├── views/            # EJS templates
│   ├── admin/        # Admin pages
│   ├── auth/         # Auth pages
│   ├── includes/     # Reusable partials
│   └── shop/         # Shop pages
├── images/           # Uploaded product images
├── data/invoices/    # Generated PDF invoices
├── app.js            # Application entry point
└── package.json      # Dependencies and scripts
```

## API Keys Guide

### MongoDB Atlas
1. Create a free account at [MongoDB Atlas](https://cloud.mongodb.com/)
2. Create a new cluster
3. Go to "Database Access" and create a database user
4. Go to "Network Access" and whitelist your IP (or allow all with `0.0.0.0/0`)
5. Click "Connect" on your cluster and copy the connection string
6. Replace `<password>` with your database user's password

### Stripe
1. Create an account at [Stripe](https://stripe.com/)
2. Go to [Developers > API Keys](https://dashboard.stripe.com/apikeys)
3. Copy both the "Publishable key" and "Secret key"
4. For testing, use the test mode keys (prefixed with `pk_test_` and `sk_test_`)

### MSG91
1. Create an account at [MSG91](https://msg91.com/signup)
2. Log in to the [MSG91 Control Panel](https://control.msg91.com/)
3. Get your **authkey**:
   - Go to **Settings** (gear icon) > **API Keys**
   - Copy your authkey (starts with a series of numbers)
4. Configure Email:
   - Go to **Email** section in the dashboard
   - Add and verify your sending domain
   - Configure your sender email address
   - For detailed setup, see [MSG91 Email Configuration Guide](https://msg91.com/help/MSG91/step-by-step-process-to-configure-email-api-in-msg91)

**Note:** MSG91 requires domain verification before sending emails. Make sure to complete the DNS verification steps in your MSG91 dashboard.

## Scripts

- `npm start` - Start the production server
- `npm run dev` - Start development server with nodemon

## Security Notes

- Never commit your `.env` file to version control
- Use strong, unique values for `SESSION_SECRET`
- In production, ensure `NODE_ENV=production` is set for secure cookies
- Always use HTTPS in production

## License

This project is for educational purposes.
