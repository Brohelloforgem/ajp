import 'dotenv/config';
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
const { Pool } = pg;
const required = ['DATABASE_URL', 'JWT_SECRET', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'];
for (const key of required) if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);
if (process.env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters.');
if (process.env.ADMIN_PASSWORD.length < 14) throw new Error('ADMIN_PASSWORD must be at least 14 characters.');

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined, max: 5 });
const app = express();
const isProd = process.env.NODE_ENV === 'production';
const frontendOrigin = process.env.FRONTEND_ORIGIN;
const cookieOptions = { httpOnly: true, secure: isProd, sameSite: 'strict', path: '/api/admin', maxAge: 8 * 60 * 60 * 1000 };

app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'", "'unsafe-inline'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'https:', 'data:'], connectSrc: ["'self'", ...(frontendOrigin ? [frontendOrigin] : [])], objectSrc: ["'none'"], frameAncestors: ["'none'"] } } }));
app.use(cors({ origin(origin, cb) { if (!origin || !frontendOrigin || origin === frontendOrigin) return cb(null, true); return cb(new Error('Origin not allowed')); }, credentials: false }));
app.use(express.json({ limit: '256kb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// Ensure schema and seed data exist before API/admin requests are handled.
app.use(async (_req, res, next) => {
  try { await ensureInitialized(); next(); }
  catch (err) { console.error('Database initialization failed:', err); res.status(503).json({ error: 'Database is temporarily unavailable.' }); }
});

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false });
const enquiryLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false });
const emailSchema = z.string().trim().email().max(320);
const textSchema = (max = 5000) => z.string().trim().max(max);

async function init() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(sql);
  const email = process.env.ADMIN_EMAIL.trim().toLowerCase();
  const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
  await pool.query(`INSERT INTO admins(email,password_hash) VALUES($1,$2) ON CONFLICT(email) DO NOTHING`, [email, hash]);
  const count = await pool.query('SELECT COUNT(*)::int AS n FROM leaders');
  if (count.rows[0].n === 0) {
    const leaders = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed/leaders.json'), 'utf8'));
    for (const [i, item] of leaders.entries()) await pool.query(
      `INSERT INTO leaders(slug,display_number,name,role,bio,portfolio,sort_order) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(slug) DO NOTHING`,
      [item.slug, item.number, item.name, item.role, item.bio ?? '', item.portfolio ?? '', i]
    );
  }
  const pressCount = await pool.query('SELECT COUNT(*)::int AS n FROM press_releases');
  if (pressCount.rows[0].n === 0) {
    const initial = [
      { release_number:'01', date_label:'03 OCT 2026', date_time:'2026-10-03', category:'PARTY FOUNDATION', title:'Azad Janta Party announces its founding', summary:'Azad Janta Party (AJP) was officially founded on 3 October 2026 with a vision of empowerment and unity.', body:['Azad Janta Party (AJP) was officially founded on 3 October 2026 with a vision of empowerment and unity. The foundation marks the beginning of the party’s public journey.','AJP identifies economic empowerment, education reform, technological advancement and social unity as its priorities. The party says these themes express its vision for the work ahead.'] },
      { release_number:'02', date_label:'THE ROAD AHEAD', date_time:null, category:'ELECTION READINESS', title:'AJP outlines its election-readiness focus', summary:'AJP is preparing for upcoming elections, focusing on its manifesto goals and community engagement.', body:['Azad Janta Party is gearing up for the upcoming elections, with a focus on the goals set out in its manifesto and engagement with communities.','The party’s stated focus is on preparing for the elections while bringing its manifesto goals and community engagement together in the work ahead.'] }
    ];
    for (const p of initial) await pool.query(`INSERT INTO press_releases(release_number,date_label,date_time,category,title,summary,body) VALUES($1,$2,$3,$4,$5,$6,$7)`, [p.release_number,p.date_label,p.date_time,p.category,p.title,p.summary,JSON.stringify(p.body)]);
  }
}

function requireAdmin(req, res, next) {
  const token = req.cookies?.ajp_admin_session;
  if (!token) return res.status(401).json({ error: 'Administrator login required.' });
  try { req.admin = jwt.verify(token, process.env.JWT_SECRET, { issuer: 'ajp-backend', audience: 'ajp-admin' }); return next(); }
  catch { res.clearCookie('ajp_admin_session', { ...cookieOptions, maxAge: undefined }); return res.status(401).json({ error: 'Session expired. Please sign in again.' }); }
}
const asyncRoute = fn => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);
const pick = (obj, keys) => Object.fromEntries(keys.filter(k => obj[k] !== undefined).map(k => [k,obj[k]]));

