# MediSlot — Clinic Appointment Booking System

Multi-speciality clinic appointment booking platform built with React (Vite), Node.js, Express, MongoDB/Mongoose, `node-cache`, and an event-driven Node.js `EventEmitter`.

---

## 1. Setup & Run Steps

### Prerequisites
- Node.js (v18+ recommended)
- MongoDB running locally on `127.0.0.1:27017` (or MongoDB Atlas URI)

### Backend (`/backend`)
1. Navigate to `/backend` and install dependencies:
   ```bash
   cd backend
   npm install
   ```
2. Create `backend/.env` (see root `.env.example`):
   ```env
   PORT=5050
   MONGO_URI=mongodb://127.0.0.1:27017/medislot
   JWT_SECRET=medislot_super_secret_jwt_key_2026
   ```
3. Seed initial doctors (including 1 unavailable doctor) and sample accounts:
   ```bash
   npm run seed
   ```
4. Start the Express API server:
   ```bash
   npm start
   ```
   The API runs at `http://localhost:5050/api/v1`.

### Frontend (`/frontend`)
1. Navigate to `/frontend` and install dependencies:
   ```bash
   cd frontend
   npm install
   ```
2. Create `frontend/.env` (see `frontend/.env.example`):
   ```env
   VITE_API_URL=http://localhost:5050/api/v1
   ```
3. Start the Vite dev server (runs on `http://localhost:5175`, or build for production):
   ```bash
   npm run dev
   npm run build
   ```

### Seeded Accounts
- **Patient:** `patient@medislot.com` / `Patient@123`
- **Doctor:** `doctor@medislot.com` / `Doctor@123`

---

## 2. Richardson Maturity Model Assessment (Task 3)

**Level Reached: Level 2 (Resources + HTTP Verbs + Semantic Status Codes)**

MediSlot exposes distinct resource URIs (`/api/v1/doctors`, `/api/v1/appointments`, `/api/v1/appointments/my`) and uses appropriate HTTP verbs (`GET`, `POST`, `PATCH`) together with standard HTTP status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `500`) to communicate operation outcomes. It stops at Level 2 because responses return clean JSON payloads without HATEOAS hypermedia control links (Level 3).

---

## 3. Lazy Loading & Bundle-Size Evidence (Task 2)

Measured from `npm run build` in `/frontend` before and after splitting `DoctorPanel` with `React.lazy` + `Suspense`:

| Build Configuration | Main JS Bundle (`index-*.js`) | Gzipped Size | Separate `DoctorPanel` Chunk |
| :--- | :--- | :--- | :--- |
| Before `React.lazy` (static import) | `276.16 kB` (`dist/assets/index-BiCby-o3.js`) | `86.62 kB` | None (bundled into main JS) |
| After `React.lazy` + `Suspense` | `274.73 kB` (`dist/assets/index-kZlxODl0.js`) | `86.65 kB` | `3.47 kB` (`dist/assets/DoctorPanel-D3gmK_SI.js`, gzip `1.35 kB`) |

---

## 4. `GET /api/v1/doctors` Cache Timing Evidence (Task 5b)

Measured end-to-end HTTP response times (and server-side `requestLogger` durations) across 3 cache-miss requests (after `PATCH /api/v1/doctors/:id` invalidation) and 3 subsequent cache-hit requests:

| Request # | `X-Cache: MISS` (Client / Server) | `X-Cache: HIT` (Client / Server) |
| :--- | :--- | :--- |
| 1 | `4.70 ms` (`2.79 ms` server) | `1.69 ms` (`0.57 ms` server) |
| 2 | `3.44 ms` (`2.47 ms` server) | `1.35 ms` (`0.50 ms` server) |
| 3 | `4.36 ms` (`3.15 ms` server) | `1.66 ms` (`0.82 ms` server) |
| **Average** | **`4.17 ms`** (`2.80 ms` server) | **`1.57 ms`** (`0.63 ms` server) |

**Interpretation:** Cache hits are ~2.6x faster end-to-end (and ~4.4x faster at the Express handler) because serving serialized data directly from `node-cache` in RAM eliminates MongoDB query execution, network round-trips, and Mongoose object overhead.

---

## 5. Event-Driven Reminder Console Evidence (Task 5c)

When `POST /api/v1/appointments` saves a booking, `appointmentEvents.emit('appointment-booked', ...)` triggers `reminderListener.js` asynchronously so the `201` HTTP response is returned immediately (~35 ms) ~2 seconds before the simulated SMS reminder completes:

```text
[REMINDER] start [2026-12-08T08:27:58.790Z] Appointment MS1796718478787847 with Dr. Rohan Patel on 20/12/2026 at 10:30
[POST] [/api/v1/appointments] [201] [34.90 ms]
...
[REMINDER] done  [2026-12-08T08:28:00.800Z] SMS reminder sent for MS1796718478787847
```

---

## 6. Horizontal Scaling Analysis (Task 5d)

Running 3 Express instances behind a load balancer breaks all three in-process mechanisms because each instance holds isolated memory and executes concurrently. First, `node-cache` becomes inconsistent across instances (invalidating `'doctors:all'` on Instance A leaves stale data on B and C), so it should be replaced with a shared external cache such as **Redis**. Second, the in-process `EventEmitter` loses pending 2-second reminder jobs if an instance crashes or restarts, so it should be replaced with a durable distributed message queue (e.g., **BullMQ/Redis, RabbitMQ, or Google Cloud Pub/Sub**). Third, the read-then-write slot-clash check suffers from a race condition when two patients hit different instances simultaneously, which must be solved at the database layer using a **partial unique index** on `{ doctorId: 1, date: 1, timeSlot: 1 }` where `status: { $ne: 'cancelled' }` (or a MongoDB transaction / distributed lock), keeping all API instances truly **stateless** and interchangeable.
