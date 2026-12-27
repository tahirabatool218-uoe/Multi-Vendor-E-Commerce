# Multi-Vendor E-Commerce Marketplace

A full-stack marketplace in which independent sellers manage their own stores and products, customers order from several sellers in a single checkout, and administrators oversee the platform. It is built with React, TypeScript, Node.js, Express and MongoDB.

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
├── .gitignore
├── backend/
│   ├── scripts/          Seeding and maintenance scripts
│   ├── src/
│   │   ├── config/       Database and Cloudinary setup
│   │   ├── controllers/  Request handlers
│   │   ├── middleware/   Authentication, roles, uploads and transactions
│   │   ├── models/       Mongoose models
│   │   ├── routes/       Express API routes
│   │   ├── services/     Safepay and payment settlement
│   │   ├── types/
│   │   └── utils/
│   ├── tests/            API and webhook tests
│   ├── .env.example
│   ├── package.json
│   └── server.ts
├── frontend/
│   ├── public/           Static assets
│   ├── src/
│   │   ├── assets/
│   │   ├── components/   Shared UI, shopping, seller and admin components
│   │   ├── context/      Authentication, cart, theme and toast state
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/     API client functions
│   │   ├── styles/
│   │   └── utils/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.ts
├── qa/                   Browser QA script, report and screenshots
├── package.json          Commands for the whole project
└── README.md
```

The tree shows the source and configuration directories; generated `node_modules/` and `dist/` folders and local `.env` files are not included.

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

The production frontend is written to `frontend/dist/` and must be served by a static host that returns `index.html` for unknown paths. It can be previewed with `npm run preview` in `frontend/`.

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

The browser script `qa/browser_qa.py` needs Python with Playwright, a local MongoDB and both production builds served locally. It deletes the `qa_test` database. Its recorded results are in [qa/REPORT.md](qa/REPORT.md).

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
- Rate limiting, security headers and restricted CORS.
- Splitting the frontend bundle by route.
- TypeScript linting and automated frontend tests.