app.get('/api/health', (_req,res) => res.json({ status:'ok', service:'ajp-independent-backend' }));
app.get('/api/public/content', asyncRoute(async (_req,res) => {
  const [leaders, press, announcements, settings] = await Promise.all([
    pool.query('SELECT slug,display_number AS number,name,role,bio,portfolio,photo_url AS "photoUrl" FROM leaders WHERE published=true ORDER BY sort_order,id'),
    pool.query('SELECT id,release_number AS number,date_label AS date,date_time AS "dateTime",category,title,summary AS copy,body AS paragraphs FROM press_releases WHERE published=true ORDER BY COALESCE(date_time,created_at) DESC,id DESC'),
    pool.query("SELECT id,title,message,link_url AS \"linkUrl\",link_label AS \"linkLabel\" FROM announcements WHERE published=true AND (starts_at IS NULL OR starts_at<=NOW()) AND (ends_at IS NULL OR ends_at>NOW()) ORDER BY created_at DESC"),
    pool.query('SELECT setting_key,setting_value FROM site_settings')
  ]);
  res.json({ leaders:leaders.rows, pressReleases:press.rows, announcements:announcements.rows, settings:Object.fromEntries(settings.rows.map(r=>[r.setting_key,r.setting_value])) });
}));

app.post('/api/enquiries', enquiryLimiter, asyncRoute(async (req,res) => {
  const schema = z.object({ type:z.enum(['contact','volunteer','membership','donation']), name:textSchema(120).min(1), email:emailSchema, details:z.record(z.string(), z.unknown()).default({}), consent:z.literal(true), website:z.string().max(0).optional().default('') });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error:'Please check the form fields and consent.' });
  const {type,name,email,details} = parsed.data;
  await pool.query('INSERT INTO enquiries(enquiry_type,name,email,payload) VALUES($1,$2,$3,$4)', [type,name,email,JSON.stringify(details)]);
  res.status(201).json({ success:true, message:'Your enquiry has been received.' });
}));

app.post('/api/admin/login', loginLimiter, asyncRoute(async (req,res) => {
  const parsed = z.object({ email:emailSchema, password:z.string().min(1).max(200) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error:'Enter a valid email and password.' });
  const result = await pool.query('SELECT id,email,password_hash FROM admins WHERE email=$1', [parsed.data.email.toLowerCase()]);
  const admin = result.rows[0];
  if (!admin || !(await bcrypt.compare(parsed.data.password,admin.password_hash))) return res.status(401).json({ error:'Incorrect email or password.' });
  const token = jwt.sign({ sub:String(admin.id), email:admin.email }, process.env.JWT_SECRET, { expiresIn:'8h', issuer:'ajp-backend', audience:'ajp-admin' });
  res.cookie('ajp_admin_session',token,cookieOptions);
  await pool.query('UPDATE admins SET last_login_at=NOW() WHERE id=$1',[admin.id]);
  res.json({ success:true, email:admin.email });
}));
app.post('/api/admin/logout', (_req,res) => { res.clearCookie('ajp_admin_session',{...cookieOptions,maxAge:undefined}); res.json({success:true}); });
app.get('/api/admin/me', requireAdmin, (req,res) => res.json({ id:req.admin.sub,email:req.admin.email }));

app.get('/api/admin/overview', requireAdmin, asyncRoute(async (_req,res) => {
  const [leaders,press,enquiries,unread] = await Promise.all([
    pool.query('SELECT COUNT(*)::int AS n FROM leaders'), pool.query('SELECT COUNT(*)::int AS n FROM press_releases'), pool.query('SELECT COUNT(*)::int AS n FROM enquiries'), pool.query("SELECT COUNT(*)::int AS n FROM enquiries WHERE status='new'")
  ]);
  res.json({ leaders:leaders.rows[0].n,pressReleases:press.rows[0].n,enquiries:enquiries.rows[0].n,newEnquiries:unread.rows[0].n });
}));

