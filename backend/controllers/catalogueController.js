'use strict';
const products = require('../models/productModel');
const reviews = require('../models/reviewModel');
const { input, idParam } = require('../security/validation');
const { errors } = require('../security/errors');

function readFilters(source, { offersOnly = false } = {}) {
  const reader = input(source)
    .slug('category').slug('subcategory').slug('brand')
    .money('minPrice', { optional: true }).money('maxPrice', { optional: true })
    .choice('offers', ['0', '1'], { fallback: '0' })
    .text('q', { max: 80, optional: true })
    .choice('sort', Object.keys(products.SORTS), { fallback: 'featured' })
    .integer('page', { optional: true, max: 1000, fallback: 1 })
    .integer('limit', { optional: true, max: 48, fallback: 12 });
  const { sort, page, limit, offers, ...filters } = reader.done();
  return { filters: { ...filters, offers: offersOnly || offers === '1' }, paging: { sort, page, limit } };
}

async function send(res, { filters, paging }) {
  const [result, facets] = await Promise.all([products.list(filters, paging), products.facets(filters)]);
  res.json({ ...result, page: paging.page, pages: Math.max(1, Math.ceil(result.total / paging.limit)), facets });
}

module.exports = {
  list: (req, res) => send(res, readFilters(req.query)),
  offers: (req, res) => send(res, readFilters(req.query, { offersOnly: true })),

  async details(req, res) {
    const row = await products.findActive(idParam(req));
    if (!row) throw errors.notFound('PRODUCT_NOT_FOUND');
    res.json({ product: products.present(row, { withDescription: true }), related: await products.related(row) });
  },

  categories: async (req, res) => res.json({ categories: await products.categories() }),
  brands: async (req, res) => res.json({ brands: await products.brands() }),

  /** All homepage content in one request. */
  async home(req, res) {
    const everything = { category: null, subcategory: null, brand: null, minPrice: null, maxPrice: null, offers: false, q: null };
    const [featured, best, offers, categories, brands, latest] = await Promise.all([
      products.list(everything, { sort: 'featured', page: 1, limit: 16 }),
      products.list(everything, { sort: 'popular', page: 1, limit: 4 }),
      products.list({ ...everything, offers: true }, { sort: 'popular', page: 1, limit: 8 }),
      products.categories(),
      products.brands(),
      reviews.list({ sort: 'highest', page: 1, limit: 3 }, req.user?.id),
    ]);
    // No product appears twice on the page.
    const shown = new Set();
    const pick = ({ products: list }) => {
      const picked = list.filter((product) => !shown.has(product.id)).slice(0, 4);
      picked.forEach((product) => shown.add(product.id));
      return picked;
    };
    res.json({
      bestSellers: pick(best),
      offers: pick(offers),
      featured: pick(featured),
      categories,
      brands,
      reviews: latest.reviews,
    });
  },
};
