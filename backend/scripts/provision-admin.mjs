import pg from 'pg';
import { createHash, randomBytes, scrypt as scryptCb } from 'node:crypto';
import { promisify } from 'node:util';

const { Pool } = pg;
const scrypt = promisify(scryptCb);

const databaseUrl = process.env.DATABASE_URL?.trim();
const nodeEnv = process.env.NODE_ENV ?? 'development';
const demoMode = process.env.DEMO_MODE === 'true';
const demoProjectRef = (process.env.DEMO_PROJECT_REF ?? '').trim();
let databaseIdentity = '';
try {
  const parsedDatabaseUrl = new URL(databaseUrl || '');
  databaseIdentity = `${parsedDatabaseUrl.hostname} ${decodeURIComponent(parsedDatabaseUrl.username)}`.toLowerCase();
} catch {}
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD ?? '';

if (!databaseUrl) {
  console.error('DATABASE_URL is required.');
  process.exit(1);
}
if (demoMode && (!/^[a-z0-9]{20}$/.test(demoProjectRef) || !databaseIdentity.includes(demoProjectRef) || process.env.JWT_SECRET?.trim())) {
  console.error('Demo admin provisioning requires the isolated demo database and must not receive JWT_SECRET.');
  process.exit(1);
}
if (nodeEnv === 'production' && !demoMode && process.env.ALLOW_PRODUCTION_ADMIN_PROVISIONING !== 'YES') {
  console.error('Production admin provisioning requires ALLOW_PRODUCTION_ADMIN_PROVISIONING=YES.');
  process.exit(1);
}
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('ADMIN_EMAIL must be a valid email address.');
  process.exit(1);
}
if (password.length < 12) {
  console.error('ADMIN_PASSWORD must be at least 12 characters.');
  process.exit(1);
}

const salt = randomBytes(16).toString('hex');
const derived = await scrypt(password, salt, 64);
const passwordHash = `scrypt$${salt}$${Buffer.from(derived).toString('hex')}`;

const pool = new Pool({
  connectionString: databaseUrl,
  ssl: databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1')
    ? undefined
    : { rejectUnauthorized: false }
});

try {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const existing = await client.query('select id from public.admin_users where lower(email)=lower($1) limit 1 for update', [email]);
    if (existing.rowCount) {
      console.log('The configured administrator already exists; no credentials were changed.');
    } else {
      const anyAdmin = await client.query('select id from public.admin_users limit 1');
      if (anyAdmin.rowCount) throw new Error('An administrator already exists. Use the admin Security flow to change credentials or add staff.');
      const inserted = await client.query(
        'insert into public.admin_users(email,password_hash,role) values($1,$2,\'super_admin\') returning id,email,is_active,role,created_at',
        [email, passwordHash]
      );
      console.log(`Admin account provisioned: ${inserted.rows[0].email}`);
      console.log('Credentials are stored as a scrypt password hash; the plaintext password was not written to the database.');
    }
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
} finally {
  await pool.end();
}
