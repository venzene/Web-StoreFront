const prisma = require('../lib/prisma');
const { validationResult } = require('express-validator');
const fileHelper = require('../util/file');

exports.getAddProduct = (req, res, next) => {
    res.render('admin/edit-product', {
        pageTitle: 'Add Product',
        path: '/admin/add-product',
        editing: false,
        hasError: false,
        errorMessage: null,
        validationErrors: []
    });
};

exports.postAddProduct = async (req, res, next) => {
    const title = req.body.title;
    const image = req.file;
    const price = req.body.price;
    const description = req.body.description;
    
    if (!image) {
        return res.status(422).render('admin/edit-product', {
            pageTitle: 'Add Product',
            path: '/admin/add-product',
            editing: false,
            hasError: true,
            product: {
                title: title,
                price: price,
                description: description
            },
            errorMessage: 'Attached file is not an image.',
            validationErrors: []
        });
    }
    
    const imageUrl = image.path;
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(422).render('admin/edit-product', {
            pageTitle: 'Add Product',
            path: '/admin/add-product',
            editing: false,
            hasError: true,
            errorMessage: errors.array()[0].msg,
            validationErrors: errors.array(),
            product: {
                title: title,
                price: price,
                description: description
            }
        });
    }

    try {
        await prisma.product.create({
            data: {
                title: title,
                price: parseFloat(price),
                description: description,
                imageUrl: imageUrl,
                userId: req.user.id
            }
        });
        console.log('Created Product');
        res.redirect('/admin/products');
    } catch (err) {
        const error = new Error(err);
        error.httpStatusCode = 500;
        return next(error);
    }
};
 
exports.getEditProduct = async (req, res, next) => {
    const editMode = req.query.edit;
    if (!editMode) {
        return res.redirect('/');
    }
    const prodId = req.params.productId;
    
    try {
        const product = await prisma.product.findUnique({
            where: { id: prodId }
        });
        
        if (!product) {
            return res.redirect('/');
        }
        
        res.render('admin/edit-product', {
            pageTitle: 'Edit Product',
            path: '/admin/edit-product',
            editing: editMode,
            hasError: false,
            product: product,
            errorMessage: null,
            validationErrors: []
        });
    } catch (err) {
        const error = new Error(err);
        error.httpStatusCode = 500;
        return next(error);
    }
};

exports.postEditProduct = async (req, res, next) => {
    const prodId = req.body.productId;
    const updatedTitle = req.body.title;
    const updatedPrice = req.body.price;
    const image = req.file;
    const updatedDesc = req.body.description;
    const errors = validationResult(req);
    
    if (!errors.isEmpty()) {
        return res.status(422).render('admin/edit-product', {
            pageTitle: 'Edit Product',
            path: '/admin/edit-product',
            editing: false,
            hasError: true,
            errorMessage: errors.array()[0].msg,
            validationErrors: errors.array(),
            product: {
                title: updatedTitle,
                price: updatedPrice,
                description: updatedDesc,
                id: prodId
            }
        });
    }
    
    try {
        const product = await prisma.product.findUnique({
            where: { id: prodId }
        });
        
        if (!product || product.userId !== req.user.id) {
            return res.redirect('/');
        }
        
        const updateData = {
            title: updatedTitle,
            price: parseFloat(updatedPrice),
            description: updatedDesc
        };
        
        if (image) {
            fileHelper.deleteFile(product.imageUrl);
            updateData.imageUrl = image.path;
        }
        
        await prisma.product.update({
            where: { id: prodId },
            data: updateData
        });
        
        console.log('Updated Product');
        res.redirect('/admin/products');
    } catch (err) {
        const error = new Error(err);
        error.httpStatusCode = 500;
        return next(error);
    }
}

exports.getProducts = async (req, res, next) => {
    try {
        const products = await prisma.product.findMany({
            where: { userId: req.user.id },
            orderBy: { createdAt: 'desc' }
        });
        
        res.render('admin/products', {
            prods: products,
            pageTitle: 'Admin Products',
            path: '/admin/products'
        });
    } catch (err) {
        const error = new Error(err);
        error.httpStatusCode = 500;
        return next(error);
    }
};

exports.deleteProduct = async (req, res, next) => {
    const prodId = req.params.productId;
    
    try {
        const product = await prisma.product.findUnique({
            where: { id: prodId }
        });
        
        if (!product) {
            return res.status(404).json({ message: 'Product not found.' });
        }
        
        // Only allow deletion if product belongs to current user
        if (product.userId !== req.user.id) {
            return res.status(403).json({ message: 'Not authorized.' });
        }
        
        // Delete the image file
        fileHelper.deleteFile(product.imageUrl);
        
        // Delete the product from database
        await prisma.product.delete({
            where: { id: prodId }
        });
        
        console.log('Destroyed Product');
        res.status(200).json({ message: 'Success' });
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: 'Failure' });
    }
}
