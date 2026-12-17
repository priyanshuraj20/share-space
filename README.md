# ShareSpace — Community Resource Sharing Platform

ShareSpace is a full-stack community resource-sharing platform built for college campuses and residential communities. Members frequently buy items such as scientific calculators, textbooks, tools, and sports equipment that remain unused most of the time, while others nearby need them temporarily. ShareSpace centralizes discovery, conflict-free date booking, refundable security deposits via Razorpay, and verified 2-step handover/return tracking in one platform.

A single unified account acts as both **Borrower** and **Lender** (switchable in the navigation bar), with strict backend ownership-based authorization (IDOR protection) on every sensitive action.

---

## Key Features

- **Unified Account with `Borrower | Lender` View Switch:** Register or log in once to both borrow items from others and lend your own inventory, with role-tailored dashboards and navigation.
- **`httpOnly` Cookie Authentication:** `bcrypt` password hashing with short-lived `accessToken` (`15m`) and `refreshToken` (`7d`) JWTs stored in `httpOnly` cookies, automatic silent refresh (`POST /api/auth/refresh`), and cookie-clearing logout (`POST /api/auth/logout`).
- **Community Verification & Discovery:** Auto-verifies members (`isCommunityVerified = true`) with `.edu` / `.ac.in` / `.edu.in` emails or invite codes (`PARUL2026`, `CAMPUS2026`, `SHARESPACE2026`). Explore sorts same-community listings first, provides a **My Community Only** toggle, and filters by search, category, condition, and community.
- **Owner Inventory & Earnings:** Create, edit, pause/resume (`AVAILABLE` / `UNAVAILABLE`), and soft-delete (`DELETED`) listings. Supports free community shares (`dailyRate = 0`) or paid daily rates with real-time database-computed earnings.
- **Atomic Conflict-Free Booking:** Enforces date validation, self-borrow prevention, duplicate `PENDING` prevention, overdue borrower blocking, inclusive date overlap checks, and PostgreSQL row-level locking (`SELECT ... FOR UPDATE`) during approval.
- **Razorpay Test Mode Deposit & Refund:** Approved bookings require a refundable security deposit (+ optional `dailyRate * days`) via Razorpay Checkout. The backend computes the amount, verifies HMAC-SHA256 signatures, prevents cross-request replay, ensures idempotency, and triggers automatic deposit refunds on return or confirmed cancellation.
- **2-Step Pickup & Return PIN Verification:** Approving generates a 6-digit `handoverPin` (revealed to the borrower only after payment confirmation) and auto-rejects overlapping `PENDING` requests. The owner verifies it at pickup (`CONFIRMED -> BORROWED`); at return, the owner generates a 6-digit `returnPin` and the borrower enters it to complete the return (`BORROWED -> RETURNED`).
- **Messaging, Reviews & Notifications:** Participant-only booking chat, one-time 1–5 star ratings unlocked after `RETURNED`, listing reports, and in-app notifications.

---

## Technology Stack

| Layer | Technologies | Purpose |
| --- | --- | --- |
| **Frontend** | React 19, Vite 6, Tailwind CSS 4, React Router 7, Axios, Lucide React | SPA UI, client routing, env-driven API client (`VITE_API_URL`) with silent token refresh |
| **Backend** | Node.js, Express 4, Zod, `cors`, `dotenv` | Modular REST API (`routes -> services -> Prisma`), schema validation, centralized error handling |
| **Database & ORM** | Neon PostgreSQL, Prisma ORM (`prisma`, `@prisma/client`) | Relational integrity, UUID keys, migrations (`directUrl`), transactional row locking |
| **Authentication** | `bcrypt`, `jsonwebtoken`, `cookie-parser` | Password hashing, `httpOnly` access + refresh token cookies, IDOR ownership guards |
| **Payments** | Razorpay Node SDK (`razorpay`), Razorpay Checkout (`checkout.js`) | Test Mode order creation, HMAC-SHA256 verification, and deposit refunds |

---

## System Architecture

```mermaid
flowchart LR
    Client["React 19 + Vite Frontend<br/>(Axios withCredentials: true)"] -->|"/api/* (Vite Proxy / VITE_API_URL)"| API["Express 4 REST API"]
    API --> MW["Middleware<br/>(Cookie JWT Auth, Active Check, Zod Validation)"]
    MW --> SVC["Service Layer<br/>(Ownership IDOR, Overlap, PINs, Razorpay HMAC)"]
    SVC -->|"Prisma ORM ($transaction + FOR UPDATE)"| DB[("Neon PostgreSQL<br/>(Pooled Runtime + Direct Migrations)")]
    SVC -->|"Orders & Refunds"| RZP["Razorpay Test API"]
```

