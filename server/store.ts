import { createHash } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import postgres from 'postgres'
import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3'

export const digest = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex')
const sql = process.env.DATABASE_URL
  ? postgres(process.env.DATABASE_URL, { prepare: false, max: 4 })
  : null
const bucket = process.env.S3_BUCKET
const s3 = bucket
  ? new S3Client({
      region: process.env.AWS_REGION ?? 'auto',
      endpoint: process.env.S3_ENDPOINT,
      forcePathStyle: true,
    })
  : null
function local() {
  mkdirSync('.data', { recursive: true })
  const db = new DatabaseSync(process.env.SQLITE_PATH ?? '.data/vouch.db')
  db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL')
  return db
}
const db = sql ? null : local()
type Param = string | number | Buffer
export async function query(q: string, ...params: Param[]) {
  if (sql) return Array.from(await sql.unsafe(q, params))
  // SQLite names parameters by token, bind positional arguments in occurrence order.
  return db!.prepare(q.replace(/\$\d+/g, '?')).all(...params)
}
export async function init() {
  if (process.env.RENDER === 'true' && !sql)
    throw new Error('Set DATABASE_URL for both Render services.')
  if (sql) {
    // Serialize web and worker startup on a brand new database.
    await sql.begin(async (tx) => {
      await tx`SELECT pg_advisory_xact_lock(1287624412)`
      await migrate(async (statement) => {
        await tx.unsafe(statement)
      })
    })
  } else await migrate(query)
}
async function migrate(execute: (statement: string) => Promise<unknown>) {
  await execute(
    'CREATE TABLE IF NOT EXISTS vouch_users (username text PRIMARY KEY, desk text UNIQUE NOT NULL, salt text NOT NULL, verifier text NOT NULL)',
  )
  await execute(
    'CREATE TABLE IF NOT EXISTS vouch_sessions (token text PRIMARY KEY, desk text NOT NULL REFERENCES vouch_users(desk), expires bigint NOT NULL)',
  )
  await execute(
    'CREATE TABLE IF NOT EXISTS vouch_events (desk text NOT NULL, revision integer NOT NULL CHECK(revision>0), kind text NOT NULL, payload text NOT NULL, PRIMARY KEY(desk,revision))',
  )
  await execute('CREATE TABLE IF NOT EXISTS vouch_files (hash text PRIMARY KEY, content bytea NOT NULL)')
  await execute(
    'CREATE TABLE IF NOT EXISTS vouch_readings (hash text PRIMARY KEY, payload text NOT NULL)',
  )
  if (sql) {
    await execute(`CREATE OR REPLACE FUNCTION vouch_refuse_rewrite() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN RAISE EXCEPTION 'Vouch records are append only'; END $$`)
    for (const table of ['vouch_events', 'vouch_files', 'vouch_readings']) {
      await execute(`CREATE OR REPLACE TRIGGER refuse_rewrite BEFORE UPDATE OR DELETE OR TRUNCATE ON ${table}
        FOR EACH STATEMENT EXECUTE FUNCTION vouch_refuse_rewrite()`)
    }
  } else {
    for (const table of ['vouch_events', 'vouch_files', 'vouch_readings']) {
      for (const op of ['UPDATE', 'DELETE']) {
        db!.exec(`CREATE TRIGGER IF NOT EXISTS block_${op}_${table} BEFORE ${op} ON ${table}
          BEGIN SELECT RAISE(ABORT,'Vouch records are append only'); END`)
      }
    }
  }
}
export async function save(bytes: Buffer) {
  const hash = digest(bytes)
  if (s3) {
    try {
      await s3.send(new PutObjectCommand({ Bucket: bucket, Key: hash, Body: bytes, IfNoneMatch: '*' }))
    } catch (err) {
      if ((err as Error).name !== 'PreconditionFailed') throw err
    }
  } else await query('INSERT INTO vouch_files VALUES ($1,$2) ON CONFLICT DO NOTHING', hash, bytes)
  return hash
}
export async function load(hash: string) {
  const data = s3
    ? await (
        await s3.send(new GetObjectCommand({ Bucket: bucket, Key: hash }))
      ).Body!.transformToByteArray()
    : (await query('SELECT content FROM vouch_files WHERE hash=$1', hash))[0]?.content
  if (!data || typeof data === 'string' || digest(data as Uint8Array) !== hash)
    throw new Error('Document integrity check failed')
  return Buffer.from(data as Uint8Array)
}
