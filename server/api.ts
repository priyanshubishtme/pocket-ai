import { submitReview } from './review'
import Fastify, { type FastifyRequest } from 'fastify'
import cookie from '@fastify/cookie'
import rateLimit from '@fastify/rate-limit'
import files from '@fastify/static'
import { resolve } from 'node:path'
import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { policySchema } from '../shared/model'
import { events, view, decide, append, queue, Conflict, type User } from './desk'
import { digest, load } from './store'
import { InputError, configured } from './extract'
import { storeFiles, seed } from './import'
import { login, member, revoke } from './accounts'
import { audit, bank } from './export'

const id = z.number().int().nonnegative()
const action = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('approve'), ids: z.array(id).min(1).max(64), on: z.iso.date() }),
  z.strictObject({ kind: z.literal('return'), id }),
  z.strictObject({ kind: z.literal('policy'), policy: policySchema }),
])
const users = z
  .array(z.strictObject({ desk: z.string().min(1), by: z.string().min(1), key: z.string().min(24) }))
  .parse(JSON.parse(process.env.DESKS_JSON ?? '[]'))
const secret = process.env.SESSION_SECRET ?? randomBytes(32).toString('hex')
const accounts = new Map(
  users.map((u) => [digest(secret + u.key), { desk: 'private-' + u.desk, by: u.by, demo: false }]),
)
const lifetime = 12 * 60 * 60
function sign(id: string) {
  return createHmac('sha256', secret).update(id).digest('hex')
}
function issue(id: string) {
  const value = id + '.' + (Date.now() + lifetime * 1000)
  return value + '.' + sign(value)
}
function current(cookie?: string) {
  if (!cookie) return
  const [id, expiry, signature] = cookie.split('.')
  if (!/^\d+$/.test(expiry) || Number(expiry) <= Date.now() || !/^[a-f0-9]{64}$/.test(signature)) return
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(sign(id + '.' + expiry)))) return
  if (accounts.has(id) || /^(demo|login)-[a-f0-9]{64}$/.test(id)) return id
}
async function auth(req: FastifyRequest): Promise<User> {
  const token = current(req.cookies.vouch)
  if (token) {
    const account = token.startsWith('login-') ? await member(token) : accounts.get(token)
    if (account) return account
    if (/^demo-[a-f0-9]{64}$/.test(token)) return { desk: token, by: 'Meera Shah', demo: true }
  }
  throw new InputError('Your session ended. Open the desk again.')
}
export async function api(production = false, onQueued?: () => void) {
  const app = Fastify({
    bodyLimit: 30 * 1024 * 1024,
    trustProxy: process.env.RENDER === 'true' ? (_address, hop) => hop === 0 : false,
  })
  await app.register(cookie)
  await app.register(rateLimit, { max: 180, timeWindow: '1 minute' })
  app.addHook('onRequest', async (req, reply) => {
    reply
      .header('X-Content-Type-Options', 'nosniff')
      .header('Referrer-Policy', 'same-origin')
      .header('X-Frame-Options', 'SAMEORIGIN')
    if (req.url.startsWith('/api/')) {
      reply.header('Cache-Control', 'no-store')
      if (req.method === 'POST' && req.headers['x-vouch'] !== 'desk')
        return reply.code(403).send({ error: 'Invalid request.' })
    }
  })
  app.setErrorHandler((err: Error & { statusCode?: number }, _, reply) => {
    const status =
      err instanceof Conflict
        ? 409
        : err instanceof z.ZodError || err instanceof InputError
          ? 400
          : (err.statusCode ?? 500)
    if (status >= 500) console.error(err.name, err.message.slice(0, 120))
    reply.code(status).send({
      error:
        err instanceof Conflict || err instanceof InputError
          ? err.message
          : status === 429
            ? 'Please wait a minute before trying again.'
            : status === 413
              ? 'Files exceed the upload limit.'
              : status === 400
                ? 'Check the submitted values.'
                : 'The desk is temporarily unavailable. Try again.',
    })
  })
  app.get('/api/health', async () => ({ ok: true }))
  const options = (req: FastifyRequest) => ({
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: req.protocol === 'https',
    path: '/',
    maxAge: lifetime,
  })
  app.post(
    '/api/account',
    { bodyLimit: 2048, config: { rateLimit: { max: 8 } } },
    async (req, reply) => {
      const token = await login(req.body)
      await revoke(current(req.cookies.vouch))
      reply.setCookie('vouch', issue(token), options(req))
      return { ok: true }
    },
  )
  app.post('/api/session', { config: { rateLimit: { max: 20 } } }, async (req, reply) => {
    const { key, reset } = z
      .strictObject({ key: z.string().optional(), reset: z.boolean().optional() })
      .parse(req.body)
    let token = current(req.cookies.vouch)
    const oldToken = token
    if (token?.startsWith('login-') && !(await member(token))) token = undefined
    if (key) {
      token = digest(secret + key)
      if (!accounts.has(token)) throw new InputError('Access key not recognised.')
    } else if (reset || !token) token = 'demo-' + randomBytes(32).toString('hex')
    if (oldToken !== token) await revoke(oldToken)
    reply.setCookie('vouch', issue(token), options(req))
    return { demo: token.startsWith('demo-'), privateAvailable: accounts.size > 0 }
  })
  app.get('/api/desk', async (req) => {
    const user = await auth(req)
    const { run } = z.object({ run: z.uuid().optional() }).parse(req.query)
    return view(user, await events(user.desk), run)
  })
  app.post('/api/review', { config: { rateLimit: { max: 10 } } }, async (req) =>
    submitReview(await auth(req), req.body),
  )
  app.post('/api/import', { config: { rateLimit: { max: 10 } } }, async (req) => {
    const user = await auth(req)
    const { revision, files } = z
      .strictObject({
        revision: id,
        files: z
          .array(z.strictObject({ name: z.string().max(256), data: z.string() }))
          .min(1)
          .max(64)
          .optional(),
      })
      .parse(req.body)
    if (!files && !user.demo) throw new InputError('Use the demo desk for samples.')
    if (!user.demo && !user.member && !configured())
      throw new InputError('Connect the extraction provider before submitting documents.')
    const input = files?.map((f) => ({ name: f.name, data: Buffer.from(f.data, 'base64') })) ?? [
      { name: 'sample.zip', data: seed },
    ]
    await queue(user, revision, await storeFiles(input, user.demo, user.member))
    onQueued?.()
    return { queued: true }
  })
  app.post('/api/action', async (req) => {
    const user = await auth(req)
    const body = z.strictObject({ revision: id, run: z.uuid(), action }).parse(req.body)
    const history = await events(user.desk)
    if (body.revision !== history.length || body.run !== view(user, history).run)
      throw new Conflict('The run changed. Reload the desk and try again.')
    await append(user.desk, body.revision, decide(user, history, body.action))
    return { ok: true }
  })
  app.get('/api/file/:hash', async (req, reply) => {
    const user = await auth(req)
    const { hash } = z.object({ hash: z.string() }).parse(req.params)
    const source = (await events(user.desk)).flatMap((e) => e.files ?? []).find((f) => f.hash === hash)
    if (!source) throw new InputError('No such file.')
    return reply
      .type(source.type)
      .header(
        'Content-Disposition',
        (source.type === 'text/csv' ? 'attachment' : 'inline') + '; filename="' + source.name + '"',
      )
      .send(await load(hash))
  })
  app.post('/api/export', async (req, reply) => {
    const user = await auth(req)
    const { revision, format, run } = z
      .strictObject({ revision: id, format: z.enum(['csv', 'zip']), run: z.uuid() })
      .parse(req.body)
    const history = await events(user.desk)
    const state = view(user, history, run)
    if (!state.batch || view(user, history).pending)
      throw new InputError('Wait until the current run has finished.')
    if (format === 'csv' && !state.payments.length)
      throw new InputError('Approve at least one payment first.')
    const event = { kind: 'exported' as const, format, run, by: user.by, at: new Date().toISOString() }
    const output =
      format === 'csv' ? Buffer.from(bank(state.payments)) : await audit([...history, event], run)
    await append(user.desk, revision, event)
    return reply.type(format === 'csv' ? 'text/csv' : 'application/zip').send(output)
  })
  if (production) await app.register(files, { root: resolve('dist') })
  return app
}
