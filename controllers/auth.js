const crypto = require('node:crypto');

const User = require('../models/user');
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

exports.postLogin = (req, res, next) => {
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
  User.findOne({email: email})
    .then(user => {
      if(!user) {
        return res.status(422).render('auth/login', {
          path: '/login',
          pageTitle: 'Login',
          errorMessage: 'Invalid email or password.',
          oldInput: {email: email, password: password},
          validationErrors: []
        });
      }
      bcrypt.compare(password, user.password).then(doMatch => {
        if(doMatch) {
          req.session.isLoggedIn = true;
          req.session.user = user;
          return req.session.save(err => {
            console.log(err);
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
      })
      .catch(err => {
        console.log(err);
        res.redirect('/login');
      });
    })
    .catch(err => {
      const error = new Error(err);
      error.httpStatusCode= 500;
      return next(error);
  });
};


exports.postSignup = (req, res, next) => {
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
  bcrypt
    .hash(password, 12)
    .then(hashedPassword => {
      const user = new User({
        email: email,
        password: hashedPassword,
        cart: { items: [] }
      })
      return user.save();
    })
    .then(result => {
      res.redirect('/login');
      // Send welcome email via MSG91 (non-blocking)
      return sendEmail({
        to: email,
        subject: 'Signup succeeded!',
        html: '<h1>You successfully signed up!</h1><p>Welcome to our e-commerce store. Start shopping now!</p>'
      }).catch(err => {
        console.error('Failed to send welcome email:', err.message);
      });
    })
    .catch(err => {
      const error = new Error(err);
      error.httpStatusCode= 500;
      return next(error);
  });
}

exports.postLogout = (req, res, next) => {
  req.session.destroy(err => {
      console.log(err);
      res.redirect('/');
  });
};

exports.getReset= ((req, res, next) => {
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

exports.postReset = (req, res, next) =>{
  crypto.randomBytes(32,(err,buffer) => {
    if(err) {
      console.log(err);
      return res.redirect('/reset');
    }
    const token = buffer.toString('hex');
    const userEmail = req.body.email;
    
    User.findOne({email: userEmail})
    .then(user => {
      if(!user) {
        req.flash('error', 'No account with that email found.');
        return res.redirect('/reset');
      }
      user.resetToken = token;
      user.resetTokenExpiration = Date.now() + 3600000;
      return user.save();
    })
    .then(result => {
      if (!result) return; // User not found, already redirected
      res.redirect('/');
      // Construct reset URL based on environment
      const baseUrl = process.env.BASE_URL || 'http://localhost:3000';
      // Send password reset email via MSG91 (non-blocking)
      return sendEmail({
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
    })
    .catch(err => {
      const error = new Error(err);
      error.httpStatusCode= 500;
      return next(error);
  });
  })
}

exports.getNewPassword = (req, res, next) => {
  const token = req.params.token;
  User.findOne({ resetToken: token, resetTokenExpiration: { $gt: Date.now() } })
    .then(user => {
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
        userId: user._id.toString(),
        passwordToken: token
      });
    })
    .catch(err => {
      const error = new Error(err);
      error.httpStatusCode= 500;
      return next(error);
  });
};

exports.postNewPassword = (req, res, next) => {
  const newPassword = req.body.password;
  const userId = req.body.userId;
  const passwordToken = req.body.passwordToken;
  let resetUser;

  User.findOne({
    resetToken: passwordToken,
    resetTokenExpiration: { $gt: Date.now() },
    _id: userId
  })
    .then(user => {
      resetUser = user;
      return bcrypt.hash(newPassword, 12);
    })
    .then(hashedPassword => {
      resetUser.password = hashedPassword;
      resetUser.resetToken = undefined;
      resetUser.resetTokenExpiration = undefined;
      return resetUser.save();
    })
    .then(result => {
      res.redirect('/login');
    })
    .catch(err => {
      const error = new Error(err);
      error.httpStatusCode= 500;
      return next(error);
  });
};
