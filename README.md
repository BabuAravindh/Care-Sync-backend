# Doctor Appointment System — Backend

A REST API for a doctor appointment platform with three roles: **user** (patient), **doctor**, and **admin**.

- **Users** search approved doctors, book a slot, pay for it (Razorpay test mode), cancel or reschedule up to 24 hours before the appointment, and view prescriptions and notifications.
- **Doctors** register with a certificate (approved by the admin before they can use the platform), publish available time slots, complete appointments after they start, and write prescriptions.
- **Admin** approves or rejects doctor registrations, configures the platform commission (percentage or fixed amount) and branding (app name/logo), and can deactivate (soft-delete) user or doctor accounts.

## Tech stack

Node.js, Express, Sequelize, PostgreSQL, JWT (`jsonwebtoken`), `bcryptjs` for password hashing, `multer` for file uploads, `node-cron` for the two background jobs, and the Razorpay REST API (test mode) called directly with `fetch` — no Razorpay SDK.

## Running the backend

1. **Install dependencies**
   ```
   npm install
   ```
2. **Create the database.** Create an empty PostgreSQL database (e.g. `doctor_app`) — no schema setup needed, the app creates it.
3. **Configure environment.** Copy `.env.example` to `.env` and fill in every key:
   - `PORT` — e.g. `5000`.
   - `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` — your PostgreSQL connection.
   - `JWT_SECRET` — any long random string.
   - `JWT_EXPIRES_IN` — e.g. `1d`.
   - `CLIENT_URL` — the frontend's origin, e.g. `http://localhost:5173` (used for CORS).
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD` — the admin account the seed script creates.
   - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` — **test mode** keys from your Razorpay dashboard.
   - `HOLD_MINUTES` — how long a booked-but-unpaid slot is held, e.g. `10`.

   `server.js` checks that `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`, `CLIENT_URL`, `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set and exits with a clear message naming whichever is missing, so a half-filled `.env` fails fast.

4. **Start the server**
   ```
   npm start        # or: npm run dev   (nodemon, auto-restart)
   ```
   On startup it connects to the database, runs `sequelize.sync()` to create all 7 tables, creates two raw-SQL unique indexes (see "Preventing double booking" below), inserts the four default `settings` rows if missing, and starts the two cron jobs (hold-expiry and reminder delivery, both running every minute). The API is then served at `http://localhost:<PORT>/api`.

5. **Seed the admin account** (run once, after the server has started at least once so the tables exist — or simply run it any time after `npm install`, since it calls `sequelize.sync()` itself):
   ```
   npm run seed:admin
   ```
   This creates one `admin`-role user using `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env`. Running it again is safe — it prints "Admin already exists" and does nothing.

6. **Log in as admin.** Start the frontend (see its README) and log in with the `ADMIN_EMAIL` / `ADMIN_PASSWORD` you set in `.env`.

## Assumptions and decisions

- **Reschedule** is user-initiated only: the server proposes the doctor's next available slot after the current one, the user confirms it in a second step — there is no free-form "pick any slot" reschedule.
- The **24-hour rule** for cancel/reschedule uses `>=`: exactly 24 hours before the slot is allowed, 23 hours 59 minutes is not.
- The **fee is a snapshot**: `doctorFee`, `commissionType`, `commissionValue`, `commissionAmount` and `totalFee` are all saved on the appointment at booking time. Later changes to a doctor's fee or the platform commission never change existing appointments; only new bookings use the new values.
- **Reminders are in-app notifications only** (no email/SMS). They're created with `deliveredAt = null` and a `node-cron` job (every minute) sets `deliveredAt` once `scheduledFor` has passed; the API only ever returns delivered notifications.
- **Certificates are never served statically.** They're stored under `uploads/certificates/` and can only be downloaded through an authenticated, admin-only endpoint (`GET /admin/doctors/:id/certificate`). The platform logo, by contrast, is public and served from `uploads/logo/`.
- **No pagination.** Every list endpoint returns at most 100 rows, newest first. This is a known limitation for a dataset that outgrows that.
- **No migrations.** The schema is created with `sequelize.sync()` on every startup; two unique indexes that `sync()` can't express are created afterwards with raw SQL (idempotent, `IF NOT EXISTS`).
- **Known limitation — concurrent reschedules.** If two reschedule requests on the same appointment/slots race each other, PostgreSQL may abort one with a deadlock error (500); the user can simply retry.
- **Razorpay runs in test mode** via direct REST calls (no SDK). Booking holds a slot for `HOLD_MINUTES` (default 10) while the user pays; a cron job expires unpaid holds. Payment verification checks the order id and a timing-safe HMAC-SHA256 signature before marking anything as booked. Cancelling a paid, still-booked appointment (24-hour rule permitting) triggers a full refund; a payment that arrives after its hold expired is also refunded automatically. There is **no webhook**, so if a user pays and closes the browser before the verify call completes, the payment is never confirmed by the server — a known limitation of relying on the client to call `/payments/verify`.
- **Commission** is admin-configurable as either a percentage of the doctor's fee or a fixed rupee amount, stored in `settings` and applied to new bookings only.
- **Account deactivation is a soft delete** (`users.isActive`). Deactivating a user or doctor cancels and (if paid) refunds that account's own currently-open appointments (`pending_payment` or `booked`), but never touches appointments that are already `completed`, `cancelled` or `expired`. Reactivating only flips the flag back — it never restores cancelled appointments or slots. **Admin accounts can never be deactivated.**

## Preventing double booking

Two safeguards work together:

1. **A transaction with a row lock.** `bookAppointment` opens a transaction, locks the target slot row (`SELECT ... FOR UPDATE`), and only proceeds if its status is still `available`. A second request for the same slot has to wait for the first transaction to commit, at which point it sees the slot already `held`/`booked` and is rejected with 409 — this is the real protection.
2. **A partial unique index** (`uniq_booked_slot`, on `appointments.slot_id` where `status IN ('pending_payment','booked')`), created once at startup, as a last-resort safety net in case the application-level lock is ever bypassed.

A second unique index, `uniq_doctor_slot_start` on `slots(doctor_id, start_time)`, stops a doctor from ever having two slots with the same start time.
