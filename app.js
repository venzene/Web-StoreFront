// Load environment variables from .env file
require('dotenv').config();

const path = require('path');

const express = require('express');
const bodyParser = require('body-parser');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);
const { doubleCsrf } = require('csrf-csrf');
const flash = require('connect-flash');
const multer = require('multer');
const cookieParser = require('cookie-parser');

const errorController = require('./controllers/error');
const prisma = require('./lib/prisma');

// Load from environment variables - see .env.example for required variables
const DATABASE_URL = process.env.DATABASE_URL;
const SESSION_SECRET = process.env.SESSION_SECRET;
const PORT = process.env.PORT || 3001;

// Validate required environment variables
if (!DATABASE_URL) {
    console.error('ERROR: DATABASE_URL environment variable is not set');
    process.exit(1);
}
if (!SESSION_SECRET) {
    console.error('ERROR: SESSION_SECRET environment variable is not set');
    process.exit(1);
}

const app = express();

// PostgreSQL session store configuration
// Uses the same DATABASE_URL as Prisma
const sessionStore = new pgSession({
    conString: DATABASE_URL,
    tableName: 'webStoreFront_session',  // Must match the Session model in Prisma schema
    createTableIfMissing: false  // We'll create it via Prisma migration
});

// CSRF Protection setup using double-submit cookie pattern
// This replaces the deprecated 'csurf' package
// Use HTTPS mode only when explicitly enabled (for sites with SSL)
const useHttps = process.env.USE_HTTPS === 'true';
const { doubleCsrfProtection, generateToken } = doubleCsrf({
    getSecret: () => SESSION_SECRET,  // Use session secret for CSRF token generation
    // __Host- prefix requires HTTPS, so only use it when HTTPS is enabled
    cookieName: useHttps ? '__Host-psifi.x-csrf-token' : 'x-csrf-token',
    cookieOptions: {
        httpOnly: true,      // Prevent JavaScript access to cookie
        sameSite: 'lax',     // Allow same-site and top-level navigation
        path: '/',
        secure: useHttps     // HTTPS only when enabled
    },
    // Look for CSRF token in request body or headers
    getTokenFromRequest: (req) => req.body._csrf || req.headers['x-csrf-token']
});

// Configure file storage for product image uploads
const fileStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'images');  // Store uploaded files in 'images' directory
    } ,
    filename: (req, file, cb) => {
        // Create unique filename with timestamp to prevent collisions
        cb(null, new Date().toISOString().replace(/:/g, '-') + '-' + file.originalname);
    }
});

// Filter to only accept image file types (PNG, JPG, JPEG)
const fileFilter = (req, file, cb) => {
    if (
      file.mimetype === 'image/png' ||
      file.mimetype === 'image/jpg' ||
      file.mimetype === 'image/jpeg'
    ) {
      cb(null, true);   // Accept file
    } else {
      cb(null, false);  // Reject file
    }
};

app.set('view engine', 'ejs');
app.set('views', 'views');

const adminRoutes = require('./routes/admin');
const shopRoutes = require('./routes/shop');
const authRoutes = require('./routes/auth');

app.use(bodyParser.urlencoded({ extended: false }));  // Parse form data
app.use(cookieParser());  // Parse cookies for CSRF token
app.use(multer({storage: fileStorage, fileFilter: fileFilter }).single('image'));  // Handle single image uploads
app.use(express.static(path.join(__dirname, 'public')));  // Serve static assets (CSS, JS)
app.use('/images', express.static(path.join(__dirname, 'images')));  // Serve uploaded images
app.use(session({
    secret: SESSION_SECRET, 
    resave: false, 
    saveUninitialized: false, 
    store: sessionStore,
    cookie: {
        maxAge: 30 * 24 * 60 * 60 * 1000  // 30 days
    }
}));

app.use(doubleCsrfProtection);  // Apply CSRF protection to all routes
app.use(flash());  // Enable flash messages for user feedback

/**
 * Middleware to set common local variables available in all views
 * - isAuthenticated: Boolean indicating if user is logged in
 * - csrfToken: Token for form submissions (CSRF protection)
 * - stripePublishableKey: Public Stripe key for client-side checkout
 */
app.use((req, res, next) => {
    res.locals.isAuthenticated = req.session.isLoggedIn;
    res.locals.csrfToken = generateToken(req, res);
    res.locals.stripePublishableKey = process.env.STRIPE_PUBLISHABLE_KEY;
    next();
})

/**
 * Middleware to load the full user from the database using Prisma
 * Attaches the user object to req.user for use in route handlers
 */
app.use(async (req, res, next) => {
    if(!req.session.user) {
        return next();  // No session user, skip database lookup
    }
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.session.user.id }
        });
        if(!user) {
            return next();  // User not found in database
        }
        req.user = user;  // Attach user to request
        next();
    } catch (err) {
        next(new Error(err));
    }
});

app.use('/admin', adminRoutes);
app.use(shopRoutes);
app.use(authRoutes);

app.get('/500', errorController.get500);

app.use(errorController.get404);

app.use((error, req, res, next) => {
    console.error('Server Error:', error);
    res.status(500).render('500',{
    path:'/500',
    pageTitle: 'Error',
    isAuthenticated: req.session.isLoggedIn,
    csrfToken: res.locals.csrfToken || ''
  });
})

// Start server after verifying database connection
async function startServer() {
    try {
        // Test database connection
        await prisma.$connect();
        console.log('Connected to PostgreSQL database');
        
        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    } catch (err) {
        console.error('Failed to connect to database:', err);
        process.exit(1);
    }
}

startServer();

// Graceful shutdown
process.on('SIGINT', async () => {
    await prisma.$disconnect();
    process.exit(0);
});

process.on('SIGTERM', async () => {
    await prisma.$disconnect();
    process.exit(0);
});
