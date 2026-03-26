const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit')
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

const prisma = require('../lib/prisma');

const ITEMS_PER_PAGE = 2;

exports.getProducts = async (req, res, next) => {
  const page = +req.query.page || 1;
  
  try {
    const totalItems = await prisma.product.count();
    const products = await prisma.product.findMany({
      skip: (page - 1) * ITEMS_PER_PAGE,
      take: ITEMS_PER_PAGE,
      orderBy: { createdAt: 'desc' }
    });
    
    res.render('shop/product-list', {
      prods: products,
      pageTitle: 'Products',
      path: '/products',
      currentPage: page,
      hasNextPage: ITEMS_PER_PAGE * page < totalItems,
      hasPreviousPage: page > 1,
      nextPage: page + 1,
      previousPage: page - 1,
      lastPage: Math.ceil(totalItems / ITEMS_PER_PAGE)
    });
  } catch (err) {
    const error = new Error(err);
    error.httpStatusCode = 500;
    return next(error);
  }
};

exports.getProduct = async (req, res, next) => {
  const prodId = req.params.productId;
  
  try {
    const product = await prisma.product.findUnique({
      where: { id: prodId }
    });
    
    if (!product) {
      return res.redirect('/');
    }
    
    res.render('shop/product-detail', {
      product: product,
      pageTitle: product.title,
      path: '/products'
    });
  } catch (err) {
    const error = new Error(err);
    error.httpStatusCode = 500;
    return next(error);
  }
}

exports.getIndex = async (req, res, next) => {
  const page = +req.query.page || 1;
  
  try {
    const totalItems = await prisma.product.count();
    const products = await prisma.product.findMany({
      skip: (page - 1) * ITEMS_PER_PAGE,
      take: ITEMS_PER_PAGE,
      orderBy: { createdAt: 'desc' }
    });
    
    res.render('shop/index', {
      prods: products,
      pageTitle: 'Shop',
      path: '/',
      currentPage: page,
      hasNextPage: ITEMS_PER_PAGE * page < totalItems,
      hasPreviousPage: page > 1,
      nextPage: page + 1,
      previousPage: page - 1,
      lastPage: Math.ceil(totalItems / ITEMS_PER_PAGE)
    });
  } catch (err) {
    const error = new Error(err);
    error.httpStatusCode = 500;
    return next(error);
  }
};

exports.getCart = async (req, res, next) => {
  try {
    const cartItems = await prisma.cartItem.findMany({
      where: { userId: req.user.id },
      include: { product: true }
    });
    
    // Transform to match expected format in views
    // Views expect: products[].productId (the product) and products[].quantity
    const products = cartItems.map(item => ({
      productId: item.product,
      quantity: item.quantity
    }));
    
    res.render('shop/cart', {
      path: '/cart',
      pageTitle: 'Your Cart',
      products: products,
      successMessage: req.flash('success')
    });
  } catch (err) {
    console.log(err);
    const error = new Error(err);
    error.httpStatusCode = 500;
    return next(error);
  }
};

exports.postCart = async (req, res, next) => {
  const prodId = req.body.productId;
  
  try {
    const product = await prisma.product.findUnique({
      where: { id: prodId }
    });
    
    if (!product) {
      return res.redirect('/');
    }
    
    // Upsert cart item - increment quantity if exists, create if not
    await prisma.cartItem.upsert({
      where: {
        userId_productId: {
          userId: req.user.id,
          productId: prodId
        }
      },
      update: {
        quantity: { increment: 1 }
      },
      create: {
        userId: req.user.id,
        productId: prodId,
        quantity: 1
      }
    });
    
    req.flash('success', 'Product added to cart!');
    res.redirect('/cart');
  } catch (err) {
    console.log(err);
    const error = new Error(err);
    error.httpStatusCode = 500;
    return next(error);
  }
};

