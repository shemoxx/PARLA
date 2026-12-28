'use strict';
// Reviews, the skin assessment and the newsletter.
const reviews = require('../models/reviewModel');
const products = require('../models/productModel');
const assessments = require('../models/assessmentModel');
const { query } = require('../config/db');
const { input, idParam } = require('../security/validation');
const { AppError, errors } = require('../security/errors');

async function readAnswers(req) {
  const options = await assessments.chosenOptions(req.body?.answers);
  if (!options) throw errors.validation({ answers: 'ANSWERS_INCOMPLETE' });
  return options;
}

module.exports = {
  async listReviews(req, res) {
    const filters = input(req.query)
      .integer('productId', { optional: true })
      .integer('rating', { optional: true, max: 5 })
      .choice('sort', Object.keys(reviews.SORTS), { fallback: 'newest' })
      .integer('page', { optional: true, max: 1000, fallback: 1 })
      .integer('limit', { optional: true, max: 48, fallback: 9 })
      .done();
    const result = await reviews.list(filters, req.user?.id);
    res.json({ ...result, page: filters.page, pages: Math.max(1, Math.ceil(result.total / filters.limit)) });
  },

  async saveReview(req, res) {
    const review = input(req.body).integer('productId').integer('rating', { max: 5 })
      .text('comment', { min: 10, max: 1000, multiline: true }).done();
    if (!await products.findActive(review.productId)) throw errors.notFound('PRODUCT_NOT_FOUND');
    const { updated } = await reviews.save(req.user.id, review);
    res.status(updated ? 200 : 201).json({ updated });
  },

  async deleteReview(req, res) {
    await reviews.remove(req.user.id, idParam(req));
    res.json({ message: 'Review deleted.' });
  },

  questions: async (req, res) => res.json({ questions: await assessments.publicQuestions() }),

  /** Open to everyone. A guest's answers wait in the server session, so they can be saved after login. */
  async evaluate(req, res) {
    const options = await readAnswers(req);
    if (!req.user) req.session.pendingAssessment = options.map((option) => option.id);
    res.json({ result: await assessments.buildResult(options) });
  },

  getAssessment: async (req, res) => res.json(await assessments.savedFor(req.user.id)),

  async saveAssessment(req, res) {
    await assessments.save(req.user.id, await readAnswers(req));
    res.status(201).json(await assessments.savedFor(req.user.id));
  },

  async savePendingAssessment(req, res) {
    const options = await assessments.chosenOptions(req.session.pendingAssessment);
    if (!options) throw new AppError(404, 'NO_PENDING_ASSESSMENT', 'There is no result waiting to be saved.');
    await assessments.save(req.user.id, options);
    delete req.session.pendingAssessment;
    res.status(201).json(await assessments.savedFor(req.user.id));
  },

  /** Gives the same answer for new and known addresses, so it reveals nothing. */
  async subscribe(req, res) {
    const { email, language } = input(req.body).email().choice('language', ['en', 'ar'], { fallback: 'en' }).done();
    await query('INSERT IGNORE INTO newsletter_subscribers (email, language) VALUES (?, ?)', [email, language]);
    res.status(201).json({ message: 'Thank you for subscribing.' });
  },
};