- **React Frontend:** Manages view state (`Borrower | Lender`), sends `httpOnly` cookies via Axios, and transparently refreshes expired access tokens on `401`.
- **Express REST API & Middleware:** Validates UUID parameters and request payloads with Zod, extracts `accessToken` cookies, and enforces active account status.
- **Service Layer:** Executes all business rules, state transitions, atomic locking, 6-digit PIN verification, and HMAC-SHA256 signature verification.
- **Prisma ORM & Neon PostgreSQL:** Uses pooled `DATABASE_URL` for runtime queries and unpooled `DATABASE_URL_UNPOOLED` for migrations.

---

## Database Schema (ER Diagram)

```mermaid
erDiagram
    User ||--o{ Resource : "owns"
    User ||--o{ BorrowRequest : "borrows / owns"
    User ||--o{ Message : "sends"
    User ||--o{ Notification : "receives"
    User ||--o{ Report : "files"
    User ||--o{ Review : "writes / receives"
    Category ||--o{ Resource : "categorizes"
    Resource ||--o{ BorrowRequest : "booked in"
    Resource ||--o{ Report : "reported in"
    Resource ||--o{ Review : "reviewed in"
    BorrowRequest ||--o{ Message : "has chat"
    BorrowRequest ||--o| Review : "has one-time review"

    User {
        uuid id PK
        string name
        string email UK
        string community
        boolean isCommunityVerified
        enum accountStatus
    }
    Resource {
        uuid id PK
        uuid ownerId FK
        uuid categoryId FK
        string title
        enum condition
        int dailyRate
        int depositAmount
        enum status
    }
    BorrowRequest {
        uuid id PK
        uuid resourceId FK
        uuid ownerId FK
        uuid borrowerId FK
        date startDate
        date endDate
        enum status
        enum paymentStatus
        string razorpayOrderId
        string handoverPin
        string returnPin
    }
```

---

## Core Borrowing & PIN Lifecycle

```mermaid
stateDiagram-v2
    [*] --> PENDING: Borrower requests dates
    PENDING --> APPROVED: Owner approves (generates handoverPin, auto-rejects overlaps)
    PENDING --> REJECTED: Owner rejects or auto-rejected
    PENDING --> CANCELLED: Borrower cancels
    APPROVED --> CANCELLED: Borrower cancels
    APPROVED --> CONFIRMED: Borrower pays deposit (Razorpay HMAC verified -> reveals handoverPin)
    CONFIRMED --> CANCELLED: Borrower cancels (triggers deposit refund)
    CONFIRMED --> BORROWED: Owner verifies 6-digit handoverPin (max 5 attempts)
    BORROWED --> RETURNED: Owner generates returnPin -> Borrower enters PIN (max 5 attempts, auto-refund)
```

---

## Important Business Logic & Security

- **Ownership Authorization (IDOR Protection):** Only `resource.ownerId` can edit/delete items, approve/reject requests, verify pickup PIN, or generate return PIN (`403` otherwise). Only `request.borrowerId` can pay, cancel, regenerate `handoverPin`, complete return, or submit a review. Only booking participants can read/send messages.
- **Concurrent Approval & Overlap Prevention:**
  - Inclusive overlap check: `existing.startDate <= new.endDate AND existing.endDate >= new.startDate` against `APPROVED`, `CONFIRMED`, or `BORROWED` bookings (`409` on conflict).
  - `approveRequest` runs inside `prisma.$transaction` with `SELECT id, status FROM resources WHERE id = ... FOR UPDATE` to serialize competing approvals and auto-rejects overlapping `PENDING` requests.
