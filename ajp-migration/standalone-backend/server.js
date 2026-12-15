import dotenv from 'dotenv';
import crypto from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import pg from 'pg';
import { z } from 'zod';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();
const { Pool } = pg;

const jwtSecret =
  process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32
    ? process.env.JWT_SECRET
    : (() => {
        console.warn('[AI Studio] JWT_SECRET not set or < 32 chars — using ephemeral in-memory secret for this session.');
        return crypto.randomBytes(32).toString('hex');
      })();

const hasAdminConfig = Boolean(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length >= 14);
if (!hasAdminConfig) {
  console.warn('[AI Studio] ADMIN_EMAIL / ADMIN_PASSWORD (min 14 chars) not configured — admin bootstrap skipped.');
}

let pool = null;
let useMockStore = !process.env.DATABASE_URL;

if (process.env.DATABASE_URL) {
  try {
    const requiresSsl =
      process.env.NODE_ENV === 'production' || /sslmode=(require|verify-ca|verify-full)/i.test(process.env.DATABASE_URL);
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: requiresSsl ? { rejectUnauthorized: false } : undefined,
      max: 5,
      connectionTimeoutMillis: 10000,
    });
  } catch (err) {
    console.warn('[AI Studio] Failed to initialize PostgreSQL pool — falling back to in-memory store:', err.message);
    useMockStore = true;
  }
} else {
  console.warn('[AI Studio] DATABASE_URL not set — using seeded in-memory store.');
}

// In-memory fallback store (used when PostgreSQL is not configured or unavailable)
const mockStore = {
  admins: [],
  leaders: [],
  pressReleases: [],
  announcements: [],
  enquiries: [],
  settings: {},
  nextId: { admins: 1, leaders: 1, pressReleases: 1, announcements: 1, enquiries: 1 },
};

function seedMockStore() {
  if (mockStore.leaders.length === 0) {
    const leaders = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed/leaders.json'), 'utf8'));
    mockStore.leaders = leaders.map((item, i) => ({
      id: mockStore.nextId.leaders++,
      slug: item.slug,
      display_number: item.number,
      name: item.name,
      role: item.role,
      bio: item.bio ?? '',
      portfolio: item.portfolio ?? '',
      photo_url: item.photoUrl ?? '',
      sort_order: i,
      published: true,
      updated_at: new Date().toISOString(),
    }));
  }
  if (mockStore.pressReleases.length === 0) {
    const initial = [
      {
        release_number: '01',
        date_label: '03 OCT 2026',
        date_time: '2026-10-03',
        category: 'PARTY FOUNDATION',
        title: 'Azad Janta Party announces its founding',
        summary: 'Azad Janta Party (AJP) was officially founded on 3 October 2026 with a vision of empowerment and unity.',
        body: [
          'Azad Janta Party (AJP) was officially founded on 3 October 2026 with a vision of empowerment and unity. The foundation marks the beginning of the party’s public journey.',
          'AJP identifies economic empowerment, education reform, technological advancement and social unity as its priorities. The party says these themes express its vision for the work ahead.',
        ],
      },
      {
        release_number: '02',
        date_label: 'THE ROAD AHEAD',
        date_time: null,
        category: 'ELECTION READINESS',
        title: 'AJP outlines its election-readiness focus',
        summary: 'AJP is preparing for upcoming elections, focusing on its manifesto goals and community engagement.',
        body: [
          'Azad Janta Party is gearing up for the upcoming elections, with a focus on the goals set out in its manifesto and engagement with communities.',
          'The party’s stated focus is on preparing for the elections while bringing its manifesto goals and community engagement together in the work ahead.',
        ],
      },
    ];
    mockStore.pressReleases = initial.map((p) => ({
      id: mockStore.nextId.pressReleases++,
      ...p,
      published: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }));
  }
}

