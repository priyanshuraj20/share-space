# ShareSpace — Community Resource Sharing Platform

## 1. Overview

ShareSpace is a full-stack community resource-sharing web application built for college campuses and residential communities. People often purchase items such as scientific calculators, textbooks, tools, and sports equipment that sit unused most of the time, while nearby community members need them temporarily. ShareSpace provides a centralized platform where users can list items they own, discover resources shared by others, request specific borrowing dates, pay a refundable security deposit, and complete verified handovers and returns.

A single unified user account can act as both an Owner (lending items) and a Renter (borrowing items), with a `Borrower | Lender` view switch in the navigation bar and dashboard. All sensitive operations are protected by strict ownership-based authorization (IDOR protection) on the backend.

---

## 2. Key Features

- **Authentication and Ownership Authorization:** User registration and login using `bcrypt` password hashing and short-lived `accessToken` (15m) + `refreshToken` (7d) JWTs stored in `httpOnly` cookies, with automatic silent refresh (`POST /api/auth/refresh`) and cookie-clearing logout (`POST /api/auth/logout`). All mutations enforce strict ownership-based authorization (`ownerId` / `borrowerId` checks) to prevent IDOR.
- **Community Verification and Discovery:** Registration normalizes community names and auto-verifies users (`isCommunityVerified = true`) with `.edu`, `.ac.in`, or `.edu.in` emails or valid invite codes (`PARUL2026`, `CAMPUS2026`, `SHARESPACE2026`). Explore prioritizes same-community items when logged in, provides a "My Community Only" toggle, and supports searching by title/description and filtering by category, condition, and community.
- **Resource Listing and Management:** Owners can create, edit, pause/resume (`AVAILABLE` / `UNAVAILABLE`), and soft-delete (`DELETED`) listings. Each listing tracks condition (`NEW`, `LIKE_NEW`, `GOOD`, `FAIR`), location, sharing instructions, optional `dailyRate` (default `0` for free shares), and refundable `depositAmount` (default `100` INR).
- **Borrowing Requests and Conflict Prevention:** Borrowers submit date-bounded requests (`startDate`, `endDate`). The backend enforces date validation, self-borrowing checks, duplicate `PENDING` checks, overdue borrower blocks, and inclusive date overlap prevention. Approving a request runs inside a PostgreSQL transaction with row-level locking (`SELECT ... FOR UPDATE`) and automatically rejects overlapping `PENDING` requests.
- **Razorpay Test Mode Deposit and Refund:** Approved requests require a refundable deposit (plus any `dailyRate * days`) via Razorpay Checkout. The backend computes the amount, verifies the HMAC-SHA256 payment signature, prevents cross-request replay, ensures idempotent verification, and triggers a deposit refund upon verified return.
- **2-Step Pickup and Return PIN Verification:** Approving generates a 6-digit `handoverPin` (revealed to the borrower only after payment confirmation). The owner verifies this PIN at physical pickup (`CONFIRMED -> BORROWED`). At return, the owner generates a 6-digit `returnPin`, and the borrower enters it to complete the return (`BORROWED -> RETURNED`). Both PINs enforce a maximum of 5 wrong attempts and are cleared after use.
- **Dashboard, Earnings, Messaging, Reviews, and Notifications:** Real-time database counts (including dynamically computed overdue items), owner earnings breakdown from completed/active bookings, participant-only booking chat, one-time 1–5 star ratings after `RETURNED`, listing reports, and in-app notifications.

---

## 3. Technology Stack

**Frontend**
- React 19
- Vite 6
- Tailwind CSS 4 (`@tailwindcss/vite`)
- React Router 7 (`react-router-dom`)
- Axios
- Lucide React

**Backend**
- Node.js
- Express 4
- Zod (request body validation)
- `cors` and `dotenv`

**Database**
- PostgreSQL (Neon)
- Prisma ORM (`prisma` and `@prisma/client`)

**Authentication**
- `bcrypt` (password hashing)
- `jsonwebtoken` and `cookie-parser` (`httpOnly` access and refresh token cookies)

**Payments**
- Razorpay Node SDK (`razorpay`) and Razorpay Checkout (`checkout.js`) in Test Mode

---

## 4. Architecture

```text
React Frontend (Vite + Axios)
      |
      v
Express REST API (/api/*)
      |
      v
Middleware (JWT Auth, Active Account Check, Zod Validation)
      |
      v
Service Layer (Business Rules, PIN Verification, Razorpay HMAC, Transactions)
      |
      v
Prisma ORM
      |
      v
Neon PostgreSQL Database
```

