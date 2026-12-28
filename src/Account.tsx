import { useState } from 'react'
import { Brand } from './common'
import { call } from './api'
import { ArrowRight } from 'lucide-react'
import './desk.css'

export default function Account({ signup }: { signup: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const [access, keyMode] = useState(false)
  const label = signup ? 'Sign up' : 'Sign in'
  return (
    <main className="desk account">
      <div className="wrap">
        <Brand />
        <section className="surface welcome">
          <div className="banner" />
          <div className="welcomeBody">
            <div className="eyebrow">Your invoice desk</div>
            <h1>{signup ? 'Create your account' : 'Welcome back'}</h1>
            <p>
              {access
                ? 'Enter the access key provided by your team.'
                : signup
                  ? 'Read a PDF or photo, or upload spreadsheets for a saved payment run. Free bill readings stay on your device. Use a unique password and keep it safe. This pilot has no password reset.'
                  : 'Sign in to continue your last run or upload new bills.'}
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const fields = new FormData(e.currentTarget)
                setBusy(true)
                fail('')
                try {
                  if (access) await call('session', { key: fields.get('key') })
                  else
                    await call('account', {
                      mode: signup ? 'signup' : 'signin',
                      username: fields.get('username'),
                      password: fields.get('password'),
                    })
                  location.replace('#desk')
                } catch (e) {
                  fail(e instanceof Error ? e.message : 'Please try again.')
                } finally {
                  setBusy(false)
                }
              }}
            >
              {access ? (
                <label>
                  Reviewer access key
                  <input required type="password" name="key" autoComplete="current-password" />
                </label>
              ) : (
                <>
                  <label>
                    Username
                    <input
                      required
                      autoComplete="username"
                      name="username"
                      pattern="[a-zA-Z0-9][a-zA-Z0-9_\-]{2,31}"
                      maxLength={32}
                      autoCapitalize="none"
                      spellCheck={false}
                    />
                    <small>
                      3–32 letters, numbers, underscores or hyphens. Start with a letter or number.
                    </small>
                  </label>
                  <label>
                    Password
                    <input
                      required
                      type="password"
                      autoComplete={signup ? 'new-password' : 'current-password'}
                      name="password"
                      minLength={12}
                      maxLength={128}
                    />
                    <small>At least 12 characters</small>
                  </label>
                </>
              )}
              {error && (
                <div className="alert" role="alert">
                  {error}
                </div>
              )}
              <button className="primary" disabled={busy}>
                {busy ? 'Please wait…' : label} <ArrowRight />
              </button>
            </form>
            <p>
              {signup ? 'Already registered?' : 'New to Vouch?'}{' '}
              <a className="link" href={signup ? '#signin' : '#signup'}>
                {signup ? 'Sign in' : 'Sign up'}
              </a>
            </p>
            {!signup && (
              <button
                className="link"
                onClick={() => {
                  keyMode(!access)
                  fail('')
                }}
              >
                {access ? 'Use a username' : 'Use a reviewer access key'}
              </button>
            )}
          </div>
        </section>
      </div>
    </main>
  )
}
