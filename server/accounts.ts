import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { query, digest } from './store'
import { InputError } from './extract'
const form = z.strictObject({
  mode: z.enum(['signup', 'signin']),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9_-]{2,31}$/),
  password: z.string().min(12).max(128),
})
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 48 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  )
}
export async function login(body: unknown) {
  const { mode, username, password } = form.parse(body)
  const [existing] = await query('SELECT * FROM vouch_users WHERE username=$1', username)
  const salt = String(existing?.salt ?? randomBytes(16).toString('hex'))
  const verifier = await derive(password, salt)
  let desk = String(existing?.desk)
  if (mode === 'signup') {
    desk = 'member-' + randomBytes(24).toString('hex')
    const saved = await query(
      'INSERT INTO vouch_users (username,desk,salt,verifier) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING desk',
      username,
      desk,
      salt,
      verifier.toString('hex'),
    )
    if (!saved.length) throw new InputError('Choose another username or sign in.')
  } else if (!existing || !timingSafeEqual(verifier, Buffer.from(String(existing.verifier), 'hex'))) {
    throw new InputError('Check your username and password.')
  }
  const token = 'login-' + randomBytes(32).toString('hex')
  await query('DELETE FROM vouch_sessions WHERE expires <= $1', Date.now())
  await query(
    'INSERT INTO vouch_sessions VALUES ($1,$2,$3)',
    digest(token),
    desk,
    Date.now() + 12 * 3600000,
  )
  return token
}
export async function member(token: string) {
  const [user] = await query(
    'SELECT u.username, u.desk FROM vouch_users u JOIN vouch_sessions s ON s.desk=u.desk WHERE s.token=$1 AND s.expires>$2',
    digest(token),
    Date.now(),
  )
  if (user) return { desk: String(user.desk), by: String(user.username), demo: false, member: true }
}
export async function revoke(token?: string) {
  if (token?.startsWith('login-'))
    await query('DELETE FROM vouch_sessions WHERE token=$1', digest(token))
}
