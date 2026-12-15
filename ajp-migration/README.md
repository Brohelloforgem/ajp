# AJP Independent Website Migration

This package contains two deployable applications:

- `frontend/` — React + Vite public website. It reads public content from the new API and sends volunteer, membership and donation enquiries to the new backend. Bundled content remains as a fallback if the public content API is temporarily unavailable.
- `standalone-backend/` — Manus-independent Express + PostgreSQL API and same-origin admin console at `/admin`.

## Deployment order

1. Create a PostgreSQL database (for example, on Neon).
2. Deploy `standalone-backend/` as a Docker Web Service on Render. Set `DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `FRONTEND_ORIGIN`, and `NODE_ENV=production`.
3. Open the backend `/api/health` endpoint. Then sign in at `/admin` using the admin email/password configured in the hosting environment.
4. Deploy `frontend/` to Netlify. The included `frontend/netlify.toml` configures `npm run build`, publishes `dist`, and adds a single-page-app route fallback. Set Netlify base directory to `frontend` when deploying from the combined migration repository, and set `VITE_API_BASE_URL` to the backend origin.
5. Confirm `FRONTEND_ORIGIN` in the backend exactly matches the deployed Netlify site origin.
6. Test public content, leadership profile pages, all enquiry forms, admin CRUD and enquiry status updates before changing the production domain.

## Important

- Do not commit `.env` files, database credentials, JWT secrets or admin passwords.
- The first admin account is bootstrapped from `ADMIN_EMAIL` and `ADMIN_PASSWORD`; set these in the hosting dashboard.
- The admin page is served from the backend origin (`/admin`) so the HTTP-only session cookie is first-party.
- Existing public frontend design and local image assets are retained.
- Optional Manus-powered AI, voice, managed storage and OAuth features have been removed from the frontend source. They have not been reimplemented; the existing public site did not expose those features in its active routes.
- No deployment has been performed and no external account or live website has been changed.
