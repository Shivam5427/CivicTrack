# CivicTrack — Project Documentation

AI-Powered Public Infrastructure Transparency & Grievance Management System.
**All projects, budgets, contractors and complaints are fictional demo data (Chandigarh).**

## 1. Architecture & key decisions
| Layer | Choice | Why |
|---|---|---|
| Frontend | React 19, TypeScript (strict), Vite, Tailwind v4, shadcn/ui, React Router, TanStack Query, Recharts, Leaflet + OpenStreetMap | As requested |
| API + AI service | Python FastAPI (single service), pandas/numpy, scikit-learn | One deployable unit; AI runs next to the data |
| Database | **Your Supabase PostgreSQL** via transaction pooler (SQLAlchemy async + asyncpg), migrations with Alembic | As requested |
| Auth | **Clerk auth (managed sign-in)** — email+password and Google | Managed, production-ready; Supabase Auth is not covered by the platform's verified Supabase integration |
| Image storage | Backend file storage (`POST /api/files`, metadata in `files` table) | Supabase Storage not covered by the verified integration — see Limitations |
| Permissions | Enforced in FastAPI on every request (role read from DB, never from the client) **plus** Supabase RLS lockdown | Backend is the only data path |

**RLS strategy:** Supabase publishes every `public` table through its REST API to anyone holding the anon key. Migration
`b7c1e2a9f001` enables RLS on all 15 tables and revokes all privileges from `anon`/`authenticated`, so that surface is
closed (verified: `permission denied`). Row-level rules (own complaints only, own department only, admin-only budgets)
live in the API's authorization checks.

## 2. Database schema & migrations
`backend/models_db.py` (SQLAlchemy models) · `backend/alembic/versions/40d79796fd50_*` (tables, FKs, indexes) ·
`backend/alembic/versions/b7c1e2a9f001_rls_and_checks.py` (RLS + CHECK constraints).
Tables: departments, contractors, users, projects, project_budgets (append-only budget ledger), project_updates, project_images,
complaints, complaint_images, assignments, status_history, comments, verifications, files. UUID string keys, timestamptz, Numeric(18,2) money.

```bash
cd backend
python -m alembic upgrade head      # apply schema to Supabase
python seed.py                      # demo data (python seed.py --reset to reseed)
```

## 3. API reference (all under `/api`; interactive docs at `/docs` on the backend)
| Method & path | Who | Purpose |
|---|---|---|
| GET /projects?status&department_id&q&page | public | Paginated projects |
| GET /projects/{id} | public | Detail + updates, budget ledger, photos, linked complaints |
| POST /projects · PATCH /projects/{id} | admin | Create / edit (budget changes appended to ledger) |
| POST /projects/{id}/budgets | admin | Sanctioned / revised / reported-expenditure record (+ source doc URL) |
| POST /projects/{id}/updates · /images | admin, official (own dept) | Progress note / photo (before/during/after) |
| GET /complaints?status&category&mine&page | public (`mine` needs sign-in) | Paginated complaints |
| GET /complaints/{id} | public | Detail + history, comments, photos, verifications |
| POST /complaints | signed-in | File a complaint (AI category/priority stored server-side) |
| PATCH /complaints/{id} | owner while `submitted`; admin (priority override) | Edit |
| POST /complaints/{id}/assign | admin | Assign department/official |
| POST /complaints/{id}/status | admin; official (own dept: assigned→in_progress→resolved) | Status change (resolution note required) |
| POST /complaints/{id}/verify | complaint owner | verified / not_resolved (reopens) |
| POST /complaints/{id}/comments · /images | signed-in | Comment; evidence (owner) / resolution (dept) photo |
| POST /files · GET /files/{id} | signed-in · public | Image upload (JPEG/PNG/WebP/HEIC ≤ 6 MB) / serve |
| POST /ai/classify · GET /ai/alerts · GET /ai/model-info | signed-in · public · public | AI |
| GET /dashboard · GET/PATCH /users/me | signed-in | Role-shaped dashboard; profile |
| GET /users · PATCH /users/{user_id} | admin | User & role management |
| GET/POST/PATCH /departments, /contractors | public read, admin write | Directories |

## 4. AI/ML implementation (`backend/ai_engine.py`)
- **Complaint classification:** TF-IDF (1–2 grams) + Logistic Regression trained on a small, clearly-labelled demo corpus (41 sentences).
  Returns category, confidence, top contributing terms. Below 35% confidence it **falls back to transparent keyword rules and says so**
  (`method` field). It is a demo-grade model, not a validated production classifier — retrain on real labelled complaints.
- **Priority suggestion:** configurable rule engine (critical hazard keywords → high-risk keywords → category default). Admin override is recorded (`priority_source=admin`).
- **Delay detection:** implied progress (elapsed/total days) vs reported progress, plus overdue days → severity.
- **Budget anomalies:** spend > budget, high spend vs low physical progress, revision ≥ 25% over sanction, z-score outliers of utilisation. Labelled "requires human review — not a finding of wrongdoing".
- **Recurring complaints:** same-category complaints clustered within 500 m (haversine + union-find), ≥ 3 → hotspot alert.
Every alert carries an `explanation` with the exact numbers that triggered it.

## 5. Environment variables (backend; never in frontend code)
| Name | Purpose |
|---|---|
| DATABASE_URL | Supabase **transaction pooler** URI (port 6543) — set via the platform's secure secrets card |
| CLERK_PUBLISHABLE_KEY / CLERK_SECRET_KEY | Managed by Clerk (sign-in) |
| ADMIN_EMAIL | First administrator email(s), comma-separated |
The frontend only calls relative `/api/...` paths; no keys are bundled.

## 6. Logins
- **Owner / admin:** sign up at `/sign-up` with **shivamkumar5427f@gmail.com** (email+password or Google) → admin automatically.
- **Department officials:** any user signs up (becomes Citizen) → admin promotes them in Settings and picks their department.
- Test accounts for automated testing: see `memory/test_credentials.md`.

## 7. Testing performed (preview environment)
- API smoke: 50+ checks incl. full lifecycle (citizen files → admin assigns → official progresses/resolves → citizen rejects resolution → reopened) and denials
  (other citizen edit 403, citizen budget/project/role/assign 403, official outside dept 403, official skipping steps 403, no token 401, validation 422).
- Supabase RLS verified with `SET ROLE anon/authenticated` → permission denied on read and update.
- Browser passes on the public URL (desktop + 390px mobile): landing, sign-in, citizen dashboard, AI-assisted complaint submission with map pin, complaint detail,
  map (39 markers), admin dashboard, AI analytics explanations, budgets — 0 console errors / failed requests on the final pass.

## 8. Deployment
Use the platform's **Deploy** button: it builds the frontend, runs the FastAPI service, promotes auth to a production instance and keeps
`DATABASE_URL` / `ADMIN_EMAIL` as live secrets. The same Supabase database is used (migrations already applied). After deploy, sign up again on the live URL
(preview and live auth users are separate).

## 9. Known limitations
- Images are stored on the backend's disk, not Supabase Storage; uploads can be lost if the server's storage is reset. Moving them to Supabase Storage (needs your service-role key) is a recommended next step.
- The classifier is trained on demo sentences; accuracy on real complaints is unvalidated.
- Supabase Auth is not used (Clerk authentication instead); row-level rules are enforced in the API, with RLS closing direct database access.
- Notifications are in-app (AI alert bell); no email/SMS notifications yet.
- Map location search uses the public OpenStreetMap Nominatim service (rate-limited).
- The live deployment has **not** been performed or tested yet; everything above was tested on the preview URL.
