import { useState } from 'react'
import { login } from '../api'

export default function Login({ onLogin, initialError }) {
  const [error, setError] = useState(initialError)
  const [pending, setPending] = useState(false)

  const submit = async event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setPending(true)
    setError('')
    try {
      onLogin(await login(form.get('its'), form.get('password')))
    } catch (failure) {
      setError(failure.message)
      setPending(false)
    }
  }

  return <main className="login-wrap"><form className="login" onSubmit={submit}>
    <a className="brand" href="#" aria-label="ITNC home"><span className="brand-mark">I</span><span>ITNC <small>MEMBER PORTAL</small></span></a>
    <p className="eyebrow">TALABAT · TALEBAAT · KHIDMAT GUZARS</p><h1>Welcome back.</h1>
    <p className="sub">Sign in to continue to your member workspace.</p>
    <label htmlFor="login-id">ITS ID</label><input id="login-id" name="its" inputMode="numeric" pattern="[1-9][0-9]{7}" maxLength="8" title="Enter your 8-digit ITS ID" autoComplete="username" placeholder="Enter your 8-digit ITS ID" required aria-describedby={error ? 'login-error' : undefined} />
    <label htmlFor="password">Password</label><input id="password" name="password" type="password" maxLength="128" autoComplete="current-password" placeholder="Enter your password" required aria-describedby={error ? 'login-error' : undefined} />
    {error && <p className="login-error" id="login-error" role="alert">{error}</p>}
    <button className="primary wide" disabled={pending}>{pending ? 'Logging in…' : 'Log in'}</button>
    <p className="login-foot">Internal ITNC members only. Candidates do not sign in here.</p>
  </form><div className="login-note"><span className="note-line"/><p>One place to manage<br/>every step of the journey.</p><small>Secure member access · ITNC</small></div></main>
}
