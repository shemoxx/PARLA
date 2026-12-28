# PARLA QA report

Tested on 27 December 2026 with Node.js 22.24, MySQL 8.0.46 and Google Chrome on
Linux. The final round was run on a fresh copy of the project: `npm install`,
`npm run setup`, `npm start`, with an empty MySQL server.

## Summary of the final round

| Test | Result |
|---|---|
| Automated backend, database and security tests (`npm test`) | 33 of 33 passed |
| Complete customer journeys in a real browser: English at 1366 and 820 px, Arabic at 1440 and 390 px | 4 of 4 finished, 240 checks, 0 failed |
| Store management journey in the browser | Finished |
| Layout check of 19 page addresses at 9 widths (320 to 1920 px) in both languages | 342 page views: no horizontal scrolling, cut-off text, broken pictures or untranslated text |
| Accessibility rules (axe, WCAG 2.1 A and AA) on 14 page states, 2 sizes, 2 languages | No violations |
| Browser console | No errors or warnings from the site |
| Translation check | English and Arabic have the same entries; none missing |

## What the customer journey covers

Homepage, all six navigation links, live search and search results, filters
alone and combined, price range, sorting, Back button, pages of results, product
page, being sent to log in as a guest and coming back afterwards, registration
with wrong and right values, switching language in a half-filled form, wrong and
right login, adding to the cart, quantity limits, sold-out products, wishlist,
moving to the cart, changing and removing cart lines, checkout with missing and
complete details, order confirmation, order history after reload, skin
assessment with Back and with exclusive answers, saving it while logged in and as
a guest who logs in later, writing and deleting a review, changing the profile,
newsletter, logout.

The management journey covers adding a product with a picture, rejecting a fake
picture, buying that product, changing the order status, cancelling (stock
returns) and hiding the product.

## Problems found and fixed

| Problem | Cause | Fix |
|---|---|---|
| Setup could not log in to MySQL 8 | The MySQL driver no longer accepts the server's login key without TLS | Accepted for connections on the same machine only |
| A session package had a known serious flaw | It includes an old MySQL driver | Replaced by a small session store in `backend/security/sessionStore.js` |
| A missing picture produced "store unavailable" | File errors were counted as database errors | Missing files now give 404 |
| Arabic search did not find أساس when typing اساس | MySQL treats the two letters as different | Letter variants are unified in the view and in the search |
| Product picture sat too low and covered the next heading on large screens | Two CSS rules in the wrong order | Order corrected |
| Headline or text touched the products in the homepage picture at about 768, 1024 and 1920 px | Text was too wide for the free space | New sizes and a separate layout below 900 px |
| Empty gap above each product in the mobile cart | Grid rows not set | Rows set explicitly |
| The heart button stood alone on its own line on phones | Not enough width | New button order on small screens |
| Beauty Tips text could cover the Start button if the picture failed to load | Picture height depended on the row | Fixed proportions |
| The page jumped while products were loading (layout shift 0.43) | The footer appeared first and was pushed down | Space is reserved while loading; now 0.00 to 0.03 |
| The same product appeared twice on the homepage | Rows were chosen independently | Each product is shown once |
| Latin commas and digit-only dates in Arabic | Fixed punctuation and short date format | Arabic comma and month names |
| The page for a missing product had no main heading | Wrong heading level | Corrected |
| Setup with `sudo` left an unreadable `.env` | The file belonged to root | It is handed back to the user |

One automated test expected nine offers where the data has eight. The test was
wrong and was corrected.

After these fixes the affected tests and then the whole set were run again.

## Usability review

- Filters show only choices that lead to products, with the number of results.
- Errors stand under their field and say what to do.
- Actions that need an account explain why, and return the visitor to the same page.
- If a price or stock changes during checkout, the customer sees the new summary
  before ordering.
- Loading, empty and failed states each have their own message, with a next step.

## Speed (local machine)

| Page | Requests | Data | Main content visible |
|---|---|---|---|
| Home | 30 | 326 KB | 0.2 s |
| Products | 37 | 298 KB | 0.3 s |
| Product | 29 | 262 KB | 0.2 s |

Real connections will be slower. These figures compare pages, not networks.

## Remaining limits

- Tested in Chrome only. Phones and tablets were simulated in the browser; no
  real iPhone, iPad or Android device, and neither Safari nor Firefox, was used.
- Setup was run on Linux. The Windows and macOS instructions were not tried.
- The project sends no email, so there is no password reset and no order email.
- Text written by customers is shown in the language they used.
- The text printed on the product packaging in the pictures is English.
- Currency is a label: changing it does not convert prices.
- The Arabic wording was not reviewed by an independent native speaker.
