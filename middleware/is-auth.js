/**
 * Authentication Middleware
 * 
 * Protects routes that require a logged-in user.
 * Checks if the user has an active session with isLoggedIn flag.
 * 
 * Usage: Add as middleware to routes that need authentication
 * Example: router.get('/cart', isAuth, shopController.getCart);
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object  
 * @param {Function} next - Express next middleware function
 */
module.exports = (req, res, next) => {
    // Check if user has valid session with logged in status
    if(!req.session.isLoggedIn) {
        // Redirect unauthenticated users to login page
        return res.redirect('/login');
    }
    // User is authenticated, proceed to the route handler
    next();
}