- **React Frontend:** Renders role-aware routes, sends `httpOnly` auth cookies via Axios (`withCredentials: true`) with silent token refresh on `401`, and reads `VITE_API_URL` from environment variables.
- **Express REST API:** Thin route handlers that parse parameters, invoke middleware, and pass validated payloads to services.
- **Middleware:** Verifies `httpOnly` JWT cookies, checks active account status on write routes, and validates UUIDs and request bodies with Zod.
- **Service Layer:** Enforces all business rules, state transitions, PostgreSQL transactions (`$transaction` + `FOR UPDATE`), PIN checks, and Razorpay signature verification.
- **Prisma ORM & PostgreSQL:** Provides typed queries, relational integrity (foreign keys and indexes), and SQL migrations.

---

## 5. Core Application Workflow

The active borrowing lifecycle uses the following `BorrowStatus` enum values from `server/prisma/schema.prisma`:

`PENDING` -> `APPROVED` -> `CONFIRMED` -> `BORROWED` -> `RETURNED`

Alternative terminal transitions:
- `PENDING` -> `REJECTED` (owner rejects or auto-rejected when an overlapping request is approved)
- `PENDING` -> `CANCELLED` (borrower cancels)
- `APPROVED` -> `CANCELLED` (borrower cancels)
- `CONFIRMED` -> `CANCELLED` (borrower cancels; triggers refund of paid deposit)

**Step-by-step flow:**
1. A user discovers an `AVAILABLE` resource on `/explore` and submits a borrow request (`PENDING`).
2. The resource owner approves the request on `/incoming-requests` (`APPROVED`), generating a 6-digit `handoverPin`.
3. The borrower clicks **Pay Deposit & Confirm** on `/my-borrowings` and completes Razorpay Test checkout. After backend signature verification, `paymentStatus` becomes `PAID`, `status` becomes `CONFIRMED`, and the `handoverPin` is revealed to the borrower.
4. At physical pickup, the borrower shares the `handoverPin` and the owner verifies it (`CONFIRMED -> BORROWED`, `borrowedAt` recorded, PIN cleared).
5. When returning the item, the owner generates a 6-digit `returnPin`. The borrower enters it via **Complete Return** (`BORROWED -> RETURNED`, `returnedAt` recorded, PIN cleared, item marked `AVAILABLE`, and deposit refund initiated).
6. After `RETURNED`, the borrower can submit a one-time 1–5 star rating, and both parties can continue messaging on the booking.

---

## 6. Important Business Logic

- **Self-Borrowing Prevention:** A user cannot request their own listing (`resource.ownerId === borrowerId` returns `400`).
- **Date Validation:** `startDate` cannot be in the past (`YYYY-MM-DD` UTC), `endDate` must be strictly after `startDate`, and maximum loan duration is 30 days (`MAX_LOAN_DAYS`).
- **Overlapping Booking Prevention:** New requests and approvals check for inclusive overlap (`existing.startDate <= new.endDate AND existing.endDate >= new.startDate`) against `APPROVED`, `CONFIRMED`, or `BORROWED` bookings (`409` on conflict). Duplicate `PENDING` requests by the same borrower for the same item are also blocked (`409`).
- **Concurrent Approval Protection:** `approveRequest` runs inside `prisma.$transaction` and executes `SELECT id, status FROM resources WHERE id = ... FOR UPDATE` to serialize competing approvals on the same item. Any other overlapping `PENDING` requests are automatically set to `REJECTED`.
- **Ownership Checks (IDOR Protection):** Only the resource owner (`ownerId`) can edit/delete listings, approve/reject, verify pickup PIN, or generate return PIN (`403` otherwise). Only the borrower (`borrowerId`) can pay, cancel, regenerate `handoverPin`, complete return, or submit a review. Only booking participants can read/send messages on a booking.
- **PIN Verification and Attempt Limits:** Both `handoverPin` and `returnPin` allow at most 5 incorrect attempts before locking until regenerated, are cleared (`null`) upon successful verification, and are stripped from responses sent to the non-holding party.
- **Overdue Handling:** Overdue count on the dashboard is computed dynamically (`status = 'BORROWED' AND endDate < todayUtc`). Borrowers with an overdue `BORROWED` item are blocked from creating new borrow requests (`403`).
- **Payment Signature Verification:** Order amounts are calculated strictly on the backend (`depositAmount + dailyRate * days`). `POST /api/payments/verify` checks `borrowerId`, `razorpayOrderId` match (preventing replay), idempotency (`alreadyPaid`), and HMAC-SHA256 signature using `crypto.timingSafeEqual`.

---

## 7. Project Structure

