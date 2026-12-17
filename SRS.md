# Software Requirements Specification (SRS)
## Resource Lending & Borrow Request System

---

## 1. Purpose & Scope
This document specifies the requirements for a lightweight **Resource Lending & Borrow Request System**. Users can list shareable resources, browse available resources, submit date-bounded borrow requests, and manage the full lending lifecycle (approval, rejection, pickup, return, and cancellation) with strict server-side business rule enforcement.

---

## 2. Tech Stack & Constraints
- **Backend:** Node.js + Express
- **Database:** SQLite via `better-sqlite3` (persistent file database at `data/app.db`)
- **Frontend (Phase 2):** React + Vite with minimal plain CSS / simple Tailwind
- **Authentication:** `bcrypt` password hashing + JWT (`jsonwebtoken`)
- **Infrastructure:** Local execution only (no Docker, no external services)
- **Code Principles:** Modular architecture (`routes` / `services` / `db`), parameterized SQL queries only, no dead code or unrequested features.

---

## 3. User Accounts & Roles
Any registered user can act as both a **Resource Owner** (for resources they created) and a **Borrower** (for resources owned by other users).

### Seeded Demo Users
| Name | Email | Password | Seeded Resources |
| --- | --- | --- | --- |
| Alice Chen | `alice@example.com` | `password123` | 4 resources |
| Bob Patel | `bob@example.com` | `password123` | 4 resources |

---

## 4. Functional Requirements

### 4.1 Authentication
- **FR-1.1:** Users can register with `name`, `email`, and `password` (minimum 6 characters). Duplicate emails return `409 Conflict`.
- **FR-1.2:** Users can log in with `email` and `password` and receive a signed JWT. Invalid credentials return `401 Unauthorized`.
- **FR-1.3:** Protected endpoints require a valid `Authorization: Bearer <token>` header.

### 4.2 Resource Management
- **FR-2.1:** Anyone can list active resources (`is_active = 1`) with optional filters (`category`, `search`, `owner_id`) and view a single active resource.
- **FR-2.2:** Authenticated users can create a resource (`name` required; `description` and `category` optional).
- **FR-2.3:** Only the resource owner can update (`PUT`) or delete (`DELETE`) their resource (`403 Forbidden` otherwise).
- **FR-2.4:** Deleting a resource with any `APPROVED` or `BORROWED` borrow request is blocked (`409 Conflict`). Otherwise, the resource is soft-deleted (`is_active = 0`).

### 4.3 Borrow Request Lifecycle & Business Rules
All rules below are enforced in the backend service layer (`src/services/borrowService.js`):

- **FR-3.1 (States):** `REQUESTED`, `APPROVED`, `BORROWED`, `RETURNED`, `REJECTED`, `CANCELLED`.
- **FR-3.2 (Allowed State Transitions):**
  - `REQUESTED` -> `APPROVED` | `REJECTED` | `CANCELLED`
  - `APPROVED` -> `BORROWED` | `CANCELLED`
  - `BORROWED` -> `RETURNED`
  - Any other transition returns `409 Conflict`.
- **FR-3.3 (Role Authorization):**
  - Only the **resource owner** can approve, reject, mark picked up (`BORROWED`), or confirm return (`RETURNED`).
  - Only the **borrower** can cancel (`CANCELLED`).
  - Unauthorized actors receive `403 Forbidden`.
- **FR-3.4 (Date & Ownership Validation):**
  - A user cannot borrow their own resource (`400 Bad Request`).
  - `start_date` cannot be in the past (`start_date < today` -> `400`).
  - `end_date` must be strictly after `start_date` (`end_date <= start_date` -> `400`).
  - Maximum loan duration is `14` days (`MAX_LOAN_DAYS` configurable constant; `> 14` days -> `400`).
- **FR-3.5 (Overlap Prevention):**
  - Creating or approving a request returns `409 Conflict` if an `APPROVED` or `BORROWED` request exists for the same resource where `start_date < existing_end_date AND end_date > existing_start_date`.
- **FR-3.6 (Transactional Approval & Auto-Reject):**
  - Approving a `REQUESTED` request runs inside a SQLite database transaction (`db.transaction`) and automatically sets all other overlapping `REQUESTED` requests for the same resource to `REJECTED`.
- **FR-3.7 (Computed Overdue & Borrower Block):**
  - Overdue status is **computed dynamically** (`end_date < today AND status = 'BORROWED'`) and never stored in the database.
  - Borrowers with at least one overdue `BORROWED` item are blocked from creating new borrow requests (`403 Forbidden`).

---

## 5. Data Model (SQLite)
Foreign keys (`PRAGMA foreign_keys = ON`) and `CHECK` constraints are enforced at the database level:

- **`users`**: `id`, `name`, `email` (UNIQUE), `password_hash`, `created_at`
- **`resources`**: `id`, `owner_id` (FK -> `users.id`), `name`, `description`, `category`, `is_active` (`CHECK (is_active IN (0, 1))`), `created_at`
- **`borrow_requests`**: `id`, `resource_id` (FK -> `resources.id`), `borrower_id` (FK -> `users.id`), `start_date`, `end_date`, `status` (`CHECK` on 6 valid states), `note`, `created_at`, `updated_at`, `CHECK (end_date > start_date)`

---

