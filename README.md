# Multi-Vendor E-Commerce Marketplace

A full-stack marketplace in which independent sellers manage their own stores and products, customers order from several sellers in a single checkout, and administrators oversee the platform. It is built with React, TypeScript, Node.js, Express and MongoDB.

## Live Demo

[Open the live marketplace](https://multi-vendor-ecommerce-frontend-1edkfyj2t.vercel.app)

## Objectives

- Let several sellers trade through one shared catalogue, cart and checkout.
- Keep each seller's products, orders and earnings separate from those of other sellers.
- Give administrators control over sellers, products, orders, reviews, refunds and payouts.
- Calculate prices, totals, commission and seller balances on the server.

## Main Features

| Area | Features |
|---|---|
| Shopping | Search, category, price and in-stock filters, sorting, discounts, ratings, light and dark themes |
| Cart and checkout | Multi-seller cart, saved addresses, per-seller shipping fee, Cash on Delivery or Safepay |
| Orders | Order history, status tracking, cancellation of pending unpaid orders, per-seller fulfilment |
| Reviews and refunds | Reviews for delivered purchases, refund requests with status history, in-app notifications |
| Seller tools | Store profile, product and stock management, orders, analytics, earnings and payout requests |
| Administration | Dashboard, products, categories, orders, customers, sellers, reviews, refunds, commission and payouts |

## User Roles and Permissions

The database stores two roles, `user` and `admin`. A seller is a `user` whose seller application has been approved.

| Role | Permissions |
|---|---|
| Visitor | Browse published products and reviews, register and sign in |
| Customer | Manage cart, orders, profile, password, addresses, reviews and refund requests, and apply to sell |
| Seller | Everything a customer can do, plus manage own store, products, order parcels, analytics and payouts |
| Administrator | Manage the whole marketplace. The interface directs administrators to the admin area instead of the customer account pages |

Seller applications are `pending`, `approved`, `rejected` or `suspended`. Products of rejected and suspended sellers are hidden from customers.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite 8, React Router 7, Axios, plain CSS |
| Backend | Node.js, Express 5, TypeScript |
| Database | MongoDB with Mongoose 9 |
| Authentication | JSON Web Tokens, bcryptjs |
| Image uploads | Multer, Cloudinary |
| Online payments | Safepay hosted checkout and webhooks |

## Database

| Collection model | Purpose |
|---|---|
| `User` | Accounts, role, seller status, store profile and addresses |
| `Product` | Details, owner, list price, discount, sale price, stock and rating summary |
| `Category` | Product categories |
| `Cart` | One cart per customer |
| `Order` | Items, per-seller parcels, payment state and status history |
| `Payment` | Safepay tracker, amount, currency and status |
| `Review` | Rating, comment and moderation status |
| `Refund` | Refunded items, amount, status history and transfer reference |
| `Commission`, `Payout`, `PayoutAccount`, `Settings` | Seller earnings, payout requests, payout account details and commission settings |

Product and order prices are stored as decimal amounts. Payment, commission and payout amounts are stored as integers in paisa.

## Project Structure

```text
multi-vendor-ecommerce/
├── backend/
│   ├── scripts/          Seeding and maintenance scripts
│   ├── src/
│   │   ├── config/       Database and Cloudinary setup
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/     Safepay and payment settlement
│   │   ├── types/
│   │   └── utils/
│   ├── tests/            API and webhook tests
│   ├── .env.example
│   └── server.ts
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── lib/          TanStack Query client and catalog keys
│   │   ├── pages/
│   │   ├── services/     API client functions
│   │   ├── styles/
│   │   └── utils/
│   ├── .env.example
│   ├── tests/            Frontend unit tests
│   ├── README.md
│   └── vercel.json       Static asset and HTML cache headers
├── docs/                 Project documentation
├── qa/                   Browser QA script and report
├── package.json          Commands for the whole project
└── README.md
```

## Requirements

- Node.js 20.19 or later in the 20 series, or 22.12 or later, with npm.
- MongoDB, either MongoDB Atlas or a local replica set. Transactions require a replica set. On a standalone server the application runs without them.
- A Cloudinary account for image uploads (optional).
- Safepay sandbox keys for online payment (optional; without them only Cash on Delivery is offered).

## Local Setup

1. Clone the repository.

   ```bash
   git clone https://github.com/tahirabatool218-uoe/Multi-Vendor-E-Commerce.git
   cd Multi-Vendor-E-Commerce
   ```

2. Install the root, backend and frontend dependencies.

   ```bash
   npm run install:all
   ```

3. Create the environment files.

   ```bash
   # macOS / Linux
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```

   ```powershell
   # Windows PowerShell
   Copy-Item backend\.env.example backend\.env
   Copy-Item frontend\.env.example frontend\.env
   ```

4. In `backend/.env`, set `MONGO_URI` and `JWT_SECRET`. A secret can be generated with:

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

5. Start both applications.

   ```bash
   npm run dev
   ```

   The frontend runs at `http://localhost:5173` and the API at `http://localhost:5000`.

### First administrator

Registration always creates a normal user. Register an account, then run the following in the MongoDB shell against your database, and sign in again:

```javascript
db.users.updateOne({ email: "you@example.com" }, { $set: { role: "admin" } })
```

### Sample data (optional)

Run these from `backend/`. They write to the database in `MONGO_URI`.

| Command | Effect |
|---|---|
| `npx tsx scripts/seedCatalog.ts` | Adds or resets 8 sample products. Requires an approved seller or an administrator |
| `npx tsx scripts/addMoreProducts.ts` | Adds 16 more products. Requires `PRODUCT_OWNER_EMAIL` |
| `npx tsx scripts/updateProductImages.ts` | Replaces the images of the sample products, matched by name and category |
| `npx tsx scripts/checkPayment.ts <order id>` | Shows the payment records of an order without changing them |

## Environment Variables

### Backend (`backend/.env`)

| Variable | Required | Purpose |
|---|---|---|
| `MONGO_URI` | Yes | MongoDB connection string |
| `JWT_SECRET` | Yes | Secret used to sign tokens |
| `JWT_EXPIRES_IN` | No | Token lifetime, default `7d` |
| `PORT` | No | API port, default `5000` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | For uploads | Cloudinary credentials |
| `SHIPPING_FEE_PER_SELLER` | No | Flat shipping fee for each seller in an order |
| `FREE_SHIPPING_THRESHOLD` | No | Seller subtotal from which shipping is free |
| `SAFEPAY_ENVIRONMENT` | No | `sandbox` (default) or `production` |
| `SAFEPAY_API_KEY`, `SAFEPAY_SECRET_KEY` | For Safepay | Safepay keys |
| `SAFEPAY_WEBHOOK_SECRET` | For webhooks | Shared secret of the webhook endpoint |
| `SAFEPAY_CURRENCY` | No | Default `PKR` |
| `CLIENT_URL` | No | Frontend address Safepay returns to; must use HTTPS in production |
| `PRODUCT_OWNER_EMAIL` | No | Used only by `addMoreProducts.ts` |

### Frontend (`frontend/.env`)

| Variable | Purpose | Default |
|---|---|---|
| `VITE_API_BASE_URL` | API address, including `/api` | `http://localhost:5000/api` |
| `VITE_APP_NAME` | Name shown in the interface | `Shopfront` |
| `VITE_CURRENCY` | Currency code for product prices | `PKR` |

Every `VITE_` value is visible in the browser, so it must not contain secrets.

## Commands

| Command (project root) | Description |
|---|---|
| `npm run install:all` | Install all dependencies |
| `npm run dev` | Run backend and frontend together |
| `npm run dev:backend` | Run the backend only |
| `npm run dev:frontend` | Run the frontend only |
| `npm run typecheck` | Type-check both applications |
| `npm run build` | Build both applications |
| `npm start` | Start the built backend |

The production frontend is written to `frontend/dist/` and must be served by a static host that returns `index.html` for application routes. It can be previewed with `npm run preview` in `frontend/`. For Vercel, set the project Root Directory to `frontend`; the checked-in `frontend/vercel.json` configures static response headers.

## Deployment Configuration

For the frontend Vercel project:

1. Set the project Root Directory to `frontend` so Vercel reads `frontend/package.json` and `frontend/vercel.json`.
2. Use the Vite build (`npm run build`) and its `dist` output directory.
3. Set `VITE_API_BASE_URL` to the deployed backend URL ending in `/api`, then redeploy. Vite embeds `VITE_` variables in the browser bundle; do not put secrets in them.
4. Configure the backend separately with its required `MONGO_URI` and `JWT_SECRET`, plus any optional Cloudinary, Safepay and `CLIENT_URL` settings. The backend must be publicly reachable by the deployed frontend.

The Vercel configuration rewrites frontend application routes to `index.html` for React Router deep links, but excludes `/assets/` so a missing asset is not served as HTML. It does not configure a backend host, production secrets, or the Vercel dashboard's Root Directory. Confirm the final response headers and deep-link behavior on the actual deployment after configuring these settings.

## API Overview

All paths below start with `/api`. Protected requests send `Authorization: Bearer <token>`. Errors are returned as JSON with a `message` field.

Access: P = public, U = signed-in user, S = approved seller, A = administrator.

### Accounts

| Method and path | Access | Purpose |
|---|---|---|
| `POST /auth/register`, `POST /auth/login` | P | Create an account or sign in |
| `GET`, `PUT /users/me` | U | Read or update profile |
| `PUT /users/me/password` | U | Change password |
| `POST /users/me/addresses` | U | Add an address |
| `PUT`, `DELETE /users/me/addresses/:addressId` | U | Update or remove an address |

### Catalogue, cart and orders

| Method and path | Access | Purpose |
|---|---|---|
| `GET /products`, `GET /products/:id` | P | List or view products |
| `POST /products`, `PUT`, `DELETE /products/:id` | S, A | Manage products (sellers: own only) |
| `POST /upload/product-image` | S, A | Upload a JPG, PNG or WEBP image, up to 5 MB |
| `GET /categories` | P | List categories |
| `POST /categories`, `PUT`, `DELETE /categories/:id` | A | Manage categories |
| `GET`, `POST`, `DELETE /cart` | U | View, add to or clear the cart |
| `PUT`, `DELETE /cart/:productId` | U | Change or remove an item |
| `POST /orders` | U | Place an order |
| `GET /orders/my-orders` | U | Own orders |
| `GET /orders/:id` | U, A | Order details (owner or administrator) |
| `POST /orders/:id/cancel` | U | Cancel an eligible order |
| `GET /orders`, `PUT /orders/:id/status`, `DELETE /orders/:id` | A | Manage orders |

### Payments, reviews and refunds

| Method and path | Access | Purpose |
|---|---|---|
| `GET /payments/config` | P | Whether Safepay is enabled |
| `POST /payments/safepay/orders/:id/session` | U | Start hosted checkout |
| `POST /payments/safepay/orders/:id/verify` | U | Check payment status with Safepay |
| `POST /payments/safepay/webhook` | Signed | Safepay notifications |
| `GET /reviews/product/:id` | P | Published reviews |
| `GET /reviews/product/:id/me`, `POST /reviews/product/:id` | U | Check eligibility or write a review |
| `GET /reviews/mine`, `PUT`, `DELETE /reviews/:id` | U | Manage own reviews |
| `GET /refunds`, `POST /refunds` | U | List or request refunds |
| `GET /refunds/eligible`, `GET /refunds/notifications` | U | Eligible orders and notifications |
| `GET /refunds/admin`, `GET /refunds/admin/stats`, `PATCH /refunds/admin/:id` | A | Manage refunds |

### Seller, finance and administration

| Method and path | Access | Purpose |
|---|---|---|
| `GET /seller/me`, `POST /seller/apply` | U | Seller status and application |
| `PUT /seller/profile` | S | Update store |
| `GET /seller/products`, `/seller/reviews`, `/seller/stats`, `/seller/analytics` | S | Own products, reviews and figures |
| `GET /seller/orders`, `GET`, `PATCH /seller/orders/:id` | S | Own order parcels |
| `GET /finance/me`, `PUT /finance/account`, `POST /finance/payouts` | S | Earnings, payout account and requests |
| `GET /finance/admin`, `GET /finance/admin/commissions` | A | Finance overview |
| `PUT /finance/admin/settings`, `PUT /finance/admin/sellers/:id/rate` | A | Commission and payout settings |
| `POST /finance/admin/commissions/:order/:seller/confirm-cash` | A | Confirm cash received |
| `PATCH /finance/admin/payouts/:id` | A | Progress a payout |
| `GET /admin/stats`, `/admin/products`, `/admin/orders`, `/admin/orders/:id` | A | Dashboard and lists |
| `GET /admin/customers`, `/admin/customers/:id` | A | Customers |
| `GET /admin/sellers`, `GET`, `PATCH /admin/sellers/:id` | A | Sellers and their status |
| `GET /admin/reviews`, `PATCH`, `DELETE /admin/reviews/:id` | A | Moderate reviews |

## Authentication and Authorization

- Passwords are hashed with bcryptjs.
- Registration and login return a JWT containing the user ID and role. The frontend keeps it in `localStorage`.
- The API checks the token and that the account still exists.
- Seller status is read from the database on each seller request, so a suspension takes effect immediately.
- Sellers receive only their own products, order lines and finance records.

## Marketplace Behaviour

### Checkout

The server takes prices from the database, applies discounts and per-seller shipping, reserves stock and records each seller's share of the order. A key sent with the request prevents the same checkout from creating two orders.

### Safepay

The server creates a hosted checkout session and marks an order paid only after Safepay confirms the tracker, amount and currency. Webhook requests must be signed, and repeated events are handled safely. All money is collected in the marketplace's merchant account.

### Reviews

A customer can write one review per product after it has been delivered, and cannot review their own product. Reviews are published immediately. An administrator can hide or delete them.

### Refunds

Refunds can be requested for delivered orders and for paid Safepay orders that were cancelled. The application records each stage; an administrator sends the money outside the application and enters the reference.

### Commission and payouts

The default commission is 10% and the default clearance period is 7 days. An administrator can change both and set a rate for an individual seller. Cash on Delivery earnings are released only after cash is confirmed. Sellers request payouts, and an administrator transfers the money outside the application and records it.

## Testing

The API tests use a real MongoDB server and a local stand-in for Safepay. They require a replica set and a disposable database whose name contains `test`. **That database is deleted by the tests.**

Build the backend first, because the tests run the compiled files:

```bash
cd backend
npm run build
TEST_MONGO_URI="mongodb://127.0.0.1:27017/shop_test?replicaSet=rs0" npm run test:api
```

In Windows PowerShell:

```powershell
$env:TEST_MONGO_URI="mongodb://127.0.0.1:27017/shop_test?replicaSet=rs0"
npm run test:api
```

The tests use ports 5055 to 5059 and 5077 to 5079. Optional settings in `backend/.env` are also read by the server under test, so remove custom values if results differ.

`npm run lint` in `frontend/` currently checks JavaScript files only. TypeScript sources are checked by `npm run typecheck`.

`npm test` in `frontend/` runs the image URL tests (Node 22.18 or newer). `qa/cache_qa.py` checks image and caching behavior; its setup is described at the top of the file.

The browser script `qa/browser_qa.py` needs Python with Playwright, a local MongoDB and both production builds served locally. It deletes the `qa_test` database. Its recorded results are in [qa/REPORT.md](qa/REPORT.md).

## Caching and Performance

### Implemented HTTP API caching

Express's default ETag support is enabled. The server adds an ETag to JSON responses; it does not calculate ETags in application code. Public catalogue reads use `publicRevalidate`, which overrides the API-wide `no-store` policy only for successful, unauthenticated responses and adds `Vary: Authorization`.

| Endpoint | Response policy |
| --- | --- |
| `GET /api/products`, `GET /api/products/:id`, `GET /api/categories`, `GET /api/reviews/product/:id` without `Authorization`, success | `Cache-Control: public, no-cache`; `Vary: Authorization`; ETag from Express |
| Those reads with an `Authorization` header, or any error response | `Cache-Control: no-store` |
| Other `/api` responses | `Cache-Control: no-store` |

The listed public-read routes set `Vary: Authorization` for both authenticated and unauthenticated requests. Express may also emit ETags on other JSON responses, but their `no-store` policy means clients must not store or reuse them.

`no-cache` permits a browser or intermediary to retain a response, but requires revalidation before reuse. A conditional request can send `If-None-Match: "<etag>"`. If the representation is unchanged, Express replies `304 Not Modified` without the JSON body; if it changed, the server replies `200 OK` with the current body and ETag. The API still runs the handler and reads current data when revalidating; this saves response-body transfer, not database work. There is no freshness `max-age` on API responses, so changes are checked at the next request. Public frontend catalogue reads use a separate Axios client that does not attach the user's token.

### Implemented TanStack Query caching

Only the public product list, product details and category-name list use the shared in-memory `QueryClient`. Query keys are grouped beneath `catalog`: `catalog/products`, `catalog/product/:id` and `catalog/categories`. The cache is not persisted between browser sessions.

| Query data | `staleTime` | `gcTime` | Behavior |
| --- | --- | --- | --- |
| Product list | 20 seconds (default) | 10 minutes | Shared between consumers; cached data remains visible during refresh |
| Product details | 0 (explicit) | 10 minutes | Cached data can render immediately, then revalidates on each visit |
| Category names | 5 minutes (explicit) | 10 minutes | Shared by category filters and product forms |

Queries refetch on window focus and network reconnect; automatic retries are disabled. TanStack Query deduplicates concurrent observers using the same query key. Query functions pass its `AbortSignal` through Axios, allowing canceled queries to abort the request.

The shared authenticated API client's response interceptor invalidates catalogue queries after successful or failed non-GET requests to product, category, order, payment, refund, review, admin or seller paths. It removes inactive catalogue entries and cancels then refetches active ones. A failed cart write also invalidates catalogue data because it can indicate stale stock; successful cart writes do not. Mutations made outside this client or by another user are not pushed to the browser; they are seen on the next HTTP revalidation, query refetch, or visit. Cart, order, payment, refund, finance, account and admin records are not stored in TanStack Query.

### Implemented image delivery

`frontend/src/utils/images.ts` builds responsive delivery URLs for supported public Cloudinary and Unsplash images. Product-image components provide `srcSet` and `sizes`; the browser chooses a candidate based on rendered width and pixel density. The stored image URL and uploaded original are not modified.

| Variant | Typical use | Candidate widths | Quality |
| --- | --- | --- | --- |
| `thumb` | Cart, order, seller/admin rows and logos | 96, 192, 288 px | `q_auto` |
| `card` | Catalogue cards and admin details | 240, 360, 480, 720 px | `q_auto` |
| `hero` | Home showcase | 360, 560, 800, 1080 px | `q_auto` |
| `detail` | Product detail photo | 480, 800, 1200, 1600 px | `q_auto:best` |

Cloudinary URLs use `f_auto`, the variant quality, and `c_limit,w_…`; Unsplash URLs use `auto=format`, width and quality query parameters. Signed/private Cloudinary URLs, Unsplash URLs whose existing height parameter implies a crop, and unsupported hosts are left unchanged. A failed transformed image falls back to its stored URL once, then to a placeholder. Images use asynchronous decoding and intrinsic dimensions. Catalogue images are lazy by default, with the first four listing cards eager; showcase tiles are eager and the first has high fetch priority. The product detail image has high priority.

Uploads use a truncated SHA-256 content digest as Cloudinary `public_id` and set `overwrite: false`. Identical file content therefore maps to the same requested asset ID, and the upload does not overwrite an existing asset. The controller does not perform a separate lookup/recovery if Cloudinary rejects a duplicate upload. Actual duplicate-upload behavior and delivery transformations must be checked against the deployed account; automated tests use a local stand-in, not Cloudinary.

### Implemented Vercel static-asset headers

The frontend Vite build emits content-hashed files under `frontend/dist/assets/`. `frontend/vercel.json` applies long-lived immutable caching only to that asset path and `no-cache` to non-asset paths, including the app HTML and SPA routes:

| Request path | `Cache-Control` configured |
| --- | --- |
| `/assets/*` | `public, max-age=31536000, immutable` |
| All other frontend paths, including `/` and application routes | `no-cache` |

The tracked `frontend/vercel.json` uses these rules (shown here in shortened form):

```json
{
   "rewrites": [
      { "source": "/((?!assets/).*)", "destination": "/index.html" }
   ],
   "headers": [
      {
         "source": "/assets/(.*)",
         "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }]
      },
      {
         "source": "/((?!assets/).*)",
         "headers": [{ "key": "Cache-Control", "value": "no-cache" }]
      }
   ]
}
```

Hashed filenames can be cached for a year because changed content receives a new URL. Revalidating HTML lets browsers discover the newest asset references after deployment. This configuration applies when the Vercel project Root Directory is `frontend`. The JSON parses locally. A Vercel CLI build was attempted but could not complete in this Windows environment because of a symlink permission error; deployed response headers have not been verified against the live Vercel project.

### Remaining caching and performance limitations

- API ETags reduce repeated response bodies only; API work and database reads still run for conditional requests.
- Product-list `staleTime` is 20 seconds; it can remain displayed during a background refresh. Checkout and order placement still rely on server-side price and stock checks.
- No Redis/server-side shared cache, API pagination, or live update channel is implemented. Redis is not required by the current design.
- Cloudinary and Unsplash CDN behavior, transformed-image delivery, upload deduplication on the real account, and the configured Vercel response headers have not been production-verified.
- In the existing local browser QA run, all 12 sample card images were requested before scrolling because the browser's lazy-load threshold reached them; lazy loading is configured, but that run did not demonstrate reduced image requests.
- Static assets outside `/assets/` are served with `no-cache` under the current Vercel rule. Consider long-lived caching for any future content-hashed static directories only after adding an explicit matching rule.

The repository's previous local QA record (27 December 2026) reports 17/17 checks in `qa/cache_qa.py` and 10/10 workflow steps in `qa/browser_qa.py`. Those runs used local test services and do not verify the deployed Vercel headers or real image-CDN behavior. They were not reproduced during this documentation audit.

## Security and Configuration Notes

- Never commit `.env` files. Replace any credential that has been shared.
- Before public deployment: use HTTPS, set `NODE_ENV=production`, restrict CORS (all origins are currently allowed), and add rate limiting and security headers.
- The registration API does not enforce a minimum password length; the check is in the frontend.
- Some error responses include internal error text.
- Payout account numbers are masked for sellers but are not encrypted in the database.

## Limitations

- Safepay payments are not split between sellers automatically.
- Refunds and seller payouts are manual transfers recorded in the application.
- Unpaid Safepay orders do not expire automatically.
- Successful Cloudinary upload and live Safepay payment are not covered by the automated tests.
- Testing on Safari, Firefox and physical devices has not been carried out.

## Future Improvements

- Server-side pagination for the public product catalogue.
- A shared server cache such as Redis, if scale requires it.
- Rate limiting, security headers and restricted CORS.
- Splitting the frontend bundle by route.
- TypeScript linting and automated frontend tests.