exports.postCartDeleteProduct = async (req, res, next) => {
  const prodId = req.body.productId;
  
  try {
    await prisma.cartItem.deleteMany({
      where: {
        userId: req.user.id,
        productId: prodId
      }
    });
    
    res.redirect('/cart');
  } catch (err) {
    const error = new Error(err);
    error.httpStatusCode = 500;
    return next(error);
  }
};

/**
 * ORDER CREATION FLOW
 * ====================
 * 
 * The checkout and order process follows these steps:
 * 
 * 1. USER INITIATES CHECKOUT (getCheckout)
 *    - User clicks "Order Now" from cart page
 *    - Cart items are loaded with product details
 *    - Total price is calculated
 *    - Stripe Checkout Session is created with line items
 *    - User is shown checkout page with Stripe payment button
 * 
 * 2. STRIPE PAYMENT PROCESSING
 *    - User clicks "Order" button which redirects to Stripe's hosted checkout
 *    - Stripe handles card validation and payment processing
 *    - On success: redirects to /checkout/success
 *    - On cancel: redirects to /checkout/cancel (back to checkout page)
 * 
 * 3. ORDER CREATION (getCheckoutSuccess)
 *    - Called after successful Stripe payment
 *    - Cart items are transformed into OrderItems with product snapshot
 *    - New Order is created with user info
 *    - OrderItems store product details at time of order (price history preserved)
 *    - User's cart is cleared
 *    - User is redirected to orders page with success message
 * 
 * 4. VIEW ORDERS (getOrders)
 *    - Displays all orders for the logged-in user
 *    - Each order shows order ID and list of products
 *    - User can download PDF invoice for each order
 * 
 * 5. INVOICE GENERATION (getInvoice)
 *    - Generates PDF invoice on-demand for a specific order
 *    - Verifies user owns the order before generating
 *    - Creates PDF with product details and total price
 *    - Streams PDF to user and saves copy to data/invoices/
 */

exports.getCheckout = async (req, res, next) => {
  try {
    const cartItems = await prisma.cartItem.findMany({
      where: { userId: req.user.id },
      include: { product: true }
    });
    
    if (cartItems.length === 0) {
      return res.redirect('/cart');
    }
    
    // Transform for views
    const products = cartItems.map(item => ({
      productId: item.product,
      quantity: item.quantity
    }));
    
    // Calculate total
    let total = 0;
    products.forEach(p => {
      total += p.quantity * parseFloat(p.productId.price);
    });
    
    // Create Stripe checkout session
    let session;
    let checkoutError = null;
    
    try {
      session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        mode: 'payment',
        line_items: products.map(p => ({
          price_data: {
            currency: 'usd',
            product_data: {
              name: p.productId.title,
              description: p.productId.description,
            },
            unit_amount: Math.round(parseFloat(p.productId.price) * 100)
          },
          quantity: p.quantity
        })),
        success_url: req.protocol + '://' + req.get('host') + '/checkout/success',
        cancel_url: req.protocol + '://' + req.get('host') + '/checkout/cancel'
      });
    } catch (stripeError) {
      console.error('Stripe Error:', stripeError.message);
      // Extract user-friendly error message
      checkoutError = stripeError.message || 'Unable to process payment. Please try again later.';
    }
    
    res.render('shop/checkout', {
      path: '/checkout',
      pageTitle: 'Checkout',
      products: products,
      totalSum: total,
      sessionId: session ? session.id : null,
      errorMessage: checkoutError
    });
  } catch (err) {
    console.log(err);
    const error = new Error(err);
    error.httpStatusCode = 500;
    return next(error);
  }
}

