const path = require('path');

const express = require('express');
const bodyParser = require('body-parser');
const mongoose = require('mongoose');
const session = require('express-session');
const MongoDBStore = require('connect-mongodb-session')(session);
const { doubleCsrf } = require('csrf-csrf');
const flash = require('connect-flash');
const multer = require('multer');
const cookieParser = require('cookie-parser');

const errorController = require('./controllers/error');
const User = require('./models/user');

// Load from environment variables - see .env.example for required variables
const MONGODB_URI = process.env.MONGODB_URI;
const SESSION_SECRET = process.env.SESSION_SECRET;
const PORT = process.env.PORT || 3000;

// Validate required environment variables
if (!MONGODB_URI) {
    console.error('ERROR: MONGODB_URI environment variable is not set');
    process.exit(1);
}
if (!SESSION_SECRET) {
    console.error('ERROR: SESSION_SECRET environment variable is not set');
    process.exit(1);
}

const app = express();
const store = new MongoDBStore({
    uri: MONGODB_URI,
    collection: 'sessions'
});

// CSRF Protection setup using double-submit cookie pattern
// This replaces the deprecated 'csurf' package
const isProduction = process.env.NODE_ENV === 'production';
const { doubleCsrfProtection, generateToken } = doubleCsrf({
    getSecret: () => SESSION_SECRET,  // Use session secret for CSRF token generation
    // __Host- prefix requires HTTPS, so only use it in production
    cookieName: isProduction ? '__Host-psifi.x-csrf-token' : 'x-csrf-token',
    cookieOptions: {
        httpOnly: true,      // Prevent JavaScript access to cookie
        sameSite: 'strict',  // Only send cookie for same-site requests
        path: '/',
        secure: isProduction  // HTTPS only in production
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
app.use(session({secret: SESSION_SECRET, resave: false, saveUninitialized: false, store: store}));  // Session management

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
 * Middleware to load the full user document from the database
 * Attaches the Mongoose user model to req.user for use in route handlers
 * This enables methods like req.user.addToCart(), req.user.clearCart(), etc.
 */
app.use((req, res, next) => {
    if(!req.session.user) {
        return next();  // No session user, skip database lookup
    }
    User.findById(req.session.user._id)
    .then(user => {
        if(!user) {
            return next();  // User not found in database
        }
        req.user = user;  // Attach full user model to request
        next();
    })
    .catch(err => {
        next(new Error(err));
    });
});

app.use('/admin', adminRoutes);
app.use(shopRoutes);
app.use(authRoutes);

app.get('/500', errorController.get500);

app.use(errorController.get404);

app.use((error, req, res, next) => {
    res.status(500).render('500',{
    path:'/500',
    pageTitle: 'Error',
    isAuthenticated: req.session.isLoggedIn
  });
})

mongoose.connect(MONGODB_URI)
.then( result => {
    app.listen(PORT);
    console.log(`Server running on port ${PORT}. Connected to MongoDB!`);
})
.catch(err => console.log(err));

