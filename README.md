# ShareSpace — Community Resource Sharing Platform

Full-stack campus & residential resource-sharing app built with React 19, Express, Prisma, Neon PostgreSQL, and Razorpay.

![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![Express](https://img.shields.io/badge/Express-4-000000?style=flat-square&logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?style=flat-square&logo=prisma&logoColor=white)
![Neon](https://img.shields.io/badge/Neon-PostgreSQL-00E599?style=flat-square&logo=postgresql&logoColor=black)
![Razorpay](https://img.shields.io/badge/Razorpay-Test%20Mode-0C2451?style=flat-square&logo=razorpay&logoColor=white)

---

## 1. Problem & Solution

| Real-World Problem | ShareSpace Solution |
| --- | --- |
| **No centralized campus discovery** | Searchable catalog with category, condition, and community-first sorting + **My Community Only** filter |
| **Double-booking race conditions** | Inclusive date overlap checks + PostgreSQL `SELECT ... FOR UPDATE` row locking during approval |
| **Handover & return disputes** | 2-step 6-digit `handoverPin` (pickup) and `returnPin` (return) with 5-attempt lockout |
| **Unverified strangers & non-return risk** | `.edu` / `.ac.in` / invite-code `Verified Member` badge + refundable Razorpay security deposit |

---

## 2. Core Features & Edge Cases

| Feature | What It Does | Security & Edge Cases |
| --- | --- | --- |
| **Unified Borrower/Lender Account** | Single account with `Borrower \| Lender` navbar & dashboard switch | Strict ownership IDOR checks (`ownerId` vs `borrowerId`, `403` on mismatch) |
| **Auth & Sessions** | `httpOnly` `accessToken` (`15m`) + `refreshToken` (`7d`) cookies | `bcrypt` hashing, silent `/api/auth/refresh` on `401`, duplicate email -> `409` |
| **Community Verification & Discovery** | Auto-verifies `.edu`/`.ac.in`/`.edu.in` or `PARUL2026` / `CAMPUS2026` | Same-community items sorted first; soft-deleted (`DELETED`) items hidden |
| **Booking Concurrency** | Date-bounded requests + owner `Approve / Reject` + `Pause / Resume` | Blocks self-borrow (`400`), past/invalid dates (`400`), overlaps (`409`), overdue borrowers (`403`) |
| **Razorpay Deposit & Refund** | Test checkout (`depositAmount + dailyRate * days`) + auto-refund on return | Backend-computed amount, HMAC-SHA256 `timingSafeEqual`, replay & idempotency checks |
| **2-Step Handover / Return PIN** | `APPROVED -> CONFIRMED -> BORROWED -> RETURNED` verified via 6-digit PINs | Max 5 wrong attempts, PIN cleared after use, `handoverPin` hidden until `PAID` |
| **Reviews & Messaging** | Participant-only booking chat + 1–5 star ratings + in-app notifications | Non-participants blocked (`403`); rating locked until `RETURNED` and 1 per booking (`409`) |

---

## 3. System Architecture

```mermaid
flowchart TD
    Client["React 19 + Vite + Tailwind<br/>(Axios withCredentials: true)"] -->|"/api/* via Vite Proxy / VITE_API_URL"| API["Express 4 REST API<br/>(CORS + cookie-parser)"]
    API -->|"Cookie JWT + Zod + Active Check"| MW["Auth & Validation Middleware"]
    MW -->|"Validated Requests"| SVC["Service Layer<br/>(IDOR, Overlap, PINs, Razorpay HMAC)"]
    SVC -->|"Prisma ORM ($transaction + FOR UPDATE)"| DB[("Neon PostgreSQL<br/>(Pooled + Unpooled)")]
    SVC -->|"Orders & Refunds"| RZP["Razorpay Test API"]
```

---

## 4. Core Flow, State Machine & Schema

### End-to-End Borrow, Payment & PIN Flow

```mermaid
flowchart TD
    A["Borrower discovers item on /explore"] -->|"Submit dates"| B["POST /api/requests (PENDING)"]
    B -->|"Owner clicks Approve (FOR UPDATE)"| C["APPROVED + handoverPin generated<br/>(Overlapping PENDING auto-rejected)"]
    C -->|"Borrower pays via Razorpay"| D["POST /api/payments/verify (HMAC)<br/>CONFIRMED + PAID -> handoverPin revealed"]
    D -->|"Owner verifies 6-digit handoverPin"| E["BORROWED (handoverPin cleared)"]
    E -->|"Owner generates 6-digit returnPin"| F["Borrower submits returnPin"]
    F -->|"Match"| G["RETURNED + Item AVAILABLE + Deposit Refund"]
```

### Booking State Machine

```mermaid
stateDiagram-v2
    [*] --> PENDING: Request created
    PENDING --> APPROVED: Owner approves
    PENDING --> REJECTED: Owner rejects / auto-rejected
    PENDING --> CANCELLED: Borrower cancels
    APPROVED --> CANCELLED: Borrower cancels
    APPROVED --> CONFIRMED: Razorpay HMAC verified
    CONFIRMED --> CANCELLED: Borrower cancels (refund)
    CONFIRMED --> BORROWED: Owner verifies handoverPin
    BORROWED --> RETURNED: Borrower enters returnPin (refund)
```

### Database ER Diagram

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
    BorrowRequest ||--o| Review : "one-time review"
```

---

## 5. Tech Stack & Project Structure

| Layer | Stack |
| --- | --- |
| **Frontend** | React 19, Vite 6, Tailwind CSS 4, React Router 7, Axios, Lucide React |
| **Backend** | Node.js, Express 4, Zod, `cors`, `dotenv` |
| **Database & ORM** | Neon PostgreSQL, Prisma ORM (`prisma`, `@prisma/client`) |
| **Auth** | `bcrypt`, `jsonwebtoken`, `cookie-parser` (`httpOnly` access + refresh cookies) |
| **Payments** | Razorpay Node SDK (`razorpay`), Razorpay Checkout (`checkout.js`) |

```text
Demand_base/
├── client/                 # React 19 + Vite + Tailwind SPA
│   ├── src/
│   │   ├── components/     # BrandLogo, ProtectedRoute, StatusBadge
│   │   ├── context/        # AuthContext (session + Borrower/Lender mode)
│   │   ├── layouts/        # AppLayout (navbar, mode switch, notifications)
│   │   ├── pages/          # Landing, Login, Register, Dashboard, Explore,
│   │   │                   # ResourceDetail, ResourceForm, MyListings,
│   │   │                   # IncomingRequests, MyBorrowings, Earnings, Messages, Profile
│   │   └── services/       # Axios client (withCredentials + silent refresh)
│   └── .env.example
├── server/                 # Express 4 + Prisma + Zod REST API
│   ├── prisma/             # schema.prisma, migrations/, seed.js
│   ├── src/
│   │   ├── config/         # loadEnv, env, prisma client
│   │   ├── middleware/     # Cookie JWT auth, active check, Zod + UUID validation
│   │   ├── routes/         # auth, resources, requests, payments, messages, dashboard, reports, notifications
│   │   ├── services/       # Business rules, transactions, PINs, Razorpay HMAC
│   │   └── validators/     # Zod request schemas
│   ├── test/e2e.js         # End-to-end API, concurrency, PIN, and payment tests
│   └── .env.example
└── package.json            # Root build, start, seed, and test scripts
```

---

## 6. Quick Start (Local Setup & Demo Credentials)

### 1. Configure Environment Files
Copy `server/.env.example` -> `server/.env` and `client/.env.example` -> `client/.env` with your Neon PostgreSQL and Razorpay Test credentials.

### 2. Backend Setup (Terminal 1)
```bash
cd server
npm install
npx prisma generate
npx prisma db push
npm run seed
npm test
npm start
```

### 3. Frontend Setup (Terminal 2)
```bash
cd client
npm install
npm run dev
```
Open `http://localhost:5173`.

### Demo Credentials & Test Payment
- **User 1:** `alice@sharespace.local` / `password123` (owns 4 seeded items)
- **User 2:** `bob@sharespace.local` / `password123` (owns 4 seeded items)
- **Community Invite Codes:** `PARUL2026`, `CAMPUS2026`, `SHARESPACE2026`
- **Razorpay Test UPI:** `success@razorpay`
