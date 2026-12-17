# ShareSpace — 8-Minute Demo Guide

## 1. Presentation Flow (8 Minutes)
1. **Problem & Vision (1 min):** Community members buy infrequently used items (calculators, textbooks, tools, sports gear). ShareSpace centralizes peer-to-peer lending with transparent availability and accountable returns.
2. **Architecture & Data Model (1.5 min):**
   - React + Vite + Tailwind frontend (`VITE_API_URL` env-driven, zero hardcoded URLs).
   - Express + Zod + Prisma ORM + Neon PostgreSQL backend.
   - Single `USER` role acts as both Owner and Renter; `ADMIN` is a separate privileged role.
3. **Live Demo — Owner & Renter Flow (3.5 min):**
   - **Step 1 (Login as Alice):** Use quick-fill on `/login` -> view Dashboard real-DB stats.
   - **Step 2 (Add Resource):** Create a listing on `/resources/new` (e.g., Scientific Calculator) -> verify it appears in `/my-listings`.
   - **Step 3 (Switch to Bob & Explore):** Log in as Bob -> open `/explore` -> filter by category `Electronics` and search `Calculator` -> open Resource Details.
   - **Step 4 (Submit Request):** Select future dates and submit a `PENDING` borrow request.
   - **Step 5 (Owner Approval & Conflict Prevention):** Log in as Alice -> `/incoming-requests` -> Approve Bob's request (show reserved dates on Resource Details; overlapping requests are blocked with `409`).
   - **Step 6 (Borrow & Return Lifecycle):** Alice clicks **Mark Borrowed** -> Bob opens `/my-borrowings` and clicks **Initiate Return** (`RETURN_REQUESTED`) -> Alice clicks **Confirm Return** (`RETURNED`).
4. **Admin & Moderation (1 min):**
   - Log in as `admin@sharespace.local` -> `/admin` -> view platform overview, suspend/reactivate a user, moderate listings/reports.
5. **Engineering Decisions & Edge Cases (1 min):**
   - **Atomic Concurrency Lock:** `approveRequest` runs inside `prisma.$transaction` with `SELECT ... FOR UPDATE` on the resource row so concurrent approvals cannot create double-bookings.
   - **Inclusive Date Overlap:** `existing.start_date <= new.end_date AND existing.end_date >= new.start_date`.
   - **Soft Delete:** Listings with active `APPROVED`/`BORROWED`/`RETURN_REQUESTED` bookings cannot be deleted (`409`); otherwise soft-deleted (`DELETED`) to preserve history.
   - **Future Enhancements:** Razorpay security deposits, email notifications, user ratings/reviews.