exports.getCheckoutSuccess = async (req, res, next) => {
  try {
    // Get cart items with product details
    const cartItems = await prisma.cartItem.findMany({
      where: { userId: req.user.id },
      include: { product: true }
    });
    
    if (cartItems.length === 0) {
      return res.redirect('/orders');
    }
    
    // Create order with items in a transaction
    await prisma.$transaction(async (tx) => {
      // Create the order
      const order = await tx.order.create({
        data: {
          userId: req.user.id,
          userEmail: req.user.email,
          items: {
            create: cartItems.map(item => ({
              quantity: item.quantity,
              productTitle: item.product.title,
              productPrice: item.product.price,
              productDescription: item.product.description,
              productImageUrl: item.product.imageUrl,
              originalProductId: item.product.id
            }))
          }
        }
      });
      
      // Clear the cart
      await tx.cartItem.deleteMany({
        where: { userId: req.user.id }
      });
      
      return order;
    });
    
    req.flash('success', 'Order placed successfully!');
    res.redirect('/orders');
  } catch (err) {
    console.log(err);
    const error = new Error(err);
    error.httpStatusCode = 500;
    return next(error);
  }
};

exports.postOrder = async (req, res, next) => {
  try {
    // Get cart items with product details
    const cartItems = await prisma.cartItem.findMany({
      where: { userId: req.user.id },
      include: { product: true }
    });
    
    if (cartItems.length === 0) {
      return res.redirect('/cart');
    }
    
    // Create order with items in a transaction
    await prisma.$transaction(async (tx) => {
      // Create the order
      const order = await tx.order.create({
        data: {
          userId: req.user.id,
          userEmail: req.user.email,
          items: {
            create: cartItems.map(item => ({
              quantity: item.quantity,
              productTitle: item.product.title,
              productPrice: item.product.price,
              productDescription: item.product.description,
              productImageUrl: item.product.imageUrl,
              originalProductId: item.product.id
            }))
          }
        }
      });
      
      // Clear the cart
      await tx.cartItem.deleteMany({
        where: { userId: req.user.id }
      });
      
      return order;
    });
    
    res.redirect('/orders');
  } catch (err) {
    const error = new Error(err);
    error.httpStatusCode = 500;
    return next(error);
  }
};


exports.getOrders = async (req, res, next) => {
  try {
    const orders = await prisma.order.findMany({
      where: { userId: req.user.id },
      include: { items: true },
      orderBy: { createdAt: 'desc' }
    });
    
    // Transform orders to match expected format in views
    // Views expect: orders[].products[].product and orders[].products[].quantity
    const transformedOrders = orders.map(order => ({
      id: order.id,
      products: order.items.map(item => ({
        quantity: item.quantity,
        product: {
          title: item.productTitle,
          price: parseFloat(item.productPrice),
          description: item.productDescription,
          imageUrl: item.productImageUrl
        }
      }))
    }));
    
    res.render('shop/orders', {
      path: '/orders',
      pageTitle: 'Your Orders',
      orders: transformedOrders,
      successMessage: req.flash('success')
    });
  } catch (err) {
    const error = new Error(err);
    error.httpStatusCode = 500;
    return next(error);
  }
};

exports.getInvoice = async (req, res, next) => {
  const orderId = req.params.orderId;
  
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true }
    });
    
    if (!order) {
      return next(new Error('No order found.'));
    }
    
    if (order.userId !== req.user.id) {
      return next(new Error('Unauthorized!'));
    }
    
    const invoiceName = 'invoice-' + orderId + '.pdf';
    const invoicePath = path.join('data', 'invoices', invoiceName);
    
    const pdfDoc = new PDFDocument();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="' + invoiceName + '"');
    pdfDoc.pipe(fs.createWriteStream(invoicePath));
    pdfDoc.pipe(res);
    
    pdfDoc.fontSize(26).text('Invoice', {
      underline: true
    });
    pdfDoc.text('-----------------------');
    
    let totalPrice = 0;
    order.items.forEach(item => {
      const price = parseFloat(item.productPrice);
      totalPrice += item.quantity * price;
      pdfDoc
        .fontSize(14)
        .text(
          item.productTitle +
          ' - ' +
          item.quantity +
          ' x ' +
          '$' +
          price.toFixed(2)
        );
    });
    
    pdfDoc.text('---');
    pdfDoc.fontSize(20).text('Total Price: $' + totalPrice.toFixed(2));
    
    pdfDoc.end();
  } catch (err) {
    next(err);
  }
};
