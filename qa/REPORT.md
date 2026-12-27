# Browser QA report, 24 Dec 2026

Environment: headless Chromium, production builds, local MongoDB replica set, `browser_qa.py`.

## Passed in the browser
- Buyer: registration, search, discount display, cart, checkout, order history, cancellation.
- Seller: application, login, store profile, product create/edit/discount, order details, Processing update, analytics page loads.
- Admin: login, approve, reject, search and status filter, details drawer, suspend (product leaves storefront), reactivate.
- Horizontal overflow check: buyer, seller and admin main pages at 1280, 768 and 375 px, light and dark.

## Fixed
- Store tab overflowed by 31px at 375px.
- Cart and checkout showed the account name instead of the store name.
- Seller/admin list rows had no padding.
- Seller product actions had no success notification.
- Logo upload failure showed a vague message.

## Not verified
- Successful Cloudinary upload (no API keys here; only the failure path ran).
- A multi-seller order, analytics figures with delivered sales, and security, rollback and stock rules were checked by API tests, not in the browser.
- Publish/unpublish button, Shipped/Delivered buttons and dialogs on mobile were not clicked.
- Visual review covered mobile dark and selected desktop light screenshots, not every size/theme pair. No Safari, Firefox or real device.