- **PIN Security:** Both `handoverPin` and `returnPin` allow a maximum of 5 wrong attempts before locking until regenerated, are cleared (`null`) upon verification, and are stripped from responses sent to the non-holding party.
- **Payment Integrity:** Order amount (`depositAmount + dailyRate * days`) is computed strictly on the backend. `POST /api/payments/verify` validates `borrowerId`, `razorpayOrderId` match (preventing cross-request replay), idempotency (`alreadyPaid`), and HMAC-SHA256 using `crypto.timingSafeEqual`.
- **Overdue & Delete Guards:** Overdue items (`status = 'BORROWED' AND endDate < todayUtc`) are computed dynamically on the dashboard and block the borrower from creating new requests (`403`). Deleting a resource with `APPROVED`, `CONFIRMED`, or `BORROWED` bookings is blocked (`409`).

---

## Project Structure

```text
Demand_base/
├── client/                     # React 19 + Vite + Tailwind frontend
│   ├── src/
│   │   ├── components/         # ProtectedRoute, StatusBadge
│   │   ├── context/            # AuthContext (user + Borrower/Lender viewMode)
│   │   ├── layouts/            # AppLayout (navbar, mode switch, notifications)
│   │   ├── pages/              # Landing, Login, Register, Dashboard, Explore,
│   │   │                       # ResourceDetail, ResourceForm, MyListings,
│   │   │                       # IncomingRequests, MyBorrowings, Earnings, Messages, Profile
│   │   ├── services/           # Axios client (withCredentials + silent refresh)
│   │   └── utils/              # Date and label formatters
│   ├── .env.example
│   ├── index.html              # Loads Razorpay checkout.js
│   └── vite.config.js          # Dev proxy (/api -> localhost:5000)
├── server/                     # Node.js + Express + Prisma backend
│   ├── prisma/
│   │   ├── migrations/         # PostgreSQL migrations
│   │   ├── schema.prisma       # Database schema and enums
│   │   └── seed.js             # 7 categories, 2 demo users, 8 sample resources
│   ├── src/
│   │   ├── config/             # loadEnv, env, prisma client
│   │   ├── middleware/         # Cookie JWT auth, active check, Zod + UUID validation
│   │   ├── routes/             # Thin Express routers
│   │   ├── services/           # Business logic, transactions, PINs, Razorpay
│   │   ├── utils/              # HttpError and UTC date helpers
│   │   ├── validators/         # Zod schemas
│   │   ├── app.js              # Express app, CORS, cookie-parser, error handler
│   │   └── server.js           # HTTP server entrypoint
│   ├── test/e2e.js             # End-to-end API, concurrency, PIN, and payment tests
│   └── .env.example
├── package.json                # Root build, start, seed, and test scripts
├── SRS.md                      # Software Requirements Specification
└── DEMO_GUIDE.md               # 8-minute demonstration guide
```

---

## Installation and Local Setup

### Prerequisites
- Node.js 18+ and npm
- A PostgreSQL connection string (e.g., Neon or Supabase)

### 1. Configure Environment Files
Copy the example files and fill in your local credentials (never commit `.env` or `.env.local`):
- `server/.env.example` -> `server/.env`
- `client/.env.example` -> `client/.env`

### 2. Backend Setup (Terminal 1)
```bash
cd server
npm install
npx prisma migrate deploy
npx prisma generate
npm run seed
npm start
```
Backend runs on `http://localhost:5000` (health check: `GET /api/health`).

### 3. Frontend Setup (Terminal 2)
```bash
cd client
npm install
npm run dev
```
Frontend runs on `http://localhost:5173`.

### Demo Accounts (`npm run seed`)
Both seeded accounts use password `password123`:
- `alice@sharespace.local` (Alice Chen — owns 4 seeded items)
- `bob@sharespace.local` (Bob Patel — owns 4 seeded items)

---

## Environment Variables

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
VITE_API_URL=/api
VITE_RAZORPAY_KEY_ID=rzp_test_your_key_id
```

---

## Testing

Run the end-to-end backend test suite (verified `7 passed, 0 failed`):
```bash
npm test
```

Verify the frontend production bundle:
```bash
cd client
npm run build
```

---

## Current Limitations

- **Razorpay Test Checkout & Refunds:** Order creation, HMAC-SHA256 verification, replay protection, and idempotency are verified in `server/test/e2e.js`; return refunds use a non-blocking `try/catch` fallback for synthetic test payment IDs. Live interactive Razorpay checkout (`UPI -> success@razorpay`) requires manual browser testing.
- **Notifications:** In-app notifications are implemented; email/SMS delivery is not included.
- **Deployment:** Production CORS, `VITE_API_URL`, and `/api/health` are configured, but public cloud hosting is not yet provisioned.
