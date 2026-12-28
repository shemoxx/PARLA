'use strict';
const { query, transaction } = require('../config/db');
const products = require('./productModel');

// On equal points the more careful advice wins.
const TYPES = ['sensitive', 'combination', 'dry', 'oily', 'normal'];
const SENSITIVE_HINT = 4;

const text = (row) => ({ en: row.text_en, ar: row.text_ar });

async function questions() {
  const [questionRows, optionRows] = await Promise.all([
    query('SELECT * FROM assessment_questions ORDER BY id'),
    query('SELECT * FROM assessment_options ORDER BY question_id, position'),
  ]);
  return questionRows.map((question) => ({
    id: question.id,
    multiple: Boolean(question.is_multiple),
    text: text(question),
    options: optionRows.filter((option) => option.question_id === question.id),
  }));
}

/** Without the points: the browser only needs the wording. */
const publicQuestions = async () => (await questions()).map((question) => ({
  ...question,
  options: question.options.map((option) => ({ id: option.id, text: text(option), exclusive: Boolean(option.is_exclusive) })),
}));

/** Returns the chosen options, or null when the answers do not fit the questionnaire. */
async function chosenOptions(optionIds) {
  if (!Array.isArray(optionIds) || optionIds.length > 20 || !optionIds.every(Number.isInteger)) return null;
  const ids = new Set(optionIds);
  if (ids.size !== optionIds.length) return null;
  const chosen = [];
  for (const question of await questions()) {
    const picked = question.options.filter((option) => ids.has(option.id));
    if (!picked.length || (!question.multiple && picked.length > 1)) return null;
    if (picked.length > 1 && picked.some((option) => option.is_exclusive)) return null;
    chosen.push(...picked);
  }
  return chosen.length === ids.size ? chosen : null;
}

function score(options) {
  const points = Object.fromEntries(TYPES.map((type) => [type, options.reduce((sum, option) => sum + option[`points_${type}`], 0)]));
  const best = Math.max(...Object.values(points));
  const skinType = TYPES.find((type) => points[type] === best);
  return { skinType, alsoSensitive: skinType !== 'sensitive' && points.sensitive >= SENSITIVE_HINT };
}

/** One product per step of a routine, the best match for the concerns first. */
async function recommend(skinTypeId, optionIds, alsoSensitive) {
  const marks = optionIds.map(() => '?').join(',');
  const rows = await query(
    `SELECT v.*, (SELECT COUNT(*) FROM product_concerns pc WHERE pc.product_id = v.id AND pc.option_id IN (${marks})) AS matches,
       EXISTS (SELECT 1 FROM product_skin_types s JOIN skin_types t ON t.id = s.skin_type_id
               WHERE s.product_id = v.id AND t.code = 'sensitive') AS gentle
     FROM v_catalogue v JOIN product_skin_types pst ON pst.product_id = v.id AND pst.skin_type_id = ?
     WHERE v.status = 'active' AND v.stock_quantity > 0
     ORDER BY ${alsoSensitive ? 'gentle DESC,' : ''} matches DESC, units_sold DESC, v.id`, [...optionIds, skinTypeId]);
  const steps = ['cleansers', 'toners', 'serums', 'moisturizers', 'sunscreen', 'face-masks'];
  return steps.map((step) => rows.find((row) => row.subcategory_slug === step)).filter(Boolean).map((row) => products.present(row));
}

async function buildResult(options, createdAt = null) {
  const { skinType, alsoSensitive } = score(options);
  const [type] = await query('SELECT * FROM skin_types WHERE code = ?', [skinType]);
  const advice = await query('SELECT * FROM skin_type_advice WHERE skin_type_id = ? ORDER BY kind, position', [type.id]);
  const pick = (kind) => advice.filter((row) => row.kind === kind).map(text);
  return {
    skinType: { code: type.code, name: { en: type.name_en, ar: type.name_ar }, summary: { en: type.summary_en, ar: type.summary_ar } },
    alsoSensitive,
    recommendations: pick('recommendation'),
    routine: { morning: pick('routine_morning'), evening: pick('routine_evening') },
    products: await recommend(type.id, options.map((option) => option.id), alsoSensitive),
    answers: options.map((option) => option.id),
    createdAt,
  };
}

const save = (userId, options) => transaction(async (connection) => {
  const [type] = await query('SELECT id FROM skin_types WHERE code = ?', [score(options).skinType], connection);
  const { insertId } = await query('INSERT INTO skin_assessments (user_id, skin_type_id) VALUES (?, ?)', [userId, type.id], connection);
  for (const option of options) {
    await query('INSERT INTO skin_assessment_answers (assessment_id, option_id) VALUES (?, ?)', [insertId, option.id], connection);
  }
  await query('UPDATE users SET skin_type_id = ? WHERE id = ?', [type.id, userId], connection);
});

/** The latest saved result in full, plus the dates and types of all of them. */
async function savedFor(userId) {
  const history = await query(
    `SELECT a.id, a.created_at, t.code, t.name_en, t.name_ar FROM skin_assessments a
     JOIN skin_types t ON t.id = a.skin_type_id WHERE a.user_id = ? ORDER BY a.created_at DESC, a.id DESC LIMIT 20`, [userId]);
  if (!history.length) return { latest: null, history: [] };
  const options = await query(
    `SELECT o.* FROM skin_assessment_answers x JOIN assessment_options o ON o.id = x.option_id
     WHERE x.assessment_id = ? ORDER BY o.question_id, o.position`, [history[0].id]);
  return {
    latest: await buildResult(options, history[0].created_at),
    history: history.map((row) => ({ skinType: { code: row.code, name: { en: row.name_en, ar: row.name_ar } }, createdAt: row.created_at })),
  };
}

module.exports = { publicQuestions, chosenOptions, score, buildResult, save, savedFor };
