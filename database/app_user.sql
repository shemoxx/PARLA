-- Creates the MySQL user that the website runs as, with only the rights it
-- needs. It can read the catalogue but cannot change the schema, drop tables,
-- delete orders, or touch any other database.
--
-- "npm run setup" runs this for you with a random password. To run it by hand,
-- replace __APP_PASSWORD__ (it appears twice) and put the same
-- password in backend/.env:
--   mysql -u root -p < database/app_user.sql
--
-- The website and MySQL are expected to run on the same machine. If they do
-- not, replace 'localhost' with the web server's private address. Never use '%'.

CREATE USER IF NOT EXISTS 'parla_app'@'localhost' IDENTIFIED BY '__APP_PASSWORD__';
ALTER USER 'parla_app'@'localhost' IDENTIFIED BY '__APP_PASSWORD__';

GRANT SELECT ON parla_db.* TO 'parla_app'@'localhost';

GRANT INSERT, UPDATE         ON parla_db.users                   TO 'parla_app'@'localhost';
GRANT INSERT, UPDATE, DELETE ON parla_db.sessions                TO 'parla_app'@'localhost';
GRANT INSERT, UPDATE         ON parla_db.products                TO 'parla_app'@'localhost';
GRANT INSERT, UPDATE, DELETE ON parla_db.product_discounts       TO 'parla_app'@'localhost';
GRANT INSERT, UPDATE         ON parla_db.carts                   TO 'parla_app'@'localhost';
GRANT INSERT, UPDATE, DELETE ON parla_db.cart_items              TO 'parla_app'@'localhost';
GRANT INSERT, DELETE         ON parla_db.wishlist_items          TO 'parla_app'@'localhost';
GRANT INSERT, UPDATE         ON parla_db.orders                  TO 'parla_app'@'localhost';
GRANT INSERT                 ON parla_db.order_items             TO 'parla_app'@'localhost';
GRANT INSERT, UPDATE, DELETE ON parla_db.reviews                 TO 'parla_app'@'localhost';
GRANT INSERT                 ON parla_db.skin_assessments        TO 'parla_app'@'localhost';
GRANT INSERT                 ON parla_db.skin_assessment_answers TO 'parla_app'@'localhost';
GRANT INSERT                 ON parla_db.newsletter_subscribers  TO 'parla_app'@'localhost';
