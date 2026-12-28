-- =====================================================================
-- PARLA beauty store: complete database initialisation (MySQL 8.0+)
--
-- Contains: schema, catalogue (3 brands, 30 products), offers,
--           the skin assessment, and clearly marked sample data.
--
-- Safe to run more than once: tables are created only if missing and
-- existing rows are never overwritten or deleted.
--
-- Easiest way to run it:   cd backend && npm run setup
-- By hand:                 mysql -u root -p < database/parla_db.sql
-- =====================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE DATABASE IF NOT EXISTS parla_db
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE parla_db;

-- ---------------------------------------------------------------- customers
CREATE TABLE IF NOT EXISTS skin_types (
  id          TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  code        VARCHAR(20)  NOT NULL,
  name_en     VARCHAR(40)  NOT NULL,
  name_ar     VARCHAR(40)  NOT NULL,
  summary_en  VARCHAR(600) NOT NULL,
  summary_ar  VARCHAR(600) NOT NULL,
  UNIQUE KEY uq_skin_types_code (code)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  full_name      VARCHAR(100) NOT NULL,
  full_name_ar   VARCHAR(100) NULL COMMENT 'Only used by the sample customers',
  email          VARCHAR(254) NOT NULL,
  password_hash  VARCHAR(100) NOT NULL COMMENT 'bcrypt hash, never plaintext',
  role           ENUM('customer','admin') NOT NULL DEFAULT 'customer',
  phone          VARCHAR(20)  NULL,
  address        VARCHAR(255) NULL,
  city           VARCHAR(80)  NULL,
  skin_type_id   TINYINT UNSIGNED NULL,
  is_sample      BOOLEAN NOT NULL DEFAULT FALSE COMMENT 'Demo customer: cannot log in',
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  CONSTRAINT fk_users_skin_type FOREIGN KEY (skin_type_id) REFERENCES skin_types (id) ON DELETE SET NULL,
  CONSTRAINT ck_users_email CHECK (email LIKE '%_@_%')
) ENGINE=InnoDB;