## 6. Backend API Endpoints (Phase 1 — Implemented)
- `GET /api/health`
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/resources`, `GET /api/resources/:id`, `POST /api/resources`, `PUT /api/resources/:id`, `DELETE /api/resources/:id`
- `POST /api/borrow-requests`, `GET /api/borrow-requests/my`, `GET /api/borrow-requests/incoming`, `GET /api/borrow-requests/:id`
- `PATCH /api/borrow-requests/:id/approve`, `PATCH /api/borrow-requests/:id/reject`, `PATCH /api/borrow-requests/:id/pickup`, `PATCH /api/borrow-requests/:id/return`, `PATCH /api/borrow-requests/:id/cancel`

---

## 7. Verification & Run Commands
- **Install:** `npm install`
- **Seed Database:** `npm run seed`
- **Start Backend:** `npm start`
- **Smoke Tests:** `npm run test:smoke` (validates happy path and all business-rule edge cases with `PASS`/`FAIL` output)

---

## 8. Phase 2 Scope (Pending Approval)
- Minimal React + Vite frontend connecting to the Express API:
  - Login / Register (with quick demo login option or standard form)
  - Resource catalog (browse, search/filter, create/edit/delete own resources, request to borrow)
  - My Borrow Requests (view status, computed overdue indicator, cancel)
  - Incoming Requests on My Resources (approve, reject, mark picked up, confirm return)

---

## 9. Deployment & Production Requirements
1. **Public Deployment:** Both frontend and backend must support production deployment and be accessible via a public URL.
2. **Environment-Driven API URLs:** All frontend API calls must use environment variables (e.g., `VITE_API_URL`) with no hardcoded `localhost` URLs in frontend source code.
3. **Production CORS:** Backend CORS must be configurable via environment variable (`CORS_ORIGIN`) to restrict allowed origins in production while supporting local development.
4. **Secret Management:** Secrets (e.g., `JWT_SECRET`, `.env` files) must never be committed to version control or included in the ZIP archive; `.env.example` documents required variables.
5. **Database Persistence Across Restarts & Redeployments:**
   - Because the backend uses file-based SQLite (`better-sqlite3` with WAL mode), the deployment target **must** provide a **persistent, writable POSIX filesystem** attached to a **single long-running Node.js instance** (with `DB_PATH` pointing to the mounted persistent volume), **or** the database layer must be explicitly migrated to a managed database if a serverless/ephemeral-disk platform is chosen.
6. **Production Start & Health Check:**
   - Production start scripts for backend (`npm start`) and frontend build/serve.
   - `GET /api/health` endpoint returning `200 OK` (`{"status":"ok"}`) for platform health checks.
7. **ZIP Submission & Local Portability:**
   - The complete source code (excluding `node_modules`, `.env`, and local `.db` files) must be packaged as a ZIP file.
   - After extracting the ZIP locally, the project must install, seed, and run cleanly with documented commands (`npm install`, `npm run seed`, `npm start`).
8. **Deployment Documentation:** Step-by-step instructions for both local execution and production deployment must be documented.

---

## 10. Pre-Demo Audit & Implementation Status

### 10.1 Final Architecture & Stack
- **Frontend:** React 19, Vite 6, Tailwind CSS 4, React Router 7, Axios (`VITE_API_URL`), Lucide React, Razorpay Checkout (`checkout.js`).
- **Backend:** Node.js, Express 4, Zod, `bcrypt`, `jsonwebtoken`, `razorpay`, `cors` (`CORS_ORIGIN`).
- **Database:** Neon PostgreSQL (`holy-sea-61545736`, branch `production`) + Prisma ORM (`DATABASE_URL` pooled + `DATABASE_URL_UNPOOLED` `directUrl`).

### 10.2 Implemented and Verified
- Auth (`register`, `login`, `/me`, `profile`), `bcrypt` hashing, JWT verification, `USER`/`ADMIN` role separation, `SUSPENDED` account blocks.
- Resource CRUD, soft-delete (`DELETED`), active-booking delete guard (`409`), search & filters (category, condition, community, location), `Pause / Resume` availability.
- Borrowing lifecycle (`PENDING -> APPROVED -> CONFIRMED -> BORROWED -> RETURNED`, `REJECTED`, `CANCELLED`), self-borrow block (`400`), date validation, inclusive overlap check (`409`), concurrent approval lock (`SELECT ... FOR UPDATE`), auto-reject of overlapping `PENDING` requests.
- 2-step 6-digit Handover & Return PIN verification (max 5 attempts, PIN cleared on use, role-isolated visibility).
- Razorpay Test order creation (`POST /api/payments/create-order`), HMAC-SHA256 verification (`POST /api/payments/verify`), replay protection, idempotency (`alreadyPaid`), and non-blocking refund fallback.
- Real-DB Dashboard stats (`overdueResources`, `currentlyBorrowed`, `completedReturns`), Owner Earnings (`days * dailyRate`), Booking Messages (`403` for non-participants), 1–5 Star Reviews (one-time after `RETURNED`), Reports, Notifications, and Admin Panel.
- Frontend production build (`npm --prefix client run build` -> `3.47s`, 0 errors).

### 10.3 Implemented but Not Fully Verified
- **Community Verification (`isCommunityVerified`), Overdue Borrower Block (`createBorrowRequest`), Confirmed-Cancellation Refund (`cancelRequest`), and Admin Verify Toggle:** Code and DB migrations are applied, but `npx prisma generate` and `npm test` must be re-run after stopping the running Windows backend terminal that locks `query_engine-windows.dll.node`.
- **Live Browser Razorpay Test Checkout (`UPI -> success@razorpay`) & Live Refund ID:** Order creation + HMAC verification were verified via `e2e.js`; interactive browser checkout and live Razorpay refund confirmation require manual browser testing.

### 10.4 Not Implemented / Future Scope
- Automated email/SMS notifications (in-app notifications are implemented).
- Public cloud deployment (Render/Railway + Vercel) and submission ZIP packaging.
- Production Razorpay live keys and webhook-based async settlement.
