'use strict';
const router = require('express').Router();
const catalogue = require('../controllers/catalogueController');

router.get('/home', catalogue.home);
router.get('/products', catalogue.list);
router.get('/products/:id', catalogue.details);
router.get('/offers', catalogue.offers);
router.get('/categories', catalogue.categories);
router.get('/brands', catalogue.brands);

module.exports = router;