const app = express();
const isProd = process.env.NODE_ENV === 'production';
const frontendOrigins = (process.env.FRONTEND_ORIGIN || '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);
const apiBaseOrigin = (process.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');
const cookieOptions = { httpOnly: true, secure: isProd, sameSite: 'strict', path: '/api/admin', maxAge: 8 * 60 * 60 * 1000 };

app.set('trust proxy', 1);
app.use(
  helmet({
    frameguard: false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'https:', 'data:'],
        connectSrc: ["'self'", ...frontendOrigins, ...(apiBaseOrigin ? [apiBaseOrigin] : [])],
        objectSrc: ["'none'"],
        frameAncestors: null,
      },
    },
  })
);
app.use(
  cors((req, cb) => {
    const reqOrigin = req.headers.origin ? req.headers.origin.replace(/\/$/, '') : '';
    const isPublicReadRoute =
      (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') &&
      (req.path === '/api/public/content' || req.path === '/api/health');
    if (isPublicReadRoute) {
      return cb(null, { origin: true, credentials: false });
    }
    const hosts = [
      req.headers['x-forwarded-host'],
      req.headers.host,
      process.env.VERCEL_URL,
      process.env.VERCEL_PROJECT_PRODUCTION_URL,
    ]
      .flatMap((v) => String(v || '').split(','))
      .map((h) => h.trim())
      .filter(Boolean);
    const isSelfOrigin = hosts.some((h) => reqOrigin === `https://${h}` || reqOrigin === `http://${h}`);
    const allowed = !reqOrigin || frontendOrigins.length === 0 || frontendOrigins.includes(reqOrigin) || isSelfOrigin;
    return cb(null, { origin: allowed, credentials: false });
  })
);
app.get('/favicon.ico', (_req, res) => res.status(204).end());
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// Ensure schema and seed data exist before API/admin requests are handled.
app.use(async (_req, res, next) => {
  try {
    await ensureInitialized();
    next();
  } catch (err) {
    console.error('Database initialization failed:', err);
    res.status(503).json({ error: 'Database is temporarily unavailable.' });
  }
});

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false });
const enquiryLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false });
const emailSchema = z.string().trim().email().max(320);
const textSchema = (max = 5000) => z.string().trim().max(max);

async function init() {
  seedMockStore();
  if (hasAdminConfig) {
    const email = process.env.ADMIN_EMAIL.trim().toLowerCase();
    const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
    if (!mockStore.admins.some((a) => a.email === email)) {
      mockStore.admins.push({ id: mockStore.nextId.admins++, email, password_hash: hash, last_login_at: null });
    }
  }

  if (useMockStore || !pool) {
    return;
  }

  try {
    const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await pool.query(sql);
    if (hasAdminConfig) {
      const email = process.env.ADMIN_EMAIL.trim().toLowerCase();
      const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
      await pool.query(`INSERT INTO admins(email,password_hash) VALUES($1,$2) ON CONFLICT(email) DO NOTHING`, [email, hash]);
    }
    const count = await pool.query('SELECT COUNT(*)::int AS n FROM leaders');
    if (count.rows[0].n === 0) {
      const leaders = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed/leaders.json'), 'utf8'));
      for (const [i, item] of leaders.entries())
        await pool.query(
          `INSERT INTO leaders(slug,display_number,name,role,bio,portfolio,sort_order) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(slug) DO NOTHING`,
          [item.slug, item.number, item.name, item.role, item.bio ?? '', item.portfolio ?? '', i]
        );
    }
    const pressCount = await pool.query('SELECT COUNT(*)::int AS n FROM press_releases');
    if (pressCount.rows[0].n === 0) {
      for (const p of mockStore.pressReleases) {
        await pool.query(
          `INSERT INTO press_releases(release_number,date_label,date_time,category,title,summary,body) VALUES($1,$2,$3,$4,$5,$6,$7)`,
          [p.release_number, p.date_label, p.date_time, p.category, p.title, p.summary, JSON.stringify(p.body)]
        );
      }
    }
  } catch (err) {
    console.warn('[AI Studio] PostgreSQL unreachable — falling back to in-memory store:', err.message);
    useMockStore = true;
  }
}

