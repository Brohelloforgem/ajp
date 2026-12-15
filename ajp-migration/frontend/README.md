# AJP Independent Frontend

This is the public React + Vite website for Azad Janta Party. It is separated from the independent Express/PostgreSQL backend in `../standalone-backend`.

## Local development

1. Install Node.js 22 or newer.
2. Copy `.env.example` to `.env` and set `VITE_API_BASE_URL` to your backend origin (for local backend use `http://localhost:3000`).
3. Run `npm install`, then `npm run dev`.
4. Build with `npm run build`; output is written to `dist/`.

If the backend is unavailable, the site falls back to the leadership and press content bundled with the original website export. Enquiry forms require the backend to be available.

## Netlify deployment

This folder includes `netlify.toml`, which configures the build and single-page-app route fallback.

When deploying this combined migration repository to Netlify, configure:

- Base directory: `frontend`
- Build command: `npm run build`
- Publish directory: `dist`
- Environment variable: `VITE_API_BASE_URL=https://YOUR-BACKEND.onrender.com`

If deploying from a separate repository containing only the contents of this `frontend/` folder, leave Base directory blank and use the same build command and publish directory.

The backend must set `FRONTEND_ORIGIN` to the exact deployed Netlify site origin, including `https://` and without a trailing slash (for example, `https://your-site.netlify.app`). If you attach a custom domain, update `FRONTEND_ORIGIN` to that domain too.

## Admin console

The administrator console is served by the backend at `https://YOUR-BACKEND.onrender.com/admin`. It is not part of the public frontend bundle.