-- Server-side sessions. session_id holds a SHA-256 of the real id, so a
-- leaked table cannot be used to hijack a session.
CREATE TABLE IF NOT EXISTS sessions (
  session_id  CHAR(64)     NOT NULL PRIMARY KEY,
  expires_at  DATETIME     NOT NULL,
  data        JSON         NOT NULL,
  KEY ix_sessions_expires (expires_at)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------- catalogue
CREATE TABLE IF NOT EXISTS brands (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug            VARCHAR(60)  NOT NULL,
  name_en         VARCHAR(80)  NOT NULL,
  name_ar         VARCHAR(80)  NOT NULL,
  description_en  VARCHAR(400) NOT NULL,
  description_ar  VARCHAR(400) NOT NULL,
  UNIQUE KEY uq_brands_slug (slug)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS categories (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug            VARCHAR(60)  NOT NULL,
  name_en         VARCHAR(80)  NOT NULL,
  name_ar         VARCHAR(80)  NOT NULL,
  description_en  VARCHAR(300) NOT NULL,
  description_ar  VARCHAR(300) NOT NULL,
  image_url       VARCHAR(255) NOT NULL,
  position        TINYINT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY uq_categories_slug (slug)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS subcategories (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category_id  INT UNSIGNED NOT NULL,
  slug         VARCHAR(60)  NOT NULL,
  name_en      VARCHAR(80)  NOT NULL,
  name_ar      VARCHAR(80)  NOT NULL,
  position     TINYINT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY uq_subcategories_slug (slug),
  KEY ix_subcategories_category (category_id, position),
  CONSTRAINT fk_subcategories_category FOREIGN KEY (category_id) REFERENCES categories (id)
) ENGINE=InnoDB;

-- A product points at its subcategory only. The main category follows from
-- the subcategory, so the two can never disagree (third normal form).
CREATE TABLE IF NOT EXISTS products (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug            VARCHAR(120) NOT NULL,
  brand_id        INT UNSIGNED NOT NULL,
  subcategory_id  INT UNSIGNED NOT NULL,
  name_en         VARCHAR(150) NOT NULL,
  name_ar         VARCHAR(150) NOT NULL,
  description_en  TEXT NOT NULL,
  description_ar  TEXT NOT NULL,
  size_label      VARCHAR(30)  NULL,
  price           DECIMAL(10,2) NOT NULL,
  image_url       VARCHAR(255) NOT NULL,
  stock_quantity  INT UNSIGNED NOT NULL DEFAULT 0,
  status          ENUM('active','inactive') NOT NULL DEFAULT 'active',
  is_featured     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_products_slug (slug),
  KEY ix_products_brand (brand_id),
  KEY ix_products_subcategory (subcategory_id),
  KEY ix_products_status_created (status, created_at),
  CONSTRAINT fk_products_brand FOREIGN KEY (brand_id) REFERENCES brands (id),
  CONSTRAINT fk_products_subcategory FOREIGN KEY (subcategory_id) REFERENCES subcategories (id),
  CONSTRAINT ck_products_price CHECK (price > 0)
) ENGINE=InnoDB;

-- One discount row per product keeps offers simple: no stacking rules.
CREATE TABLE IF NOT EXISTS product_discounts (
  product_id  INT UNSIGNED NOT NULL PRIMARY KEY,
  percentage  TINYINT UNSIGNED NOT NULL,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  starts_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ends_at     DATETIME NULL COMMENT 'NULL = no end date',
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_discounts_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT ck_discounts_percentage CHECK (percentage BETWEEN 1 AND 90),
  CONSTRAINT ck_discounts_dates CHECK (ends_at IS NULL OR ends_at > starts_at)
) ENGINE=InnoDB;

-- ---------------------------------------------------------- cart and wishlist
CREATE TABLE IF NOT EXISTS carts (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_carts_user (user_id),
  CONSTRAINT fk_carts_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cart_items (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  cart_id     INT UNSIGNED NOT NULL,
  product_id  INT UNSIGNED NOT NULL,
  quantity    SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cart_items_product (cart_id, product_id),
  KEY ix_cart_items_product (product_id),
  CONSTRAINT fk_cart_items_cart FOREIGN KEY (cart_id) REFERENCES carts (id) ON DELETE CASCADE,
  CONSTRAINT fk_cart_items_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT ck_cart_items_quantity CHECK (quantity BETWEEN 1 AND 99)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS wishlist_items (
  user_id     INT UNSIGNED NOT NULL,
  product_id  INT UNSIGNED NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, product_id),
  KEY ix_wishlist_product (product_id),
  CONSTRAINT fk_wishlist_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_wishlist_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------------- orders
-- Orders keep a snapshot of contact details, names and prices, so history
-- stays correct when a product or a profile changes later.
CREATE TABLE IF NOT EXISTS orders (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_number     VARCHAR(24)  NOT NULL,
  user_id          INT UNSIGNED NOT NULL,
  status           ENUM('pending','confirmed','shipped','delivered','cancelled') NOT NULL DEFAULT 'pending',
  payment_method   ENUM('cash_on_delivery') NOT NULL DEFAULT 'cash_on_delivery',
  customer_name    VARCHAR(100) NOT NULL,
  email            VARCHAR(254) NOT NULL,
  phone            VARCHAR(20)  NOT NULL,
  address          VARCHAR(255) NOT NULL,
  city             VARCHAR(80)  NOT NULL,
  notes            VARCHAR(500) NULL,
  subtotal         DECIMAL(10,2) NOT NULL,
  discount_total   DECIMAL(10,2) NOT NULL DEFAULT 0,
  total            DECIMAL(10,2) NOT NULL,
  created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_orders_number (order_number),
  KEY ix_orders_user_created (user_id, created_at),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT ck_orders_total CHECK (total >= 0 AND total = subtotal - discount_total)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_items (
  id                   INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id             INT UNSIGNED NOT NULL,
  product_id           INT UNSIGNED NOT NULL,
  product_name_en      VARCHAR(150) NOT NULL,
  product_name_ar      VARCHAR(150) NOT NULL,
  unit_price           DECIMAL(10,2) NOT NULL COMMENT 'Before discount',
  discount_percentage  TINYINT UNSIGNED NOT NULL DEFAULT 0,
  final_unit_price     DECIMAL(10,2) NOT NULL COMMENT 'After discount',
  quantity             SMALLINT UNSIGNED NOT NULL,
  line_total           DECIMAL(10,2) NOT NULL,
  UNIQUE KEY uq_order_items_product (order_id, product_id),
  KEY ix_order_items_product (product_id),
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
  CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products (id),
  CONSTRAINT ck_order_items_quantity CHECK (quantity > 0),
  CONSTRAINT ck_order_items_line CHECK (line_total = final_unit_price * quantity)
) ENGINE=InnoDB;

-- ------------------------------------------------------------------ reviews
CREATE TABLE IF NOT EXISTS reviews (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NOT NULL,
  product_id  INT UNSIGNED NOT NULL,
  rating      TINYINT UNSIGNED NOT NULL,
  comment     VARCHAR(1000) NOT NULL,
  comment_ar  VARCHAR(1000) NULL COMMENT 'Translation, only used by the sample reviews',
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_reviews_user_product (user_id, product_id),
  KEY ix_reviews_product_created (product_id, created_at),
  KEY ix_reviews_created (created_at),
  CONSTRAINT fk_reviews_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_reviews_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT ck_reviews_rating CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB;

-- --------------------------------------------------------- skin assessment
CREATE TABLE IF NOT EXISTS skin_type_advice (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  skin_type_id  TINYINT UNSIGNED NOT NULL,
  kind          ENUM('recommendation','routine_morning','routine_evening') NOT NULL,
  position      TINYINT UNSIGNED NOT NULL,
  text_en       VARCHAR(300) NOT NULL,
  text_ar       VARCHAR(300) NOT NULL,
  UNIQUE KEY uq_advice (skin_type_id, kind, position),
  CONSTRAINT fk_advice_skin_type FOREIGN KEY (skin_type_id) REFERENCES skin_types (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS assessment_questions (
  id           TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  code         VARCHAR(30)  NOT NULL,
  text_en      VARCHAR(200) NOT NULL,
  text_ar      VARCHAR(200) NOT NULL,
  is_multiple  BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE KEY uq_questions_code (code)
) ENGINE=InnoDB;

-- Each answer carries the points it adds to every skin type.
CREATE TABLE IF NOT EXISTS assessment_options (
  id                  SMALLINT UNSIGNED NOT NULL PRIMARY KEY,
  question_id         TINYINT UNSIGNED NOT NULL,
  position            TINYINT UNSIGNED NOT NULL,
  text_en             VARCHAR(200) NOT NULL,
  text_ar             VARCHAR(200) NOT NULL,
  points_normal       TINYINT UNSIGNED NOT NULL DEFAULT 0,
  points_oily         TINYINT UNSIGNED NOT NULL DEFAULT 0,
  points_dry          TINYINT UNSIGNED NOT NULL DEFAULT 0,
  points_combination  TINYINT UNSIGNED NOT NULL DEFAULT 0,
  points_sensitive    TINYINT UNSIGNED NOT NULL DEFAULT 0,
  is_exclusive        BOOLEAN NOT NULL DEFAULT FALSE COMMENT 'Cannot be combined with other answers',
  UNIQUE KEY uq_options_position (question_id, position),
  CONSTRAINT fk_options_question FOREIGN KEY (question_id) REFERENCES assessment_questions (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS product_skin_types (
  product_id    INT UNSIGNED NOT NULL,
  skin_type_id  TINYINT UNSIGNED NOT NULL,
  PRIMARY KEY (product_id, skin_type_id),
  KEY ix_pst_skin_type (skin_type_id),
  CONSTRAINT fk_pst_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_pst_skin_type FOREIGN KEY (skin_type_id) REFERENCES skin_types (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Links products to the "main concerns" answers of the questionnaire.
CREATE TABLE IF NOT EXISTS product_concerns (
  product_id  INT UNSIGNED NOT NULL,
  option_id   SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (product_id, option_id),
  KEY ix_pc_option (option_id),
  CONSTRAINT fk_pc_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_pc_option FOREIGN KEY (option_id) REFERENCES assessment_options (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS skin_assessments (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id       INT UNSIGNED NOT NULL,
  skin_type_id  TINYINT UNSIGNED NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_assessments_user_created (user_id, created_at),
  CONSTRAINT fk_assessments_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_assessments_skin_type FOREIGN KEY (skin_type_id) REFERENCES skin_types (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS skin_assessment_answers (
  assessment_id  INT UNSIGNED NOT NULL,
  option_id      SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (assessment_id, option_id),
  KEY ix_answers_option (option_id),
  CONSTRAINT fk_answers_assessment FOREIGN KEY (assessment_id) REFERENCES skin_assessments (id) ON DELETE CASCADE,
  CONSTRAINT fk_answers_option FOREIGN KEY (option_id) REFERENCES assessment_options (id)
) ENGINE=InnoDB;

-- --------------------------------------------------------------- newsletter
CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email       VARCHAR(254) NOT NULL,
  language    ENUM('en','ar') NOT NULL DEFAULT 'en',
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_newsletter_email (email)
) ENGINE=InnoDB;

-- ------------------------------------------------------------ catalogue view
-- The single place where the final price, the rating and the number of
-- units sold are worked out. Every page and the checkout read from here.
CREATE OR REPLACE SQL SECURITY INVOKER VIEW v_catalogue AS
SELECT
  p.id, p.slug, p.name_en, p.name_ar, p.description_en, p.description_ar,
  p.size_label, p.price, p.image_url, p.stock_quantity, p.status, p.is_featured, p.created_at,
  b.slug AS brand_slug, b.name_en AS brand_en, b.name_ar AS brand_ar,
  c.slug AS category_slug, c.name_en AS category_en, c.name_ar AS category_ar,
  s.id AS subcategory_id, s.slug AS subcategory_slug, s.name_en AS subcategory_en, s.name_ar AS subcategory_ar,
  COALESCE(d.percentage, 0) AS discount_percentage,
  CAST(ROUND(p.price * (100 - COALESCE(d.percentage, 0)) / 100, 2) AS DECIMAL(10,2)) AS final_price,
  (SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.product_id = p.id) AS rating,
  (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id) AS review_count,
  (SELECT COALESCE(SUM(oi.quantity), 0)
     FROM order_items oi JOIN orders o ON o.id = oi.order_id
    WHERE oi.product_id = p.id AND o.status <> 'cancelled') AS units_sold,
  -- Search text. Arabic letter variants are unified so that a search without
  -- hamza (اساس) still finds أساس. The API applies the same rule to the query.
  CONCAT_WS(' | ', p.name_en, b.name_en, c.name_en, s.name_en,
    REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(CONCAT_WS(' | ', p.name_ar, b.name_ar, c.name_ar, s.name_ar),'أ','ا'),'إ','ا'),'آ','ا'),'ة','ه'),'ى','ي')
  ) AS search_text
FROM products p
JOIN brands b        ON b.id = p.brand_id
JOIN subcategories s ON s.id = p.subcategory_id
JOIN categories c    ON c.id = s.category_id
LEFT JOIN product_discounts d
  ON d.product_id = p.id AND d.is_active
 AND d.starts_at <= NOW() AND (d.ends_at IS NULL OR d.ends_at > NOW());

-- =====================================================================
-- DATA
-- =====================================================================

-- ---------------------------------------------------------------- skin types
INSERT INTO skin_types
  (id, code, name_en, name_ar, summary_en, summary_ar)
VALUES
  (1, 'normal', 'Normal', 'عادية', 'Your skin sounds well balanced: not too oily, not too dry, and usually comfortable. The goal is to keep it that way with a simple, steady routine.', 'يبدو أن بشرتك متوازنة: ليست دهنية جداً ولا جافة جداً، ومرتاحة في أغلب الأوقات. الهدف هو الحفاظ على هذا التوازن بروتين بسيط ومنتظم.'),
  (2, 'oily', 'Oily', 'دهنية', 'Your skin seems to produce more oil than it needs, which can show up as shine and visible pores. Light, water-based textures usually feel best.', 'يبدو أن بشرتك تفرز زيوتاً أكثر مما تحتاج، وقد يظهر ذلك على شكل لمعان ومسام واضحة. القوام الخفيف المائي هو الأنسب لك عادةً.'),
  (3, 'dry', 'Dry', 'جافة', 'Your skin seems to lose moisture easily, so it can feel tight or look dull. Creamy cleansers and richer moisturizers help it stay comfortable.', 'يبدو أن بشرتك تفقد رطوبتها بسهولة، فقد تشعرين بالشد أو تبدو باهتة. المنظفات الكريمية والمرطبات الغنية تساعدها على البقاء مرتاحة.'),
  (4, 'combination', 'Combination', 'مختلطة', 'Your forehead, nose and chin seem oilier than your cheeks. You can treat the two areas differently: lighter in the middle, richer on the sides.', 'يبدو أن الجبهة والأنف والذقن أكثر دهنية من الخدين. يمكنك العناية بكل منطقة بطريقتها: قوام أخف في الوسط وأغنى على الجانبين.'),
  (5, 'sensitive', 'Sensitive', 'حساسة', 'Your skin seems to react easily with redness, stinging or itching. Fewer products, gentle formulas and patch testing will serve you best.', 'يبدو أن بشرتك تتفاعل بسهولة بالاحمرار أو الوخز أو الحكة. الأفضل لك منتجات أقل وتركيبات لطيفة واختبار كل منتج جديد على جزء صغير أولاً.')
ON DUPLICATE KEY UPDATE id = skin_types.id;

-- ---------------------------------------------------------- skin type advice
INSERT INTO skin_type_advice
  (skin_type_id, kind, position, text_en, text_ar)
VALUES
  (1, 'recommendation', 1, 'Cleanse gently twice a day', 'نظفي بشرتك بلطف مرتين يومياً'),
  (1, 'recommendation', 2, 'Keep a light moisturizer in your routine all year', 'حافظي على مرطب خفيف في روتينك طوال العام'),
  (1, 'recommendation', 3, 'Wear sunscreen every morning, even on cloudy days', 'ضعي واقي الشمس كل صباح حتى في الأيام الغائمة'),
  (1, 'recommendation', 4, 'Add one new product at a time', 'أضيفي منتجاً جديداً واحداً في كل مرة'),
  (1, 'routine_morning', 1, 'Gentle cleanser', 'منظف لطيف'),
  (1, 'routine_morning', 2, 'Hydrating toner', 'تونر مرطب'),
  (1, 'routine_morning', 3, 'Light moisturizer', 'مرطب خفيف'),
  (1, 'routine_morning', 4, 'Sunscreen SPF 30 or higher', 'واقي شمس بعامل حماية 30 أو أكثر'),
  (1, 'routine_evening', 1, 'Gentle cleanser', 'منظف لطيف'),
  (1, 'routine_evening', 2, 'Hydrating or brightening serum', 'سيروم مرطب أو مشرق'),
  (1, 'routine_evening', 3, 'Moisturizer', 'مرطب'),
  (1, 'routine_evening', 4, 'Face mask once a week', 'ماسك للوجه مرة في الأسبوع'),
  (2, 'recommendation', 1, 'Choose gel or foam cleansers and wash no more than twice a day', 'اختاري منظفات الجل أو الرغوة ولا تغسلي وجهك أكثر من مرتين يومياً'),
  (2, 'recommendation', 2, 'Do not skip moisturizer: pick a light gel', 'لا تهملي الترطيب: اختاري جلاً خفيفاً'),
  (2, 'recommendation', 3, 'Look for niacinamide to help reduce the look of shine', 'ابحثي عن النياسيناميد للمساعدة على تقليل مظهر اللمعان'),
  (2, 'recommendation', 4, 'Use blotting paper instead of washing again at midday', 'استخدمي ورق امتصاص الزيوت بدلاً من غسل الوجه مجدداً في منتصف النهار'),
  (2, 'routine_morning', 1, 'Foam or gel cleanser', 'منظف رغوي أو جل'),
  (2, 'routine_morning', 2, 'Pore-refining toner', 'تونر للمسام'),
  (2, 'routine_morning', 3, 'Light gel moisturizer', 'مرطب جل خفيف'),
  (2, 'routine_morning', 4, 'Lightweight sunscreen', 'واقي شمس خفيف'),
  (2, 'routine_evening', 1, 'Foam or gel cleanser', 'منظف رغوي أو جل'),
  (2, 'routine_evening', 2, 'Niacinamide serum', 'سيروم النياسيناميد'),
  (2, 'routine_evening', 3, 'Light gel moisturizer', 'مرطب جل خفيف'),
  (2, 'routine_evening', 4, 'Mud mask once a week', 'ماسك الطين مرة في الأسبوع'),
  (3, 'recommendation', 1, 'Use a creamy cleanser and lukewarm water', 'استخدمي منظفاً كريمياً وماءً فاتراً'),
  (3, 'recommendation', 2, 'Apply moisturizer while your skin is still damp', 'ضعي المرطب وبشرتك لا تزال رطبة قليلاً'),
  (3, 'recommendation', 3, 'Look for ceramides, shea butter and squalane', 'ابحثي عن السيراميد وزبدة الشيا والسكوالين'),
  (3, 'recommendation', 4, 'Avoid long, hot showers', 'تجنبي الاستحمام الطويل بالماء الساخن'),
  (3, 'routine_morning', 1, 'Cream or milk cleanser', 'منظف كريمي أو حليبي'),
  (3, 'routine_morning', 2, 'Hydrating toner', 'تونر مرطب'),
  (3, 'routine_morning', 3, 'Rich moisturizer', 'مرطب غني'),
  (3, 'routine_morning', 4, 'Sunscreen SPF 30 or higher', 'واقي شمس بعامل حماية 30 أو أكثر'),
  (3, 'routine_evening', 1, 'Cream or milk cleanser', 'منظف كريمي أو حليبي'),
  (3, 'routine_evening', 2, 'Hyaluronic acid or squalane serum', 'سيروم حمض الهيالورونيك أو السكوالين'),
  (3, 'routine_evening', 3, 'Rich moisturizer', 'مرطب غني'),
  (3, 'routine_evening', 4, 'Sleeping mask once or twice a week', 'ماسك ليلي مرة أو مرتين في الأسبوع'),
  (4, 'recommendation', 1, 'Use a gentle gel cleanser over the whole face', 'استخدمي منظف جل لطيفاً على الوجه كاملاً'),
  (4, 'recommendation', 2, 'Apply richer cream on the cheeks only', 'ضعي الكريم الغني على الخدين فقط'),
  (4, 'recommendation', 3, 'Use a mud mask only on the forehead, nose and chin', 'استخدمي ماسك الطين على الجبهة والأنف والذقن فقط'),
  (4, 'recommendation', 4, 'Balance matters more than drying out the oily areas', 'التوازن أهم من تجفيف المناطق الدهنية'),
  (4, 'routine_morning', 1, 'Gentle gel cleanser', 'منظف جل لطيف'),
  (4, 'routine_morning', 2, 'Balancing toner', 'تونر موازن'),
  (4, 'routine_morning', 3, 'Light moisturizer', 'مرطب خفيف'),
  (4, 'routine_morning', 4, 'Lightweight sunscreen', 'واقي شمس خفيف'),
  (4, 'routine_evening', 1, 'Gentle gel cleanser', 'منظف جل لطيف'),
  (4, 'routine_evening', 2, 'Niacinamide serum', 'سيروم النياسيناميد'),
  (4, 'routine_evening', 3, 'Light moisturizer, richer on the cheeks', 'مرطب خفيف، وأغنى على الخدين'),
  (4, 'routine_evening', 4, 'Mask once a week where you need it', 'ماسك مرة في الأسبوع حيث تحتاجينه'),
  (5, 'recommendation', 1, 'Test every new product on a small area for a day or two', 'اختبري كل منتج جديد على جزء صغير لمدة يوم أو يومين'),
  (5, 'recommendation', 2, 'Keep your routine short: cleanse, moisturize, protect', 'اجعلي روتينك قصيراً: تنظيف وترطيب وحماية'),
  (5, 'recommendation', 3, 'Choose mineral sunscreen and gentle formulas', 'اختاري واقي شمس معدنياً وتركيبات لطيفة'),
  (5, 'recommendation', 4, 'See a dermatologist if redness or burning continues', 'راجعي طبيب الجلدية إذا استمر الاحمرار أو الحرقة'),
  (5, 'routine_morning', 1, 'Cream cleanser or just lukewarm water', 'منظف كريمي أو ماء فاتر فقط'),
  (5, 'routine_morning', 2, 'Barrier moisturizer', 'مرطب لدعم حاجز البشرة'),
  (5, 'routine_morning', 3, 'Mineral sunscreen', 'واقي شمس معدني'),
  (5, 'routine_evening', 1, 'Cream cleanser', 'منظف كريمي'),
  (5, 'routine_evening', 2, 'Hyaluronic acid serum', 'سيروم حمض الهيالورونيك'),
  (5, 'routine_evening', 3, 'Barrier moisturizer', 'مرطب لدعم حاجز البشرة')
ON DUPLICATE KEY UPDATE position = skin_type_advice.position;

-- ------------------------------------------------- skin assessment questions
INSERT INTO assessment_questions
  (id, code, text_en, text_ar, is_multiple)
VALUES
  (1, 'after_washing', 'How does your skin usually feel after washing?', 'كيف تشعر بشرتك عادةً بعد غسل الوجه؟', 0),
  (2, 'oiliness', 'Does your skin become oily during the day?', 'هل تصبح بشرتك دهنية خلال اليوم؟', 0),
  (3, 'dryness', 'Do you experience dryness or tightness?', 'هل تشعرين بالجفاف أو الشد في بشرتك؟', 0),
  (4, 'pores', 'Are you concerned about visible pores?', 'هل تزعجك المسام الواضحة؟', 0),
  (5, 'reaction', 'How does your skin usually react to new skincare products?', 'كيف تتفاعل بشرتك عادةً مع منتجات العناية الجديدة؟', 0),
  (6, 'concerns', 'What are your main skincare concerns?', 'ما أهم ما يشغلك في العناية ببشرتك؟', 1)
ON DUPLICATE KEY UPDATE id = assessment_questions.id;

INSERT INTO assessment_options
  (id, question_id, position, text_en, text_ar, points_normal, points_oily, points_dry, points_combination, points_sensitive, is_exclusive)
VALUES
  (11, 1, 1, 'Comfortable and balanced', 'مرتاحة ومتوازنة', 3, 0, 0, 0, 0, 0),
  (12, 1, 2, 'Tight or rough', 'مشدودة أو خشنة', 0, 0, 3, 0, 0, 0),
  (13, 1, 3, 'Clean, but shiny again within an hour', 'نظيفة، لكنها تلمع مجدداً خلال ساعة', 0, 3, 0, 0, 0, 0),
  (14, 1, 4, 'Tight on the cheeks, shiny on the forehead and nose', 'مشدودة عند الخدين ولامعة عند الجبهة والأنف', 0, 0, 0, 3, 0, 0),
  (15, 1, 5, 'Red, itchy or stinging', 'محمرة أو فيها حكة أو وخز', 0, 0, 0, 0, 3, 0),
  (21, 2, 1, 'Rarely, it stays about the same', 'نادراً، تبقى كما هي تقريباً', 2, 0, 0, 0, 1, 0),
  (22, 2, 2, 'Only on my forehead, nose and chin', 'فقط عند الجبهة والأنف والذقن', 0, 0, 0, 3, 0, 0),
  (23, 2, 3, 'Yes, all over by midday', 'نعم، الوجه كله عند منتصف النهار', 0, 3, 0, 0, 0, 0),
  (24, 2, 4, 'Never, it gets drier instead', 'أبداً، بل تصبح أكثر جفافاً', 0, 0, 3, 0, 0, 0),
  (31, 3, 1, 'Almost never', 'نادراً جداً', 1, 2, 0, 0, 0, 0),
  (32, 3, 2, 'Sometimes, mostly in cold weather', 'أحياناً، خاصةً في الطقس البارد', 2, 0, 0, 1, 0, 0),
  (33, 3, 3, 'Often, but only on my cheeks', 'كثيراً، لكن عند الخدين فقط', 0, 0, 0, 3, 0, 0),
  (34, 3, 4, 'Most days, all over my face', 'معظم الأيام وفي الوجه كله', 0, 0, 3, 0, 0, 0),
  (35, 3, 5, 'Often, and it comes with redness', 'كثيراً، ويصاحبه احمرار', 0, 0, 0, 0, 3, 0),
  (41, 4, 1, 'No, my pores are barely visible', 'لا، مسامي بالكاد تظهر', 2, 0, 1, 0, 0, 0),
  (42, 4, 2, 'A little, around my nose and forehead', 'قليلاً، حول الأنف والجبهة', 0, 0, 0, 3, 0, 0),
  (43, 4, 3, 'Yes, across most of my face', 'نعم، في معظم وجهي', 0, 3, 0, 0, 0, 0),
  (44, 4, 4, 'Redness bothers me more than pores', 'الاحمرار يزعجني أكثر من المسام', 0, 0, 0, 0, 3, 0),
  (51, 5, 1, 'No problems, it adapts easily', 'لا مشاكل، تتأقلم بسهولة', 2, 0, 0, 1, 0, 0),
  (52, 5, 2, 'It sometimes breaks out', 'تظهر فيها حبوب أحياناً', 0, 3, 0, 1, 0, 0),
  (53, 5, 3, 'It sometimes feels drier', 'تصبح أكثر جفافاً أحياناً', 0, 0, 3, 0, 0, 0),
  (54, 5, 4, 'It often stings, burns or turns red', 'كثيراً ما أشعر بوخز أو حرقة أو احمرار', 0, 0, 0, 0, 4, 0),
  (61, 6, 1, 'Dryness and dehydration', 'الجفاف ونقص الترطيب', 0, 0, 0, 0, 0, 0),
  (62, 6, 2, 'Shine and visible pores', 'اللمعان والمسام الواضحة', 0, 0, 0, 0, 0, 0),
  (63, 6, 3, 'Breakouts', 'الحبوب', 0, 0, 0, 0, 0, 0),
  (64, 6, 4, 'Dull or uneven tone', 'بهتان البشرة أو عدم توحد لونها', 0, 0, 0, 0, 0, 0),
  (65, 6, 5, 'Fine lines', 'الخطوط الدقيقة', 0, 0, 0, 0, 0, 0),
  (66, 6, 6, 'Redness', 'الاحمرار', 0, 0, 0, 0, 0, 0),
  (67, 6, 7, 'Nothing specific, just healthy skin', 'لا شيء محدد، فقط بشرة صحية', 0, 0, 0, 0, 0, 1)
ON DUPLICATE KEY UPDATE id = assessment_options.id;

-- ----------------------------------------------------- brands and categories
INSERT INTO brands
  (id, slug, name_en, name_ar, description_en, description_ar)
VALUES
  (1, 'olivane', 'Olivane', 'أوليفان', 'Skincare built around Mediterranean plants: olive, rose, sage and chamomile, in warm amber glass.', 'عناية بالبشرة مستوحاة من نباتات البحر المتوسط: الزيتون والورد والميرمية والبابونج، في عبوات زجاجية دافئة.'),
  (2, 'luneva', 'Lunéva', 'لونيفا', 'Light, hydrating skincare that focuses on moisture and a healthy skin barrier.', 'عناية خفيفة ومرطبة تركز على الترطيب ودعم حاجز البشرة.'),
  (3, 'velmora', 'Velmora', 'فيلمورا', 'Everyday makeup in warm rose and cocoa shades that suit you from morning to evening.', 'مكياج يومي بدرجات الوردي الدافئ والكاكاو يناسبك من الصباح إلى المساء.')
ON DUPLICATE KEY UPDATE id = brands.id;

INSERT INTO categories
  (id, slug, name_en, name_ar, description_en, description_ar, image_url, position)
VALUES
  (1, 'skincare', 'Skincare', 'العناية بالبشرة', 'Cleansers, serums, moisturizers and sunscreen for every skin type.', 'منظفات وسيرومات ومرطبات وواقيات شمس لكل أنواع البشرة.', '/assets/images/site/category-skincare.webp', 1),
  (2, 'makeup', 'Makeup', 'المكياج', 'Lips, eyes and complexion in soft, wearable shades.', 'للشفاه والعيون والبشرة بدرجات ناعمة تناسب كل يوم.', '/assets/images/site/category-makeup.webp', 2)
ON DUPLICATE KEY UPDATE id = categories.id;

INSERT INTO subcategories
  (id, category_id, slug, name_en, name_ar, position)
VALUES
  (1, 1, 'cleansers', 'Cleansers', 'المنظفات', 1),
  (2, 1, 'toners', 'Toners', 'التونر', 2),
  (3, 1, 'serums', 'Serums', 'السيروم', 3),
  (4, 1, 'moisturizers', 'Moisturizers', 'المرطبات', 4),
  (5, 1, 'face-masks', 'Face Masks', 'ماسكات الوجه', 5),
  (6, 1, 'sunscreen', 'Sunscreen', 'واقي الشمس', 6),
  (7, 2, 'foundation', 'Foundation', 'كريم الأساس', 1),
  (8, 2, 'concealer', 'Concealer', 'الكونسيلر', 2),
  (9, 2, 'blush', 'Blush', 'أحمر الخدود', 3),
  (10, 2, 'eyeshadow', 'Eyeshadow', 'ظلال العيون', 4),
  (11, 2, 'mascara', 'Mascara', 'الماسكارا', 5),
  (12, 2, 'lipstick', 'Lipstick', 'أحمر الشفاه', 6)
ON DUPLICATE KEY UPDATE id = subcategories.id;

-- ------------------------------------------------------------- products (30)
INSERT INTO products
  (id, slug, brand_id, subcategory_id, name_en, name_ar, description_en, description_ar, size_label, price, image_url, stock_quantity, is_featured, created_at)
VALUES
  (1, 'olive-milk-cleanser', 1, 1, 'Olive Milk Cleanser', 'منظف حليب الزيتون', 'A soft, milky cleanser with olive oil and oat that lifts away makeup and the day without leaving your skin tight. Massage onto dry skin, then rinse with lukewarm water.', 'منظف حليبي ناعم بزيت الزيتون والشوفان يزيل المكياج وآثار اليوم دون أن يترك بشرتك مشدودة. دلكيه على بشرة جافة ثم اشطفيه بماء فاتر.', '200 ml', 16.00, '/assets/images/products/olivane/olive-milk-cleanser.webp', 42, 1, NOW() - INTERVAL 60 DAY),
  (2, 'chamomile-foam-wash', 1, 1, 'Chamomile Foam Wash', 'غسول البابونج الرغوي', 'An airy foam with chamomile water that cleans thoroughly and rinses off in seconds. A good everyday choice if your skin gets shiny by midday.', 'رغوة خفيفة بماء البابونج تنظف بعمق وتُشطف خلال ثوانٍ. خيار يومي مناسب إذا كانت بشرتك تلمع عند منتصف النهار.', '150 ml', 14.00, '/assets/images/products/olivane/chamomile-foam-wash.webp', 55, 0, NOW() - INTERVAL 58 DAY),
  (3, 'rose-water-toner', 1, 2, 'Rose Water Toner', 'تونر ماء الورد', 'Steam-distilled rose water with a little glycerin. Refreshes the skin after cleansing and prepares it for serum. Use with a cotton pad or press in with your hands.', 'ماء ورد مقطر بالبخار مع القليل من الغليسرين. ينعش البشرة بعد التنظيف ويهيئها للسيروم. استخدميه بقطنة أو اضغطيه براحة يديك.', '200 ml', 13.50, '/assets/images/products/olivane/rose-water-toner.webp', 60, 1, NOW() - INTERVAL 54 DAY),
  (4, 'sage-pore-toner', 1, 2, 'Sage Pore Toner', 'تونر الميرمية للمسام', 'Sage extract and witch hazel leave the skin feeling fresh and help reduce the look of pores. Alcohol-free, so it does not strip your skin.', 'مستخلص الميرمية والهاماميليس يمنحان البشرة شعوراً بالانتعاش ويساعدان على تقليل مظهر المسام. خالٍ من الكحول فلا يجفف البشرة.', '200 ml', 14.50, '/assets/images/products/olivane/sage-pore-toner.webp', 38, 0, NOW() - INTERVAL 50 DAY),
  (5, 'olive-squalane-serum', 1, 3, 'Olive Squalane Serum', 'سيروم سكوالين الزيتون', 'Pure squalane made from olives. Two or three drops soften dry areas and leave a healthy glow with no greasy film.', 'سكوالين نقي مستخلص من الزيتون. قطرتان أو ثلاث تنعم المناطق الجافة وتمنح إشراقة صحية دون ملمس دهني.', '30 ml', 24.00, '/assets/images/products/olivane/olive-squalane-serum.webp', 30, 1, NOW() - INTERVAL 46 DAY),
  (6, 'rosehip-night-serum', 1, 3, 'Rosehip Night Serum', 'سيروم ثمر الورد الليلي', 'A deep amber night oil with rosehip and vitamin E. Smooths the look of fine lines and evens out a dull tone over time.', 'زيت ليلي بلون العنبر بثمر الورد وفيتامين هـ. ينعم مظهر الخطوط الدقيقة ويوحد اللون الباهت مع الوقت.', '30 ml', 27.00, '/assets/images/products/olivane/rosehip-night-serum.webp', 24, 0, NOW() - INTERVAL 40 DAY),
  (7, 'shea-almond-cream', 1, 4, 'Shea & Almond Cream', 'كريم الشيا واللوز', 'A rich cream with shea butter and sweet almond oil for skin that drinks up everything you give it. Contains almond oil.', 'كريم غني بزبدة الشيا وزيت اللوز الحلو للبشرة العطشى التي تمتص كل ما تضعينه عليها. يحتوي على زيت اللوز.', '50 ml', 22.00, '/assets/images/products/olivane/shea-almond-cream.webp', 33, 0, NOW() - INTERVAL 36 DAY),
  (8, 'calendula-daily-lotion', 1, 4, 'Calendula Daily Lotion', 'لوشن الكالنديولا اليومي', 'A light daily lotion with calendula that sinks in quickly and sits well under makeup.', 'لوشن يومي خفيف بالكالنديولا يمتص بسرعة ويناسب الاستخدام تحت المكياج.', '75 ml', 18.00, '/assets/images/products/olivane/calendula-daily-lotion.webp', 47, 0, NOW() - INTERVAL 32 DAY),
  (9, 'dead-sea-mud-mask', 1, 5, 'Dead Sea Mud Mask', 'ماسك طين البحر الميت', 'Mineral-rich mud that draws out impurities and leaves skin smooth. Leave on for ten minutes once a week, then rinse before it dries completely.', 'طين غني بالمعادن يسحب الشوائب ويترك البشرة ناعمة. ضعيه لعشر دقائق مرة في الأسبوع واشطفيه قبل أن يجف تماماً.', '100 ml', 19.00, '/assets/images/products/olivane/dead-sea-mud-mask.webp', 40, 1, NOW() - INTERVAL 20 DAY),
  (10, 'mineral-veil-spf30', 1, 6, 'Mineral Veil Sunscreen SPF 30', 'واقي الشمس المعدني بعامل حماية 30', 'A zinc oxide sunscreen with a soft, natural finish. Apply generously every morning and again every two hours in the sun.', 'واقي شمس بأكسيد الزنك ولمسة نهائية ناعمة وطبيعية. ضعي كمية وافرة كل صباح وكرري كل ساعتين تحت الشمس.', '50 ml', 21.00, '/assets/images/products/olivane/mineral-veil-spf30.webp', 52, 0, NOW() - INTERVAL 28 DAY),
  (11, 'cloud-gel-cleanser', 2, 1, 'Cloud Gel Cleanser', 'منظف كلاود جل', 'A soft gel that turns into a light foam. Removes excess oil and leaves the skin clean, never squeaky.', 'جل ناعم يتحول إلى رغوة خفيفة. يزيل الزيوت الزائدة ويترك البشرة نظيفة دون جفاف.', '150 ml', 15.00, '/assets/images/products/luneva/cloud-gel-cleanser.webp', 58, 0, NOW() - INTERVAL 57 DAY),
  (12, 'barrier-cream-cleanser', 2, 1, 'Barrier Cream Cleanser', 'منظف كريمي لحاجز البشرة', 'A fragrance-free cream cleanser with ceramides, made for skin that reacts easily.', 'منظف كريمي خالٍ من العطور مع السيراميد، مناسب للبشرة التي تتفاعل بسهولة.', '200 ml', 17.50, '/assets/images/products/luneva/barrier-cream-cleanser.webp', 36, 0, NOW() - INTERVAL 52 DAY),
  (13, 'hydra-essence-toner', 2, 2, 'Hydra Essence Toner', 'تونر هيدرا إسنس', 'A watery essence with glycerin and panthenol. Layer it two or three times when your skin feels thirsty.', 'إسنس مائي بالغليسرين والبانثينول. ضعي منه طبقتين أو ثلاثاً عندما تشعر بشرتك بالعطش.', '150 ml', 18.00, '/assets/images/products/luneva/hydra-essence-toner.webp', 44, 0, NOW() - INTERVAL 48 DAY),
  (14, 'hyaluronic-dew-serum', 2, 3, 'Hyaluronic Dew Serum', 'سيروم الهيالورونيك', 'Hyaluronic acid in a light, bouncy serum that plumps the look of the skin. Apply on damp skin and follow with moisturizer.', 'حمض الهيالورونيك في سيروم خفيف يمنح البشرة مظهراً ممتلئاً. ضعيه على بشرة رطبة ثم أتبعيه بالمرطب.', '30 ml', 23.00, '/assets/images/products/luneva/hyaluronic-dew-serum.webp', 50, 1, NOW() - INTERVAL 44 DAY),
  (15, 'vitamin-c-glow-serum', 2, 3, 'Vitamin C Glow Serum', 'سيروم فيتامين سي للإشراقة', 'A morning serum with a stable form of vitamin C that brightens dull skin and helps even out its tone. Always follow with sunscreen.', 'سيروم صباحي بفيتامين سي بتركيبة ثابتة يشرق البشرة الباهتة ويساعد على توحيد لونها. استخدمي واقي الشمس بعده دائماً.', '30 ml', 28.00, '/assets/images/products/luneva/vitamin-c-glow-serum.webp', 27, 1, NOW() - INTERVAL 12 DAY),
  (16, 'niacinamide-clarity-serum', 2, 3, 'Niacinamide Clarity Serum', 'سيروم النياسيناميد', '5% niacinamide helps reduce the look of shine and pores while keeping the skin comfortable.', 'النياسيناميد بتركيز 5% يساعد على تقليل مظهر اللمعان والمسام مع الحفاظ على راحة البشرة.', '30 ml', 21.50, '/assets/images/products/luneva/niacinamide-clarity-serum.webp', 46, 0, NOW() - INTERVAL 24 DAY),
  (17, 'water-gel-moisturizer', 2, 4, 'Water Gel Moisturizer', 'مرطب ووتر جل', 'A cooling gel that feels like water and disappears in seconds. Hydration without any weight.', 'جل منعش بملمس الماء يختفي خلال ثوانٍ. ترطيب دون أي ثقل.', '50 ml', 20.00, '/assets/images/products/luneva/water-gel-moisturizer.webp', 41, 1, NOW() - INTERVAL 16 DAY),
  (18, 'ceramide-comfort-cream', 2, 4, 'Ceramide Comfort Cream', 'كريم السيراميد المريح', 'A fragrance-free cream with ceramides that supports the skin barrier and calms the feeling of tightness.', 'كريم خالٍ من العطور مع السيراميد يدعم حاجز البشرة ويخفف الشعور بالشد.', '50 ml', 25.00, '/assets/images/products/luneva/ceramide-comfort-cream.webp', 3, 0, NOW() - INTERVAL 10 DAY),
  (19, 'overnight-sleeping-mask', 2, 5, 'Overnight Sleeping Mask', 'ماسك النوم الليلي', 'A cushiony mask you wear to bed as the last step of your routine. Wake up to softer, rested-looking skin.', 'ماسك ناعم تضعينه قبل النوم كآخر خطوة في روتينك لتستيقظي ببشرة أنعم ومظهر مرتاح.', '60 ml', 24.50, '/assets/images/products/luneva/overnight-sleeping-mask.webp', 0, 0, NOW() - INTERVAL 8 DAY),
  (20, 'invisible-shield-spf50', 2, 6, 'Invisible Shield Sunscreen SPF 50', 'واقي الشمس الشفاف بعامل حماية 50', 'A weightless sunscreen that leaves no white cast and works well under makeup. Reapply every two hours in the sun.', 'واقي شمس خفيف جداً لا يترك أثراً أبيض ويناسب الاستخدام تحت المكياج. كرري وضعه كل ساعتين تحت الشمس.', '50 ml', 23.50, '/assets/images/products/luneva/invisible-shield-spf50.webp', 62, 0, NOW() - INTERVAL 4 DAY),
  (21, 'satin-lipstick-rosewood', 3, 12, 'Satin Lipstick in Rosewood', 'أحمر شفاه ساتان بلون روزوود', 'A creamy satin lipstick in a warm rosewood shade. Comfortable all day, with a soft shine.', 'أحمر شفاه كريمي بلمسة ساتان ولون خشب الورد الدافئ. مريح طوال اليوم وبلمعة ناعمة.', '3.5 g', 17.00, '/assets/images/products/velmora/satin-lipstick-rosewood.webp', 48, 1, NOW() - INTERVAL 56 DAY),
  (22, 'velvet-matte-lipstick-cocoa', 3, 12, 'Velvet Matte Lipstick in Cocoa', 'أحمر شفاه مخملي مطفي بلون الكاكاو', 'A deep cocoa matte that glides on smoothly and stays put without drying your lips.', 'لون كاكاو عميق مطفي ينساب بنعومة ويثبت دون أن يجفف شفتيك.', '3.5 g', 17.00, '/assets/images/products/velmora/velvet-matte-lipstick-cocoa.webp', 39, 0, NOW() - INTERVAL 30 DAY),
  (23, 'lift-curl-mascara', 3, 11, 'Lift & Curl Mascara', 'ماسكارا للرفع والتقويس', 'A slim brush that reaches every lash and holds the curl through the day. Comes off with warm water.', 'فرشاة رفيعة تصل إلى كل رمش وتحافظ على التقويس طوال اليوم. تُزال بالماء الدافئ.', '9 ml', 16.50, '/assets/images/products/velmora/lift-curl-mascara.webp', 57, 0, NOW() - INTERVAL 42 DAY),
  (24, 'volume-noir-mascara', 3, 11, 'Volume Noir Mascara', 'ماسكارا نوار للكثافة', 'A full brush and an intense black for thicker-looking lashes in two coats, with no clumps.', 'فرشاة كثيفة ولون أسود غني لرموش تبدو أكثف بطبقتين دون تكتل.', '11 ml', 18.50, '/assets/images/products/velmora/volume-noir-mascara.webp', 43, 1, NOW() - INTERVAL 18 DAY),
  (25, 'silk-skin-foundation', 3, 7, 'Silk Skin Foundation', 'كريم أساس سيلك سكين', 'Medium coverage with a natural, skin-like finish. Shade: Warm Beige. Blend with a damp sponge or your fingers.', 'تغطية متوسطة بلمسة نهائية طبيعية تشبه البشرة. الدرجة: بيج دافئ. وزعيه بإسفنجة رطبة أو بأصابعك.', '30 ml', 29.00, '/assets/images/products/velmora/silk-skin-foundation.webp', 34, 1, NOW() - INTERVAL 38 DAY),
  (26, 'soft-matte-foundation', 3, 7, 'Soft Matte Foundation', 'كريم أساس بلمسة مطفية', 'A lightweight matte foundation that keeps shine under control. Shade: Honey.', 'كريم أساس خفيف بلمسة مطفية يتحكم في اللمعان. الدرجة: عسلي.', '30 ml', 26.00, '/assets/images/products/velmora/soft-matte-foundation.webp', 29, 0, NOW() - INTERVAL 22 DAY),
  (27, 'bright-touch-concealer', 3, 8, 'Bright Touch Concealer', 'كونسيلر برايت تاتش', 'A creamy concealer that covers dark circles and does not settle into fine lines. Shade: Light Beige.', 'كونسيلر كريمي يخفي الهالات الداكنة ولا يتجمع في الخطوط الدقيقة. الدرجة: بيج فاتح.', '6 ml', 15.50, '/assets/images/products/velmora/bright-touch-concealer.webp', 51, 0, NOW() - INTERVAL 34 DAY),
  (28, 'petal-powder-blush', 3, 9, 'Petal Powder Blush', 'بودرة أحمر خدود بتلة الورد', 'A finely milled powder blush in soft pink that builds from a hint to a full flush.', 'بودرة خدود ناعمة بلون وردي هادئ يمكنك تدريجها من لمسة خفيفة إلى لون واضح.', '5 g', 18.00, '/assets/images/products/velmora/petal-powder-blush.webp', 37, 1, NOW() - INTERVAL 14 DAY),
  (29, 'cream-cheek-tint', 3, 9, 'Cream Cheek Tint', 'أحمر خدود كريمي', 'A dewy cream tint for cheeks and lips. Tap on with your fingertips for a fresh look in seconds.', 'لون كريمي ندي للخدود والشفاه. ربتي به بأطراف أصابعك لإطلالة منعشة خلال ثوانٍ.', '8 g', 16.00, '/assets/images/products/velmora/cream-cheek-tint.webp', 45, 0, NOW() - INTERVAL 6 DAY),
  (30, 'desert-rose-palette', 3, 10, 'Desert Rose Eyeshadow Palette', 'باليت ظلال وردة الصحراء', 'Eight warm shades from sand to deep cocoa, five matte and three with a soft shimmer. Everything you need for day and evening.', 'ثماني درجات دافئة من الرملي إلى الكاكاو العميق، خمس منها مطفية وثلاث بلمعان ناعم. كل ما تحتاجينه للنهار والمساء.', '8 x 1.2 g', 32.00, '/assets/images/products/velmora/desert-rose-palette.webp', 26, 1, NOW() - INTERVAL 2 DAY)
ON DUPLICATE KEY UPDATE id = products.id;

-- -------------------------------------------------------------------- offers
INSERT INTO product_discounts
  (product_id, percentage, is_active, starts_at)
VALUES
  (3, 15, 1, NOW() - INTERVAL 1 DAY),
  (6, 20, 1, NOW() - INTERVAL 1 DAY),
  (9, 25, 1, NOW() - INTERVAL 1 DAY),
  (15, 15, 1, NOW() - INTERVAL 1 DAY),
  (20, 10, 1, NOW() - INTERVAL 1 DAY),
  (22, 20, 1, NOW() - INTERVAL 1 DAY),
  (28, 30, 1, NOW() - INTERVAL 1 DAY),
  (30, 20, 1, NOW() - INTERVAL 1 DAY),
  (23, 10, 0, NOW() - INTERVAL 1 DAY)
ON DUPLICATE KEY UPDATE product_id = product_discounts.product_id;

-- -------------------------- which skin types and concerns each product suits
INSERT INTO product_skin_types
  (product_id, skin_type_id)
VALUES
  (1, 1),
  (1, 3),
  (1, 5),
  (2, 1),
  (2, 2),
  (2, 4),
  (3, 1),
  (3, 3),
  (3, 4),
  (4, 2),
  (4, 4),
  (5, 1),
  (5, 3),
  (5, 5),
  (6, 1),
  (6, 3),
  (7, 3),
  (8, 1),
  (8, 4),
  (8, 5),
  (9, 2),
  (9, 4),
  (10, 1),
  (10, 3),
  (10, 5),
  (11, 2),
  (11, 4),
  (12, 3),
  (12, 5),
  (13, 1),
  (13, 3),
  (13, 4),
  (13, 5),
  (14, 1),
  (14, 2),
  (14, 3),
  (14, 4),
  (14, 5),
  (15, 1),
  (15, 2),
  (15, 4),
  (16, 2),
  (16, 4),
  (17, 2),
  (17, 4),
  (17, 1),
  (18, 3),
  (18, 5),
  (19, 1),
  (19, 3),
  (19, 5),
  (20, 1),
  (20, 2),
  (20, 4)
ON DUPLICATE KEY UPDATE product_id = product_skin_types.product_id;

INSERT INTO product_concerns
  (product_id, option_id)
VALUES
  (1, 61),
  (2, 62),
  (2, 63),
  (3, 61),
  (4, 62),
  (4, 63),
  (5, 61),
  (5, 65),
  (6, 64),
  (6, 65),
  (7, 61),
  (7, 65),
  (8, 61),
  (8, 66),
  (9, 62),
  (9, 63),
  (10, 66),
  (10, 64),
  (11, 62),
  (11, 63),
  (12, 61),
  (12, 66),
  (13, 61),
  (14, 61),
  (14, 65),
  (15, 64),
  (15, 65),
  (16, 62),
  (16, 63),
  (16, 64),
  (17, 62),
  (17, 61),
  (18, 61),
  (18, 66),
  (19, 61),
  (19, 64),
  (20, 64),
  (20, 65)
ON DUPLICATE KEY UPDATE product_id = product_concerns.product_id;

-- ----------------------- SAMPLE customers, orders and reviews (demo content)
-- These accounts are flagged is_sample, have no valid password and cannot
-- log in. Their reviews are labelled "Sample review" on the website.
-- To remove all of it before a real launch, run database/remove_sample_data.sql

INSERT INTO users
  (id, full_name, full_name_ar, email, password_hash, is_sample, created_at)
VALUES
  (1, 'Lina Haddad', 'لينا حداد', 'lina.sample@example.com', '!', 1, NOW() - INTERVAL 70 DAY),
  (2, 'Sara Khalil', 'سارة خليل', 'sara.sample@example.com', '!', 1, NOW() - INTERVAL 70 DAY),
  (3, 'Maya Nasser', 'مايا ناصر', 'maya.sample@example.com', '!', 1, NOW() - INTERVAL 70 DAY),
  (4, 'Dana Saleh', 'دانا صالح', 'dana.sample@example.com', '!', 1, NOW() - INTERVAL 70 DAY),
  (5, 'Rana Aziz', 'رنا عزيز', 'rana.sample@example.com', '!', 1, NOW() - INTERVAL 70 DAY),
  (6, 'Hala Omari', 'هلا عمري', 'hala.sample@example.com', '!', 1, NOW() - INTERVAL 70 DAY)
ON DUPLICATE KEY UPDATE id = users.id;

INSERT INTO orders
  (id, order_number, user_id, status, customer_name, email, phone, address, city, subtotal, discount_total, total, created_at)
VALUES
  (1, 'PRL-SAMPLE-0001', 1, 'delivered', 'Lina Haddad', 'lina.sample@example.com', '0000000000', '1 Sample Street', 'Sample City', 65.00, 4.75, 60.25, NOW() - INTERVAL 40 DAY),
  (2, 'PRL-SAMPLE-0002', 2, 'delivered', 'Sara Khalil', 'sara.sample@example.com', '0000000000', '1 Sample Street', 'Sample City', 53.50, 5.40, 48.10, NOW() - INTERVAL 33 DAY),
  (3, 'PRL-SAMPLE-0003', 3, 'delivered', 'Maya Nasser', 'maya.sample@example.com', '0000000000', '1 Sample Street', 'Sample City', 75.00, 8.90, 66.10, NOW() - INTERVAL 27 DAY),
  (4, 'PRL-SAMPLE-0004', 4, 'delivered', 'Dana Saleh', 'dana.sample@example.com', '0000000000', '1 Sample Street', 'Sample City', 66.00, 4.04, 61.96, NOW() - INTERVAL 21 DAY),
  (5, 'PRL-SAMPLE-0005', 5, 'delivered', 'Rana Aziz', 'rana.sample@example.com', '0000000000', '1 Sample Street', 'Sample City', 95.00, 6.40, 88.60, NOW() - INTERVAL 15 DAY),
  (6, 'PRL-SAMPLE-0006', 6, 'delivered', 'Hala Omari', 'hala.sample@example.com', '0000000000', '1 Sample Street', 'Sample City', 67.00, 0.00, 67.00, NOW() - INTERVAL 9 DAY),
  (7, 'PRL-SAMPLE-0007', 1, 'delivered', 'Lina Haddad', 'lina.sample@example.com', '0000000000', '1 Sample Street', 'Sample City', 52.50, 0.00, 52.50, NOW() - INTERVAL 6 DAY),
  (8, 'PRL-SAMPLE-0008', 3, 'delivered', 'Maya Nasser', 'maya.sample@example.com', '0000000000', '1 Sample Street', 'Sample City', 87.50, 13.70, 73.80, NOW() - INTERVAL 3 DAY)
ON DUPLICATE KEY UPDATE id = orders.id;

INSERT INTO order_items
  (order_id, product_id, product_name_en, product_name_ar, unit_price, discount_percentage, final_unit_price, quantity, line_total)
VALUES
  (1, 14, 'Hyaluronic Dew Serum', 'سيروم الهيالورونيك', 23.00, 0, 23.00, 2, 46.00),
  (1, 9, 'Dead Sea Mud Mask', 'ماسك طين البحر الميت', 19.00, 25, 14.25, 1, 14.25),
  (2, 21, 'Satin Lipstick in Rosewood', 'أحمر شفاه ساتان بلون روزوود', 17.00, 0, 17.00, 1, 17.00),
  (2, 28, 'Petal Powder Blush', 'بودرة أحمر خدود بتلة الورد', 18.00, 30, 12.60, 1, 12.60),
  (2, 24, 'Volume Noir Mascara', 'ماسكارا نوار للكثافة', 18.50, 0, 18.50, 1, 18.50),
  (3, 15, 'Vitamin C Glow Serum', 'سيروم فيتامين سي للإشراقة', 28.00, 15, 23.80, 1, 23.80),
  (3, 20, 'Invisible Shield Sunscreen SPF 50', 'واقي الشمس الشفاف بعامل حماية 50', 23.50, 10, 21.15, 2, 42.30),
  (4, 14, 'Hyaluronic Dew Serum', 'سيروم الهيالورونيك', 23.00, 0, 23.00, 1, 23.00),
  (4, 3, 'Rose Water Toner', 'تونر ماء الورد', 13.50, 15, 11.48, 2, 22.96),
  (4, 1, 'Olive Milk Cleanser', 'منظف حليب الزيتون', 16.00, 0, 16.00, 1, 16.00),
  (5, 30, 'Desert Rose Eyeshadow Palette', 'باليت ظلال وردة الصحراء', 32.00, 20, 25.60, 1, 25.60),
  (5, 25, 'Silk Skin Foundation', 'كريم أساس سيلك سكين', 29.00, 0, 29.00, 1, 29.00),
  (5, 21, 'Satin Lipstick in Rosewood', 'أحمر شفاه ساتان بلون روزوود', 17.00, 0, 17.00, 2, 34.00),
  (6, 5, 'Olive Squalane Serum', 'سيروم سكوالين الزيتون', 24.00, 0, 24.00, 1, 24.00),
  (6, 17, 'Water Gel Moisturizer', 'مرطب ووتر جل', 20.00, 0, 20.00, 1, 20.00),
  (6, 14, 'Hyaluronic Dew Serum', 'سيروم الهيالورونيك', 23.00, 0, 23.00, 1, 23.00),
  (7, 24, 'Volume Noir Mascara', 'ماسكارا نوار للكثافة', 18.50, 0, 18.50, 2, 37.00),
  (7, 27, 'Bright Touch Concealer', 'كونسيلر برايت تاتش', 15.50, 0, 15.50, 1, 15.50),
  (8, 9, 'Dead Sea Mud Mask', 'ماسك طين البحر الميت', 19.00, 25, 14.25, 2, 28.50),
  (8, 16, 'Niacinamide Clarity Serum', 'سيروم النياسيناميد', 21.50, 0, 21.50, 1, 21.50),
  (8, 15, 'Vitamin C Glow Serum', 'سيروم فيتامين سي للإشراقة', 28.00, 15, 23.80, 1, 23.80)
ON DUPLICATE KEY UPDATE order_id = order_items.order_id;

INSERT INTO reviews
  (product_id, user_id, rating, comment, comment_ar, created_at)
VALUES
  (1, 2, 5, 'Takes off my mascara without rubbing and my skin feels soft afterwards.', 'يزيل الماسكارا دون فرك وبشرتي ناعمة بعده.', NOW() - INTERVAL 38 DAY),
  (2, 4, 4, 'Light foam, nice smell. I use it in the mornings.', 'رغوة خفيفة ورائحة لطيفة. أستخدمه في الصباح.', NOW() - INTERVAL 44 DAY),
  (3, 1, 5, 'Fresh and gentle. I keep it in the fridge in summer.', 'منعش ولطيف. أحتفظ به في الثلاجة صيفاً.', NOW() - INTERVAL 30 DAY),
  (3, 4, 4, 'Lovely scent, the bottle lasts a long time.', 'رائحة جميلة والعبوة تدوم طويلاً.', NOW() - INTERVAL 18 DAY),
  (4, 6, 4, 'My nose looks less shiny by noon.', 'أنفي أقل لمعاناً عند الظهر.', NOW() - INTERVAL 26 DAY),
  (5, 6, 5, 'Two drops are enough for my whole face.', 'قطرتان تكفيان لوجهي كله.', NOW() - INTERVAL 7 DAY),
  (6, 3, 4, 'A little heavy for daytime but great before bed.', 'ثقيل قليلاً للنهار لكنه رائع قبل النوم.', NOW() - INTERVAL 22 DAY),
  (7, 5, 5, 'The only cream that keeps my cheeks comfortable in winter.', 'الكريم الوحيد الذي يريح خدي في الشتاء.', NOW() - INTERVAL 19 DAY),
  (8, 2, 4, 'Absorbs fast and works under foundation.', 'يمتص بسرعة ويناسب كريم الأساس.', NOW() - INTERVAL 17 DAY),
  (9, 1, 5, 'My skin is so smooth after rinsing. Ten minutes is plenty.', 'بشرتي ناعمة جداً بعد الشطف. عشر دقائق تكفي.', NOW() - INTERVAL 35 DAY),
  (9, 3, 4, 'Works well on my forehead and nose.', 'ممتاز على الجبهة والأنف.', NOW() - INTERVAL 2 DAY),
  (10, 5, 4, 'Blend it well and it disappears.', 'وزعيه جيداً وسيختفي أثره.', NOW() - INTERVAL 16 DAY),
  (11, 6, 4, 'Simple and does the job.', 'بسيط ويؤدي الغرض.', NOW() - INTERVAL 28 DAY),
  (12, 4, 5, 'No sting at all, which is rare for me.', 'لا وخز إطلاقاً، وهذا نادر بالنسبة لي.', NOW() - INTERVAL 25 DAY),
  (13, 2, 4, 'I layer it twice before my serum.', 'أضع منه طبقتين قبل السيروم.', NOW() - INTERVAL 24 DAY),
  (14, 1, 5, 'Best on damp skin. My makeup sits better too.', 'الأفضل على بشرة رطبة. حتى مكياجي أصبح أجمل.', NOW() - INTERVAL 34 DAY),
  (14, 4, 5, 'I am on my second bottle.', 'هذه عبوتي الثانية.', NOW() - INTERVAL 14 DAY),
  (14, 6, 4, 'Good hydration, a bit sticky if you use too much.', 'ترطيب جيد، يصبح لزجاً قليلاً إذا أكثرت منه.', NOW() - INTERVAL 5 DAY),
  (15, 3, 5, 'My skin looks brighter in the morning.', 'بشرتي تبدو أكثر إشراقاً في الصباح.', NOW() - INTERVAL 11 DAY),
  (16, 3, 4, 'Helped with shine after a few weeks.', 'ساعد على تقليل اللمعان بعد بضعة أسابيع.', NOW() - INTERVAL 1 DAY),
  (17, 6, 5, 'Feels like nothing on the skin. Perfect for summer.', 'لا أشعر به على بشرتي. مثالي للصيف.', NOW() - INTERVAL 4 DAY),
  (18, 5, 5, 'Calm and comfortable from the first day.', 'راحة وهدوء من اليوم الأول.', NOW() - INTERVAL 6 DAY),
  (19, 1, 4, 'I use it on Sundays and wake up with soft skin.', 'أستخدمه أيام الأحد وأستيقظ ببشرة ناعمة.', NOW() - INTERVAL 5 DAY),
  (20, 3, 5, 'No white cast on me.', 'لا يترك أثراً أبيض على بشرتي.', NOW() - INTERVAL 3 DAY),
  (21, 2, 5, 'The perfect everyday colour.', 'اللون المثالي لكل يوم.', NOW() - INTERVAL 29 DAY),
  (21, 5, 4, 'Creamy and comfortable. I reapply after lunch.', 'كريمي ومريح. أعيد وضعه بعد الغداء.', NOW() - INTERVAL 12 DAY),
  (22, 1, 4, 'Beautiful deep shade for evenings.', 'لون عميق جميل للمساء.', NOW() - INTERVAL 13 DAY),
  (23, 6, 4, 'Holds the curl on my straight lashes.', 'يحافظ على تقويس رموشي المستقيمة.', NOW() - INTERVAL 20 DAY),
  (24, 2, 5, 'Two coats and I am done. No clumps.', 'طبقتان وانتهيت. دون تكتل.', NOW() - INTERVAL 27 DAY),
  (24, 1, 4, 'Very black, very full. Remove it with an oil cleanser.', 'أسود جداً وكثيف. أزيليه بمنظف زيتي.', NOW() - INTERVAL 3 DAY),
  (25, 5, 5, 'Looks like my own skin, only better.', 'يبدو كبشرتي تماماً لكن أجمل.', NOW() - INTERVAL 10 DAY),
  (26, 4, 4, 'Stays matte until evening.', 'يبقى مطفياً حتى المساء.', NOW() - INTERVAL 15 DAY),
  (27, 1, 4, 'Covers well without looking dry.', 'يغطي جيداً دون أن يبدو جافاً.', NOW() - INTERVAL 3 DAY),
  (28, 2, 5, 'The softest pink. A light hand is enough.', 'أنعم لون وردي. لمسة خفيفة تكفي.', NOW() - INTERVAL 28 DAY),
  (29, 4, 4, 'I use it on lips and cheeks when I am in a hurry.', 'أستخدمه للشفاه والخدود عندما أكون مستعجلة.', NOW() - INTERVAL 4 DAY),
  (30, 5, 5, 'Every shade is wearable. I take only this when I travel.', 'كل الدرجات عملية. لا آخذ غيرها في السفر.', NOW() - INTERVAL 1 DAY)
ON DUPLICATE KEY UPDATE product_id = reviews.product_id;
