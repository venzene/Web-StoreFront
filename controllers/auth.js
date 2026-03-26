const crypto = require('node:crypto');

const prisma = require('../lib/prisma');
const { sendEmail } = require('../util/msg91');
const bcrypt = require('bcryptjs');
const { validationResult } = require('express-validator');


exports.getLogin = (req, res, next) => {
  let message = req.flash('error');
  if(message.length>0){
    message= message[0];
  } else {
    message = null;
  }
  res.render('auth/login', {
    path: '/login',
    pageTitle: 'Login',
    errorMessage: message,
    oldInput: {email: '', password: ''},
    validationErrors: []
  });
};

exports.getSignup = (req, res, next) => {
  let message = req.flash('error');
  if(message.length>0){
    message= message[0];
  } else {
    message = null;
  }
  res.render('auth/signup', {
    path: '/signup',
    pageTitle: 'Signup',
    errorMessage: message,
    oldInput: {email: '', password: '', confirmPassword: ''},
    validationErrors: []
  });
};

exports.postLogin = async (req, res, next) => {
  const email = req.body.email;
  const password = req.body.password;
  const errors = validationResult(req);
  
  if(!errors.isEmpty()) {
    return res.status(422).render('auth/login', {
      path: '/login',
      pageTitle: 'Login',
      errorMessage: errors.array()[0].msg,
      oldInput: {email: email, password: password},
      validationErrors: errors.array()
    });
  }
  
  try {
    const user = await prisma.user.findUnique({
      where: { email: email }
    });
    
    if(!user) {
      return res.status(422).render('auth/login', {
        path: '/login',
        pageTitle: 'Login',
        errorMessage: 'Invalid email or password.',
        oldInput: {email: email, password: password},
        validationErrors: []
      });
    }
    
    const doMatch = await bcrypt.compare(password, user.password);
    
    if(doMatch) {
      req.session.isLoggedIn = true;
      req.session.user = { id: user.id, email: user.email };
      return req.session.save(err => {
        if (err) console.log(err);
        res.redirect('/');
      });
    }
    
    return res.status(422).render('auth/login', {
      path: '/login',
      pageTitle: 'Login',
      errorMessage: 'Invalid email or password.',
      oldInput: {email: email, password: password},
      validationErrors: []
    });
  } catch (err) {
    const error = new Error(err);
    error.httpStatusCode = 500;
    return next(error);
  }
};


exports.postSignup = async (req, res, next) => {
  const email = req.body.email;
  const password = req.body.password;
  const errors = validationResult(req);
  
  if (!errors.isEmpty()) {
    console.log(errors.array())
    return res.status(422)
      .render('auth/signup', {
        path: '/signup',
        pageTitle: 'Signup',
        errorMessage: errors.array()[0].msg,
        oldInput: {email: email, password: password, confirmPassword: req.body.confirmPassword},
        validationErrors: errors.array()
      });
  }
  
  try {
    const hashedPassword = await bcrypt.hash(password, 12);
    
    await prisma.user.create({
      data: {
        email: email,
        password: hashedPassword
      }
    });
    
    res.redirect('/login');
    
    // Send welcome email via MSG91 (non-blocking)
    sendEmail({
      to: email,
      subject: 'Signup succeeded!',
      html: '<h1>You successfully signed up!</h1><p>Welcome to our e-commerce store. Start shopping now!</p>'
    }).catch(err => {
      console.error('Failed to send welcome email:', err.message);
    });
  } catch (err) {
    const error = new Error(err);
    error.httpStatusCode = 500;
    return next(error);
  }
}

exports.postLogout = (req, res, next) => {
  req.session.destroy(err => {
      if (err) console.log(err);
      res.redirect('/');
  });
};

exports.getReset = ((req, res, next) => {
  let message = req.flash('error');
  if(message.length>0){
    message= message[0];
  } else {
    message = null;
  }
  res.render('auth/reset', {
    path: '/reset',
    pageTitle: 'Reset Password',
    errorMessage: message
  })
});

exports.postReset = async (req, res, next) => {
  try {
    const buffer = await new Promise((resolve, reject) => {
      crypto.randomBytes(32, (err, buf) => {
        if (err) reject(err);
        else resolve(buf);
      });
    });
    
    const token = buffer.toString('hex');
    const userEmail = req.body.email;
    
    const user = await prisma.user.findUnique({
      where: { email: userEmail }
    });
    
    if(!user) {
      req.flash('error', 'No account with that email found.');
      return res.redirect('/reset');
    }
    
    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetToken: token,
        resetTokenExpiration: new Date(Date.now() + 3600000) // 1 hour from now
      }
    });
    
    res.redirect('/');
    
    // Construct reset URL based on environment
    const baseUrl = process.env.BASE_URL || 'http://localhost:3000';
    // Send password reset email via MSG91 (non-blocking)
    sendEmail({
      to: userEmail,
      subject: 'Password Reset Request',
      html: `
        <h1>Password Reset</h1>
        <p>You requested a password reset for your account.</p>
        <p>Click this <a href="${baseUrl}/reset/${token}">link</a> to set a new password.</p>
        <p>This link will expire in 1 hour.</p>
        <p>If you did not request this, please ignore this email.</p>
      `
    }).catch(err => {
      console.error('Failed to send password reset email:', err.message);
    });
  } catch (err) {
    const error = new Error(err);
    error.httpStatusCode = 500;
    return next(error);
  }
}

exports.getNewPassword = async (req, res, next) => {
  const token = req.params.token;
  
  try {
    const user = await prisma.user.findFirst({
      where: {
        resetToken: token,
        resetTokenExpiration: { gt: new Date() }
      }
    });
    
    if (!user) {
      req.flash('error', 'Invalid or expired password reset token. Please request a new one.');
      return res.redirect('/reset');
    }
    
    let message = req.flash('error');
    if (message.length > 0) {
      message = message[0];
    } else {
      message = null;
    }
    
    res.render('auth/new-password', {
      path: '/new-password',
      pageTitle: 'New Password',
      errorMessage: message,
      userId: user.id,
      passwordToken: token
    });
  } catch (err) {
    const error = new Error(err);
    error.httpStatusCode = 500;
    return next(error);
  }
};

exports.postNewPassword = async (req, res, next) => {
  const newPassword = req.body.password;
  const userId = req.body.userId;
  const passwordToken = req.body.passwordToken;

  try {
    const user = await prisma.user.findFirst({
      where: {
        id: userId,
        resetToken: passwordToken,
        resetTokenExpiration: { gt: new Date() }
      }
    });
    
    if (!user) {
      req.flash('error', 'Invalid or expired password reset token. Please request a new one.');
      return res.redirect('/reset');
    }
    
    const hashedPassword = await bcrypt.hash(newPassword, 12);
    
    await prisma.user.update({
      where: { id: userId },
      data: {
        password: hashedPassword,
        resetToken: null,
        resetTokenExpiration: null
      }
    });
    
    res.redirect('/login');
  } catch (err) {
    const error = new Error(err);
    error.httpStatusCode = 500;
    return next(error);
  }
};