```text
Demand_base/
├── client/                     # React + Vite frontend
│   ├── src/
│   │   ├── components/         # ProtectedRoute, StatusBadge
│   │   ├── context/            # AuthContext
│   │   ├── layouts/            # AppLayout (Navbar, Borrower/Lender switch, Notifications)
│   │   ├── pages/              # Landing, Auth, Dashboard, Explore, Resource, Bookings,
│   │   │                       # Borrowings, Earnings, Messages, Profile
│   │   ├── services/           # Axios client (VITE_API_URL)
│   │   └── utils/              # Date and label formatters
│   ├── .env.example
│   ├── index.html              # Loads Razorpay checkout.js
│   └── package.json
├── server/                     # Node.js + Express + Prisma backend
│   ├── prisma/
│   │   ├── migrations/         # PostgreSQL migrations
│   │   ├── schema.prisma       # Database schema and enums
│   │   └── seed.js             # Categories, demo users, sample resources
│   ├── src/
│   │   ├── config/             # loadEnv, env, prisma client
│   │   ├── middleware/         # auth, validate (Zod + UUID)
│   │   ├── routes/             # Express route definitions
│   │   ├── services/           # Business logic and transactions
│   │   ├── utils/              # HttpError and UTC date helpers
│   │   ├── validators/         # Zod schemas
│   │   ├── app.js              # Express app and CORS configuration
│   │   └── server.js           # HTTP server entrypoint
│   ├── test/
│   │   └── e2e.js              # End-to-end API and concurrency test suite
│   ├── .env.example
│   └── package.json
├── neon.ts                     # Neon project configuration
├── package.json                # Root build, start, seed, and test scripts
├── SRS.md                      # Software Requirements Specification
└── DEMO_GUIDE.md               # 8-minute demonstration guide
```

---

## 8. Installation and Local Setup

### Prerequisites
- Node.js 18 or newer
- npm
- A PostgreSQL database connection string (e.g., Neon or Supabase)

### Step 1 — Configure Environment Files
Create your own local `.env` files from the examples (do not commit `.env` or `.env.local`):
- Copy `server/.env.example` to `server/.env` and fill in your values.
- Copy `client/.env.example` to `client/.env` and fill in your values.

### Step 2 — Backend Setup (Terminal 1)
```bash
cd server
npm install
npx prisma migrate deploy
npx prisma generate
npm run seed
npm start
```
The backend starts on `http://localhost:5000` (health check: `GET /api/health`).

### Step 3 — Frontend Setup (Terminal 2)
```bash
cd client
npm install
npm run dev
```
The frontend starts on `http://localhost:5173`.

### Demo Accounts (Seeded by `npm run seed`)
All seeded accounts use password `password123`:
- User 1 (Owner/Renter): `alice@sharespace.local`
- User 2 (Owner/Renter): `bob@sharespace.local`

---

## 9. Environment Variables

Create `server/.env` and `client/.env` locally (and exclude them from any submission ZIP):

**`server/.env` (`server/.env.example`)**
```env
PORT=5000
NODE_ENV=development
DATABASE_URL=postgresql://user:password@ep-example-pooler.region.aws.neon.tech/neondb?sslmode=require
DATABASE_URL_UNPOOLED=postgresql://user:password@ep-example.region.aws.neon.tech/neondb?sslmode=require
JWT_SECRET=replace-with-a-long-random-secret
JWT_REFRESH_SECRET=replace-with-another-long-random-secret
CORS_ORIGIN=http://localhost:5173
RAZORPAY_KEY_ID=rzp_test_your_key_id
RAZORPAY_KEY_SECRET=your_razorpay_key_secret
```

**`client/.env` (`client/.env.example`)**
```env
VITE_API_URL=http://localhost:5000/api
VITE_RAZORPAY_KEY_ID=rzp_test_your_key_id
```

---

## 10. Testing

From the project root or `server/`:
```bash
npm test
```
(`server/package.json` runs `node test/e2e.js`, which tests health check, auth, resource discovery, validation edge cases, concurrent approval locking, Razorpay order creation + HMAC verification + idempotency, 2-step pickup/return PIN verification, 1–5 star reviews, messaging authorization, and IDOR/ownership checks.)

To verify the frontend production bundle:
```bash
cd client
npm run build
```

---

## 11. Current Limitations

- **Local Prisma Client Regeneration on Windows:** If the backend server is running while schema changes are pulled, `npx prisma generate` can fail with `EPERM` on `query_engine-windows.dll.node` until the running Node process is stopped.
- **Razorpay Test Checkout & Refunds:** Order creation and HMAC-SHA256 verification are tested in `e2e.js`, and return refunds use a non-blocking `try/catch` fallback for synthetic test payment IDs. Live interactive browser Razorpay Test checkout (`UPI -> success@razorpay`) and live test refund IDs require manual browser testing.
- **Notifications:** In-app notifications are implemented; email/SMS delivery is not included.
- **Deployment:** The application is configured for production (`CORS_ORIGIN`, `VITE_API_URL`, `/api/health`), but public cloud deployment is not yet hosted.
