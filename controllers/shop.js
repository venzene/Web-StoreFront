const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit')
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

const Product = require('../models/product');
const Order = require('../models/order');

const ITEMS_PER_PAGE = 2;

exports.getProducts = (req, res, next) => {
  const page = +req.query.page || 1;
  let totalItems;

  Product.find()
    .countDocuments()
    .then(numProducts => {
      totalItems = numProducts;
      return Product.find()
        .skip((page - 1) * ITEMS_PER_PAGE)
        .limit(ITEMS_PER_PAGE);
    })
    .then(products => {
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
    })
    .catch(err => {
      const error = new Error(err);
      error.httpStatusCode = 500;
      return next(error);
    });
};

exports.getProduct = (req, res, next) => {
    const prodId = req.params.productId;
    Product.findById(prodId)
    .then(product => {
        res.render('shop/product-detail', {
            product :product,
            pageTitle: product.title,
            path: '/products'
        });
    })
    .catch(err => {
      const error = new Error(err);
      error.httpStatusCode= 500;
      return next(error);
  });
}

exports.getIndex = (req, res, next) => {
  const page = +req.query.page || 1;
  let totalItems;

  Product.find()
    .countDocuments()
    .then(numProducts => {
      totalItems = numProducts;
      return Product.find()
        .skip((page - 1) * ITEMS_PER_PAGE)
        .limit(ITEMS_PER_PAGE);
    })
    .then(products => {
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
    })
    .catch(err => {
      const error = new Error(err);
      error.httpStatusCode = 500;
      return next(error);
    });
};

exports.getCart = (req, res, next) => {
    req.user
      .populate('cart.items.productId')
      .then(user => {
        const products = user.cart.items;
        res.render('shop/cart', {
          path: '/cart',
          pageTitle: 'Your Cart',
          products: products,
          successMessage: req.flash('success')
        });
      })
      .catch(err => {
        console.log(err);
        const error = new Error(err);
        error.httpStatusCode= 500;
        return next(error);
    });
  };

exports.postCart =(req, res, next) => {
    const prodId =req.body.productId;
    Product.findById(prodId).then(product => {
        return req.user.addToCart(product);
    })
    .then(result => {
        req.flash('success', 'Product added to cart!');
        res.redirect('/cart');
    }).catch(err => {
      console.log(err);
      const error = new Error(err);
      error.httpStatusCode= 500;
      return next(error);
  });
};

exports.postCartDeleteProduct = (req, res, next) => {
    const prodId =req.body.productId;
    req.user.removeFromCart(prodId)
    .then(result => {
        res.redirect('/cart');
    })
    .catch(err => {
      const error = new Error(err);
      error.httpStatusCode= 500;
      return next(error);
  });
};

/**
 * ORDER CREATION FLOW
 * ====================
 * 
 * The checkout and order process follows these steps:
 * 
 * 1. USER INITIATES CHECKOUT (getCheckout)
 *    - User clicks "Order Now" from cart page
 *    - Cart items are loaded and populated with product details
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
 *    - Cart items are transformed into order products format
 *    - New Order document is created with user info and products
 *    - Order is saved to MongoDB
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

exports.getCheckout= (req, res, next) => {
  let products;
  let total =0;
  req.user
      .populate('cart.items.productId')
      .then(user => {
        products = user.cart.items;
        total= 0;
        products.forEach(p => {
          total+= p.quantity*p.productId.price;
        });

        return stripe.checkout.sessions.create({
          payment_method_types: ['card'],
          mode: 'payment',
          line_items:products.map(p => {
            return {
              price_data: {
                currency: 'usd',
                product_data: {
                  name: p.productId.title,
                  description: p.productId.description,
                },
                unit_amount: p.productId.price * 100  
              },
              quantity: p.quantity
            };
          }),
          success_url: req.protocol + '://' +req.get('host') + '/checkout/success',
          cancel_url: req.protocol + '://' +req.get('host') + '/checkout/cancel'
        });
      })
      .then(session => {
        res.render('shop/checkout', {
          path: '/checkout',
          pageTitle: 'checkout',
          products: products,
          totalSum: total,
          sessionId: session.id
        });
      })
      .catch(err => {
        console.log(err);
        const error = new Error(err);
        error.httpStatusCode= 500;
        return next(error);
    });
}

exports.getCheckoutSuccess = (req, res, next) => {
  req.user
    .populate('cart.items.productId')
    .then(user => {
      const products = user.cart.items.map(i => {
        return { quantity: i.quantity, product: { ...i.productId._doc } };
      });
      const order = new Order({
        user: {
          email: req.user.email,
          userId: req.user
        },
        products: products
      });
      return order.save();
    })
    .then(result => {
      return req.user.clearCart();
    })
    .then(() => {
      req.flash('success', 'Order placed successfully!');
      res.redirect('/orders');
    })
    .catch(err => {
      const error = new Error(err);
      error.httpStatusCode= 500;
      return next(error);
  });
};

exports.postOrder = (req, res, next) => {
    req.user
      .populate('cart.items.productId')
      .then(user => {
        const products = user.cart.items.map(i => {
          return { quantity: i.quantity, product: { ...i.productId._doc } };
        });
        const order = new Order({
          user: {
            email: req.user.email,
            userId: req.user
          },
          products: products
        });
        return order.save();
      })
      .then(result => {
        return req.user.clearCart();
      })
      .then(() => {
        res.redirect('/orders');
      })
      .catch(err => {
        const error = new Error(err);
        error.httpStatusCode= 500;
        return next(error);
    });
  };


exports.getOrders = (req, res, next) => {
    Order.find({'user.userId': req.user._id})
    .then(orders => {
        res.render('shop/orders', {
            path: '/orders',
            pageTitle: 'Your Orders',
            orders: orders,
            successMessage: req.flash('success')
        })
    })
    .catch(err => {
      const error = new Error(err);
      error.httpStatusCode= 500;
      return next(error);
  });
};

exports.getInvoice =(req,res, next) => {
  const orderId = req.params.orderId;
  Order.findById(orderId)
  .then(order => {
    if(!order) {
      return next(new Error('No order found.'));
    }
    if(order.user.userId.toString()!== req.user._id.toString()) {
      return next(new Error('Unauthorized !!'));
    }
    const invoiceName = 'invoice-' +orderId+ '.pdf';
    const invoicePath = path.join('data','invoices', invoiceName);

    const pdfDoc= new PDFDocument();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="'+ invoiceName+ '"');
    pdfDoc.pipe(fs.createWriteStream(invoicePath));
    pdfDoc.pipe(res);

    pdfDoc.fontSize(26).text('Invoice', {
        underline: true
      });
      pdfDoc.text('-----------------------');
      let totalPrice = 0;
      order.products.forEach(prod => {
        totalPrice += prod.quantity * prod.product.price;
        pdfDoc
          .fontSize(14)
          .text(
            prod.product.title +
              ' - ' +
              prod.quantity +
              ' x ' +
              '$' +
              prod.product.price
          );
      });
      pdfDoc.text('---');
      pdfDoc.fontSize(20).text('Total Price: $' + totalPrice);

    pdfDoc.end();
  })
  .catch(err=> next(err));
};