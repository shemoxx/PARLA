-- Removes the demo customers with their orders and reviews.
-- Real customers, orders and products are not touched.
-- Run it once, before a real launch:
--   mysql -u root -p < database/remove_sample_data.sql
USE parla_db;
START TRANSACTION;
DELETE o FROM orders o JOIN users u ON u.id = o.user_id WHERE u.is_sample;
DELETE FROM users WHERE is_sample;
COMMIT;
