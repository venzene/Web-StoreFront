const express = require('express');
const {check, body} = require('express-validator');

const path = require('path');

const router = express.Router();

const adminController = require('../controllers/admin.js');
const isAuth = require('../middleware/is-auth.js');

// /admin/add-product=> GET request
router.get('/add-product', isAuth, adminController.getAddProduct);

// /admin/products=> GET request
router.get('/products', isAuth, adminController.getProducts);

// /admin/add-product=> POST request
router.post(
    '/add-product',
    [
      body('title')
        .isString()
        .isLength({ min: 3 })
        .withMessage('Title must be at least 3 characters long.')
        .trim(),
      body('price')
        .isFloat({ gt: 0 })
        .withMessage('Price must be a valid number greater than 0.'),
      body('description')
        .isLength({ min: 5, max: 400 })
        .withMessage('Description must be between 5 and 400 characters.')
        .trim()
    ],
    isAuth,
    adminController.postAddProduct
  );

router.get('/edit-product/:productId', isAuth, adminController.getEditProduct);

router.post(
    '/edit-product',
    [
      body('title')
        .isString()
        .isLength({ min: 3 })
        .withMessage('Title must be at least 3 characters long.')
        .trim(),
      body('price')
        .isFloat({ gt: 0 })
        .withMessage('Price must be a valid number greater than 0.'),
      body('description')
        .isLength({ min: 5, max: 400 })
        .withMessage('Description must be between 5 and 400 characters.')
        .trim()
    ],
    isAuth,
    adminController.postEditProduct
  );

router.delete('/product/:productId', isAuth, adminController.deleteProduct);

module.exports = router;
