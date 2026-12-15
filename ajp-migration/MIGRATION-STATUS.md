# AJP Manus-removal migration status

## Findings from the supplied source archive

- The source is a React + Vite frontend with an Express/tRPC starter backend.
- The original `server/routers.ts` only had basic auth/system routes; the AJP CMS feature routers were not implemented.
- The original database schema only contained a `users` table keyed by Manus `openId`.
- The public homepage hardcoded 10 leadership records and two press releases.
- Volunteer, membership and donation forms posted directly to FormSubmit.

## Changes in this migration package

- Added an independent Express + PostgreSQL backend with no Manus OAuth or Manus API calls.
- Added an administrator login using bcrypt password hashing and an HTTP-only session cookie.
- Added admin management for leadership profiles, press releases and announcements.
- Added enquiry storage and enquiry status management.
- Added basic site settings storage.
- Seeded the 10 leadership entries and two press releases from the uploaded source.
- Updated the public React frontend to load leaders, press releases and announcements from the new API.
- Updated volunteer, membership and donation forms to submit to the new API instead of FormSubmit.
- Removed Manus runtime imports, Manus debug Vite plugin and Manus-only active app files from the frontend.

## Not yet verified

- Dependencies have not been installed and a production build has not been run in this environment.
- The PostgreSQL service has not been provisioned, so database startup and CRUD have not been tested against a live database.
- No hosting provider deployment has been performed.
- No existing live data or user accounts have been migrated. The original export did not include a populated CMS database.
- Optional AI, voice, file storage and other platform-specific capabilities were not reimplemented. They are not used by the active public routes in this frontend package.

## Production cutover checklist

1. Deploy PostgreSQL and the backend with unique secrets.
2. Deploy the frontend with `VITE_API_BASE_URL` set to the backend origin.
3. Set the backend `FRONTEND_ORIGIN` to the exact frontend origin.
4. Test `/api/health`, `/api/public/content`, admin sign-in, create/edit/delete, and all enquiry forms.
5. Review privacy notice and retention policy before accepting real enquiries.
6. Only after tests pass, point the public domain to the new frontend.
