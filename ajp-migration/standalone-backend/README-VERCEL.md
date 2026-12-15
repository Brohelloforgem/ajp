# AJP standalone backend — Vercel deployment

This Express + PostgreSQL backend is adapted for Vercel Node.js Functions. The admin console is served at `/admin`.

## Deploy
1. Import the repository into Vercel.
2. Set Root Directory to `ajp-migration/standalone-backend` if importing the full migration repository.
3. Set Framework Preset to **Other**.
4. Add the environment variables below for Production (and Preview if required).
5. Deploy. Check `/api/health` and `/admin`.

## Required Vercel environment variables
- `DATABASE_URL`: Neon PostgreSQL connection string for the production branch.
- `JWT_SECRET`: newly generated random secret, at least 32 characters.
- `ADMIN_EMAIL`: admin login email.
- `ADMIN_PASSWORD`: unique admin password, at least 14 characters.
- `FRONTEND_ORIGIN`: exact Netlify origin, e.g. `https://your-site.netlify.app`.
- `NODE_ENV`: `production`.

Do not put database credentials or secrets in Netlify.

## Netlify frontend variable
Set `VITE_API_BASE_URL` to the Vercel backend origin, e.g. `https://your-backend.vercel.app` (no trailing slash), then redeploy Netlify.

## Database initialization
On the first successful backend request, the backend runs `schema.sql` and seeds initial data. The admin account is created if it does not already exist. Changing `ADMIN_PASSWORD` later does not overwrite an existing password hash.

## Local development
Run `npm install`, create `.env` from `.env.example`, then run `npm run dev`.

## Notes
Vercel may create multiple serverless instances; the PostgreSQL pool is limited to 5 connections per instance. The `/admin` dashboard is served from the backend domain. This package has not been live-tested against your Neon project; verify health, public content, form submission, admin login and CRUD after deployment.
