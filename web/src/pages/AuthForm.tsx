import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/AuthContext'

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const { login, register } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const isLogin = mode === 'login'

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await (isLogin ? login : register)(email, password)
      navigate('/appointments')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unexpected error.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main>
      <h1>{isLogin ? 'Sign in' : 'Create an account'}</h1>
      <form onSubmit={onSubmit}>
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={isLogin ? 'current-password' : 'new-password'}
            minLength={isLogin ? undefined : 12}
            required
          />
        </label>
        {!isLogin && <small>12+ characters with upper, lower, digit and symbol.</small>}
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={busy}>
          {isLogin ? 'Sign in' : 'Register'}
        </button>
      </form>
      <p>
        {isLogin ? <Link to="/register">No account? Register</Link> : <Link to="/login">Already registered? Sign in</Link>}
      </p>
    </main>
  )
}
