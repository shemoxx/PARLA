'use strict';
const router = require('express').Router();
const community = require('../controllers/communityController');
const limits = require('../security/rateLimiter');
const { requireLogin } = require('../security/authentication');

router.get('/reviews', community.listReviews);
router.post('/reviews', requireLogin, limits.writes, community.saveReview);
router.delete('/reviews/:id', requireLogin, community.deleteReview);

router.get('/beauty-assessment/questions', community.questions);
router.post('/beauty-assessment/evaluate', community.evaluate);
router.get('/beauty-assessment', requireLogin, community.getAssessment);
router.post('/beauty-assessment', requireLogin, limits.writes, community.saveAssessment);
router.post('/beauty-assessment/pending', requireLogin, community.savePendingAssessment);

router.post('/newsletter', limits.writes, community.subscribe);

module.exports = router;