function requireAdmin(req, res, next) {
  const token = req.cookies?.ajp_admin_session;
  if (!token) return res.status(401).json({ error: 'Administrator login required.' });
  try {
    req.admin = jwt.verify(token, jwtSecret, { issuer: 'ajp-backend', audience: 'ajp-admin' });
    return next();
  } catch {
    res.clearCookie('ajp_admin_session', { ...cookieOptions, maxAge: undefined });
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
}
const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

app.get('/api/health', (_req, res) =>
  res.json({ status: 'ok', service: 'ajp-independent-backend', storage: useMockStore ? 'memory' : 'postgres' })
);

app.get(
  '/api/public/content',
  asyncRoute(async (_req, res) => {
    if (useMockStore) {
      const now = Date.now();
      return res.json({
        leaders: mockStore.leaders
          .filter((l) => l.published !== false)
          .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
          .map((l) => ({
            slug: l.slug,
            number: l.display_number,
            name: l.name,
            role: l.role,
            bio: l.bio,
            portfolio: l.portfolio,
            photoUrl: l.photo_url,
          })),
        pressReleases: mockStore.pressReleases
          .filter((p) => p.published !== false)
          .map((p) => ({
            id: p.id,
            number: p.release_number,
            date: p.date_label,
            dateTime: p.date_time,
            category: p.category,
            title: p.title,
            copy: p.summary,
            paragraphs: p.body,
          })),
        announcements: mockStore.announcements
          .filter((a) => {
            if (!a.published) return false;
            if (a.starts_at && new Date(a.starts_at).getTime() > now) return false;
            if (a.ends_at && new Date(a.ends_at).getTime() <= now) return false;
            return true;
          })
          .map((a) => ({
            id: a.id,
            title: a.title,
            message: a.message,
            linkUrl: a.link_url,
            linkLabel: a.link_label,
          })),
        settings: { ...mockStore.settings },
      });
    }

    const [leaders, press, announcements, settings] = await Promise.all([
      pool.query('SELECT slug,display_number AS number,name,role,bio,portfolio,photo_url AS "photoUrl" FROM leaders WHERE published=true ORDER BY sort_order,id'),
      pool.query('SELECT id,release_number AS number,date_label AS date,date_time AS "dateTime",category,title,summary AS copy,body AS paragraphs FROM press_releases WHERE published=true ORDER BY COALESCE(date_time,created_at) DESC,id DESC'),
      pool.query('SELECT id,title,message,link_url AS "linkUrl",link_label AS "linkLabel" FROM announcements WHERE published=true AND (starts_at IS NULL OR starts_at<=NOW()) AND (ends_at IS NULL OR ends_at>NOW()) ORDER BY created_at DESC'),
      pool.query('SELECT setting_key,setting_value FROM site_settings'),
    ]);
    res.json({
      leaders: leaders.rows,
      pressReleases: press.rows,
      announcements: announcements.rows,
      settings: Object.fromEntries(settings.rows.map((r) => [r.setting_key, r.setting_value])),
    });
  })
);

app.post(
  '/api/enquiries',
  enquiryLimiter,
  asyncRoute(async (req, res) => {
    const schema = z.object({
      type: z.enum(['contact', 'volunteer', 'membership', 'donation']),
      name: textSchema(120).min(1),
      email: emailSchema,
      details: z.record(z.string(), z.unknown()).default({}),
      consent: z.literal(true),
      website: z.string().max(0).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Please check the form fields and consent.' });
    const { type, name, email, details } = parsed.data;
    if (useMockStore) {
      mockStore.enquiries.unshift({
        id: mockStore.nextId.enquiries++,
        enquiry_type: type,
        name,
        email,
        payload: details,
        status: 'new',
        created_at: new Date().toISOString(),
      });
    } else {
      await pool.query('INSERT INTO enquiries(enquiry_type,name,email,payload) VALUES($1,$2,$3,$4)', [type, name, email, JSON.stringify(details)]);
    }
    res.status(201).json({ success: true, message: 'Your enquiry has been received.' });
  })
);

app.post(
  '/api/admin/login',
  loginLimiter,
  asyncRoute(async (req, res) => {
    const parsed = z.object({ email: emailSchema, password: z.string().min(1).max(200) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Enter a valid email and password.' });
    const targetEmail = parsed.data.email.toLowerCase();

    let admin;
    if (useMockStore) {
      admin = mockStore.admins.find((a) => a.email === targetEmail);
    } else {
      const result = await pool.query('SELECT id,email,password_hash FROM admins WHERE email=$1', [targetEmail]);
      admin = result.rows[0];
    }

    if (!admin || !(await bcrypt.compare(parsed.data.password, admin.password_hash))) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }
    const token = jwt.sign({ sub: String(admin.id), email: admin.email }, jwtSecret, { expiresIn: '8h', issuer: 'ajp-backend', audience: 'ajp-admin' });
    res.cookie('ajp_admin_session', token, cookieOptions);
    if (useMockStore) {
      admin.last_login_at = new Date().toISOString();
    } else {
      await pool.query('UPDATE admins SET last_login_at=NOW() WHERE id=$1', [admin.id]);
    }
    res.json({ success: true, email: admin.email });
  })
);

app.post('/api/admin/logout', (_req, res) => {
  res.clearCookie('ajp_admin_session', { ...cookieOptions, maxAge: undefined });
  res.json({ success: true });
});
app.get('/api/admin/me', requireAdmin, (req, res) => res.json({ id: req.admin.sub, email: req.admin.email }));

app.get(
  '/api/admin/overview',
  requireAdmin,
  asyncRoute(async (_req, res) => {
    if (useMockStore) {
      return res.json({
        leaders: mockStore.leaders.length,
        pressReleases: mockStore.pressReleases.length,
        enquiries: mockStore.enquiries.length,
        newEnquiries: mockStore.enquiries.filter((e) => e.status === 'new').length,
      });
    }
    const [leaders, press, enquiries, unread] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS n FROM leaders'),
      pool.query('SELECT COUNT(*)::int AS n FROM press_releases'),
      pool.query('SELECT COUNT(*)::int AS n FROM enquiries'),
      pool.query("SELECT COUNT(*)::int AS n FROM enquiries WHERE status='new'"),
    ]);
    res.json({
      leaders: leaders.rows[0].n,
      pressReleases: press.rows[0].n,
      enquiries: enquiries.rows[0].n,
      newEnquiries: unread.rows[0].n,
    });
  })
);

const resourceConfig = {
  leaders: {
    table: 'leaders',
    mockKey: 'leaders',
    fields: ['slug', 'display_number', 'name', 'role', 'bio', 'portfolio', 'photo_url', 'sort_order', 'published'],
    required: ['slug', 'name'],
    order: 'sort_order ASC,id ASC',
  },
  'press-releases': {
    table: 'press_releases',
    mockKey: 'pressReleases',
    fields: ['release_number', 'date_label', 'date_time', 'category', 'title', 'summary', 'body', 'published'],
    required: ['title'],
    order: 'COALESCE(date_time,created_at) DESC,id DESC',
  },
  announcements: {
    table: 'announcements',
    mockKey: 'announcements',
    fields: ['title', 'message', 'link_url', 'link_label', 'published', 'starts_at', 'ends_at'],
    required: ['title'],
    order: 'created_at DESC,id DESC',
  },
};

function normalizeLeaderPhotoUrl(raw) {
  if (raw === undefined || raw === null) return undefined;
  const val = String(raw).trim();
  if (!val) return '';
  if (
    /^https?:\/\//i.test(val) ||
    val.startsWith('/') ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(val)
  ) {
    return val.slice(0, 750000);
  }
  return '';
}

function normalizeResource(resource, body) {
  if (resource === 'leaders')
    return pick(
      {
        ...body,
        display_number: body.number ?? body.display_number,
        photo_url: normalizeLeaderPhotoUrl(body.photoUrl ?? body.photo_url),
        sort_order: body.sort_order === '' ? 0 : body.sort_order,
      },
      resourceConfig.leaders.fields
    );
  if (resource === 'press-releases') {
    const date = body.dateTime ?? body.date_time;
    return pick(
      {
        ...body,
        release_number: body.number ?? body.release_number,
        date_label: body.date ?? body.date_label,
        date_time: date || null,
        summary: body.copy ?? body.summary,
        body: body.paragraphs ?? body.body,
      },
      resourceConfig['press-releases'].fields
    );
  }
  return pick({ ...body, starts_at: body.starts_at || null, ends_at: body.ends_at || null }, resourceConfig.announcements.fields);
}

for (const [resource, config] of Object.entries(resourceConfig)) {
  app.get(
    `/api/admin/${resource}`,
    requireAdmin,
    asyncRoute(async (_req, res) => {
      if (useMockStore) return res.json(mockStore[config.mockKey]);
      const result = await pool.query(`SELECT * FROM ${config.table} ORDER BY ${config.order}`);
      res.json(result.rows);
    })
  );
  app.post(
    `/api/admin/${resource}`,
    requireAdmin,
    asyncRoute(async (req, res) => {
      const data = normalizeResource(resource, req.body ?? {});
      for (const key of config.required) if (!data[key] || String(data[key]).trim() === '') return res.status(400).json({ error: `${key} is required.` });
      const cols = Object.keys(data);
      if (!cols.length) return res.status(400).json({ error: 'No fields provided.' });
      if (useMockStore) {
        const record = {
          id: mockStore.nextId[config.mockKey]++,
          ...data,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        mockStore[config.mockKey].push(record);
        return res.status(201).json(record);
      }
      const values = cols.map((k) => (k === 'body' ? JSON.stringify(data[k]) : data[k]));
      const result = await pool.query(
        `INSERT INTO ${config.table} (${cols.join(',')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(',')}) RETURNING *`,
        values
      );
      res.status(201).json(result.rows[0]);
    })
  );
  app.put(
    `/api/admin/${resource}/:id`,
    requireAdmin,
    asyncRoute(async (req, res) => {
      const data = normalizeResource(resource, req.body ?? {});
      const cols = Object.keys(data);
      if (!cols.length) return res.status(400).json({ error: 'No fields provided.' });
      if (useMockStore) {
        const idx = mockStore[config.mockKey].findIndex((r) => String(r.id) === String(req.params.id));
        if (idx === -1) return res.status(404).json({ error: 'Record not found.' });
        mockStore[config.mockKey][idx] = { ...mockStore[config.mockKey][idx], ...data, updated_at: new Date().toISOString() };
        return res.json(mockStore[config.mockKey][idx]);
      }
      const values = cols.map((k) => (k === 'body' ? JSON.stringify(data[k]) : data[k]));
      values.push(req.params.id);
      const result = await pool.query(
        `UPDATE ${config.table} SET ${cols.map((k, i) => `${k}=$${i + 1}`).join(',')},updated_at=NOW() WHERE id=$${values.length} RETURNING *`,
        values
      );
      if (!result.rowCount) return res.status(404).json({ error: 'Record not found.' });
      res.json(result.rows[0]);
    })
  );
  app.delete(
    `/api/admin/${resource}/:id`,
    requireAdmin,
    asyncRoute(async (req, res) => {
      if (useMockStore) {
        const idx = mockStore[config.mockKey].findIndex((r) => String(r.id) === String(req.params.id));
        if (idx === -1) return res.status(404).json({ error: 'Record not found.' });
        mockStore[config.mockKey].splice(idx, 1);
        return res.json({ success: true });
      }
      const result = await pool.query(`DELETE FROM ${config.table} WHERE id=$1`, [req.params.id]);
      if (!result.rowCount) return res.status(404).json({ error: 'Record not found.' });
      res.json({ success: true });
    })
  );
}

app.get(
  '/api/admin/enquiries',
  requireAdmin,
  asyncRoute(async (req, res) => {
    const status = ['new', 'in_progress', 'resolved', 'archived'].includes(req.query.status) ? req.query.status : null;
    if (useMockStore) {
      return res.json(status ? mockStore.enquiries.filter((e) => e.status === status) : mockStore.enquiries);
    }
    const result = status
      ? await pool.query('SELECT * FROM enquiries WHERE status=$1 ORDER BY created_at DESC', [status])
      : await pool.query('SELECT * FROM enquiries ORDER BY created_at DESC');
    res.json(result.rows);
  })
);
app.patch(
  '/api/admin/enquiries/:id',
  requireAdmin,
  asyncRoute(async (req, res) => {
    const status = z.enum(['new', 'in_progress', 'resolved', 'archived']).safeParse(req.body?.status);
    if (!status.success) return res.status(400).json({ error: 'Invalid enquiry status.' });
    if (useMockStore) {
      const entry = mockStore.enquiries.find((e) => String(e.id) === String(req.params.id));
      if (!entry) return res.status(404).json({ error: 'Enquiry not found.' });
      entry.status = status.data;
      return res.json(entry);
    }
    const result = await pool.query('UPDATE enquiries SET status=$1 WHERE id=$2 RETURNING *', [status.data, req.params.id]);
    if (!result.rowCount) return res.status(404).json({ error: 'Enquiry not found.' });
    res.json(result.rows[0]);
  })
);
app.get(
  '/api/admin/settings',
  requireAdmin,
  asyncRoute(async (_req, res) => {
    if (useMockStore) return res.json(mockStore.settings);
    const r = await pool.query('SELECT setting_key,setting_value FROM site_settings ORDER BY setting_key');
    res.json(Object.fromEntries(r.rows.map((x) => [x.setting_key, x.setting_value])));
  })
);
app.put(
  '/api/admin/settings',
  requireAdmin,
  asyncRoute(async (req, res) => {
    const parsed = z.record(z.string().min(1).max(80), z.unknown()).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid settings.' });
    if (useMockStore) {
      Object.assign(mockStore.settings, parsed.data);
      return res.json({ success: true });
    }
    for (const [key, value] of Object.entries(parsed.data))
      await pool.query(
        'INSERT INTO site_settings(setting_key,setting_value) VALUES($1,$2) ON CONFLICT(setting_key) DO UPDATE SET setting_value=EXCLUDED.setting_value,updated_at=NOW()',
        [key, JSON.stringify(value)]
      );
    res.json({ success: true });
  })
);

app.get('/admin', (_req, res) => res.sendFile(path.join(__dirname, 'public/admin.html')));

// Serve built frontend SPA when present
const frontendDistDir = path.resolve(__dirname, '..', 'frontend', 'dist');
if (fs.existsSync(frontendDistDir)) {
  app.use(express.static(frontendDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(frontendDistDir, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

// Initialize once per serverless instance. Vercel may reuse an instance across requests.
let initialization;
export function ensureInitialized() {
  if (!initialization) {
    initialization = init().catch((err) => {
      initialization = undefined; // allow retry if Neon is temporarily unavailable
      throw err;
    });
  }
  return initialization;
}

// Export the Express app for Vercel's Node.js Function runtime.
export default app;

// Local development only.
if (process.env.VERCEL !== '1') {
  const port = Number(process.env.PORT || 3000);
  ensureInitialized()
    .then(() => app.listen(port, '0.0.0.0', () => console.log(`AJP independent backend listening on ${port}`)))
    .catch((err) => {
      console.error('Startup failed:', err);
      process.exit(1);
    });
}
