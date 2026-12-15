# AJP Independent Backend (Migration Phase 1)

This is a standalone Node.js/Express + PostgreSQL backend scaffold created from the uploaded AJP source export. It does not call Manus services or use Manus OAuth. It seeds the 10 leadership entries and the two press releases found in the supplied source data.

## Included

- PostgreSQL schema for administrator accounts, leaders, press releases, announcements, enquiries, and site settings.
- First administrator bootstrapped from `ADMIN_EMAIL` and `ADMIN_PASSWORD` environment variables. The password is hashed with bcrypt; the raw password is not stored.
- Admin login with an HTTP-only, same-site cookie and an 8-hour signed session.
- Rate-limited admin login and public enquiry submission.
- Admin page at `/admin` with create/edit/delete for leaders, press releases and announcements; enquiry status management; basic site settings.
- Public read endpoint at `/api/public/content` and health endpoint at `/api/health`.
- Seed data copied from `client/src/data/leaders.json` and the press release literals in `client/src/pages/Home.tsx`.

## Important scope note

This is **Phase 1: the independent backend and its admin console**. The existing AJP public React site is not yet wired to read from `/api/public/content` or submit forms to `/api/enquiries`. Its current leadership and press content are still bundled in the frontend, and its forms still call FormSubmit. Do not consider the whole Manus removal complete until the frontend integration phase is done and tested.

The backend does not include file/image uploads, email delivery, payment processing, AI features, or a public registration flow. It does not migrate any existing Manus user accounts or data. The first admin is created only from deployment environment variables.

## Run locally

1. Install Node.js 22 or newer and PostgreSQL.
2. Copy `.env.example` to `.env` and set the values.
3. From this folder run `npm install`.
4. Run `npm start`.
5. Open `http://localhost:3000/admin`.

The schema is applied automatically at startup. On an empty database, the ten supplied leadership entries and two supplied press releases are seeded automatically. The admin account is created if the configured email does not already exist.

## Deploy on Render

1. Create a PostgreSQL database with an external provider such as Neon. Copy its pooled or direct PostgreSQL connection string, including SSL parameters required by that provider.
2. Put this `standalone-backend` folder in its own GitHub repository (or configure Render's root directory to this folder).
3. In Render, create a Web Service from that repository. Use Docker and this folder's `Dockerfile`.
4. Add environment variables from `.env.example` in Render. Use a long unique `JWT_SECRET` (Render can generate one), a unique `ADMIN_PASSWORD` of at least 14 characters, your admin email, database URL, and the exact public frontend origin.
5. Deploy. Verify `/api/health`, then visit `/admin` and sign in.

Do not commit `.env`, database credentials, JWT secrets, or the administrator password. If a secret has ever been exposed, rotate it.

## API

Public:
- `GET /api/health`
- `GET /api/public/content`
- `POST /api/enquiries` with `{ "type": "volunteer|membership|donation|contact", "name": "...", "email": "...", "details": {}, "consent": true, "website": "" }`

Admin (HTTP-only cookie session; sign in at `/admin`):
- `POST /api/admin/login`
- `POST /api/admin/logout`
- `GET /api/admin/me`
- `GET /api/admin/overview`
- CRUD `/api/admin/leaders`
- CRUD `/api/admin/press-releases`
- CRUD `/api/admin/announcements`
- `GET /api/admin/enquiries`, `PATCH /api/admin/enquiries/:id`
- `GET /api/admin/settings`, `PUT /api/admin/settings`

## Frontend integration still required

Set a public frontend environment variable such as `VITE_API_BASE_URL=https://YOUR-BACKEND.onrender.com` and update the React app to fetch `GET /api/public/content`. Update the volunteer/membership/donation forms to `POST /api/enquiries`. The frontend should never receive the database URL, JWT secret, or admin password. Keep admin sign-in on the backend's same-origin `/admin` page so its HTTP-only cookie remains first-party.