const resourceConfig = {
  leaders: { table:'leaders', fields:['slug','display_number','name','role','bio','portfolio','photo_url','sort_order','published'], required:['slug','name'], order:'sort_order ASC,id ASC' },
  'press-releases': { table:'press_releases', fields:['release_number','date_label','date_time','category','title','summary','body','published'], required:['title'], order:'COALESCE(date_time,created_at) DESC,id DESC' },
  announcements: { table:'announcements', fields:['title','message','link_url','link_label','published','starts_at','ends_at'], required:['title'], order:'created_at DESC,id DESC' }
};
function normalizeResource(resource, body) {
  if (resource === 'leaders') return pick({ ...body, display_number:body.number ?? body.display_number, photo_url:body.photoUrl ?? body.photo_url, sort_order:body.sort_order === '' ? 0 : body.sort_order }, resourceConfig.leaders.fields);
  if (resource === 'press-releases') { const date = body.dateTime ?? body.date_time; return pick({ ...body, release_number:body.number ?? body.release_number, date_label:body.date ?? body.date_label, date_time:date || null, summary:body.copy ?? body.summary, body:body.paragraphs ?? body.body }, resourceConfig['press-releases'].fields); }
  return pick({ ...body, starts_at:body.starts_at || null, ends_at:body.ends_at || null }, resourceConfig.announcements.fields);
}
for (const [resource, config] of Object.entries(resourceConfig)) {
  app.get(`/api/admin/${resource}`, requireAdmin, asyncRoute(async (_req,res) => { const result=await pool.query(`SELECT * FROM ${config.table} ORDER BY ${config.order}`); res.json(result.rows); }));
  app.post(`/api/admin/${resource}`, requireAdmin, asyncRoute(async (req,res) => {
    const data=normalizeResource(resource,req.body ?? {});
    for (const key of config.required) if (!data[key] || String(data[key]).trim()==='') return res.status(400).json({error:`${key} is required.`});
    const cols=Object.keys(data); if (!cols.length) return res.status(400).json({error:'No fields provided.'});
    const values=cols.map(k => k==='body' ? JSON.stringify(data[k]) : data[k]);
    const result=await pool.query(`INSERT INTO ${config.table} (${cols.join(',')}) VALUES (${cols.map((_,i)=>`$${i+1}`).join(',')}) RETURNING *`,values);
    res.status(201).json(result.rows[0]);
  }));
  app.put(`/api/admin/${resource}/:id`, requireAdmin, asyncRoute(async (req,res) => {
    const data=normalizeResource(resource,req.body ?? {}); const cols=Object.keys(data);
    if (!cols.length) return res.status(400).json({error:'No fields provided.'});
    const values=cols.map(k => k==='body' ? JSON.stringify(data[k]) : data[k]); values.push(req.params.id);
    const result=await pool.query(`UPDATE ${config.table} SET ${cols.map((k,i)=>`${k}=$${i+1}`).join(',')},updated_at=NOW() WHERE id=$${values.length} RETURNING *`,values);
    if (!result.rowCount) return res.status(404).json({error:'Record not found.'}); res.json(result.rows[0]);
  }));
  app.delete(`/api/admin/${resource}/:id`, requireAdmin, asyncRoute(async (req,res) => { const result=await pool.query(`DELETE FROM ${config.table} WHERE id=$1`,[req.params.id]); if (!result.rowCount) return res.status(404).json({error:'Record not found.'}); res.json({success:true}); }));
}
app.get('/api/admin/enquiries', requireAdmin, asyncRoute(async (req,res) => {
  const status = ['new','in_progress','resolved','archived'].includes(req.query.status) ? req.query.status : null;
  const result = status ? await pool.query('SELECT * FROM enquiries WHERE status=$1 ORDER BY created_at DESC',[status]) : await pool.query('SELECT * FROM enquiries ORDER BY created_at DESC');
  res.json(result.rows);
}));
app.patch('/api/admin/enquiries/:id', requireAdmin, asyncRoute(async (req,res) => {
  const status=z.enum(['new','in_progress','resolved','archived']).safeParse(req.body?.status);
  if (!status.success) return res.status(400).json({error:'Invalid enquiry status.'});
  const result=await pool.query('UPDATE enquiries SET status=$1 WHERE id=$2 RETURNING *',[status.data,req.params.id]);
  if (!result.rowCount) return res.status(404).json({error:'Enquiry not found.'}); res.json(result.rows[0]);
}));
app.get('/api/admin/settings', requireAdmin, asyncRoute(async (_req,res) => { const r=await pool.query('SELECT setting_key,setting_value FROM site_settings ORDER BY setting_key'); res.json(Object.fromEntries(r.rows.map(x=>[x.setting_key,x.setting_value]))); }));
app.put('/api/admin/settings', requireAdmin, asyncRoute(async (req,res) => {
  const parsed=z.record(z.string().min(1).max(80),z.unknown()).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({error:'Invalid settings.'});
  for (const [key,value] of Object.entries(parsed.data)) await pool.query('INSERT INTO site_settings(setting_key,setting_value) VALUES($1,$2) ON CONFLICT(setting_key) DO UPDATE SET setting_value=EXCLUDED.setting_value,updated_at=NOW()',[key,JSON.stringify(value)]);
  res.json({success:true});
}));

app.get('/admin', (_req,res) => res.sendFile(path.join(__dirname,'public/admin.html')));
app.use((err, _req, res, _next) => { console.error(err); res.status(500).json({error:'An unexpected server error occurred.'}); });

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
    .catch(err => { console.error('Startup failed:', err); process.exit(1); });
}
