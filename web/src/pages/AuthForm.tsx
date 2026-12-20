import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { Icon } from '../ui/Icon'
import type { IconName } from '../ui/Icon'
import { Logo } from '../ui/Logo'
import { useTheme } from '../ui/theme'

const points: { icon: IconName; title: string; text: string }[] = [
  { icon: 'Stethoscope', title: 'Choisissez votre médecin', text: 'Tous les praticiens de la clinique, sur un seul écran.' },
  { icon: 'CalendarCheck', title: 'Réservez un créneau', text: 'Le créneau est vérifié tout de suite : jamais de double réservation.' },
  { icon: 'ShieldCheck', title: 'Une session protégée', text: 'Votre jeton reste en mémoire, il n’est jamais enregistré sur l’appareil.' },
]

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  useTheme()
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
      setError(err instanceof ApiError ? err.message : 'Erreur inattendue.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth">
      <section className="auth-form">
        <div className="auth-brand">
          <Logo />
          <span>Clinique</span>
        </div>
        <div className="auth-body blur-in" key={mode}>
          <h1 className="page-title">{isLogin ? 'Connexion' : 'Créer un compte'}</h1>
          <p className="lead">
            {isLogin ? 'Retrouvez et gérez vos rendez-vous.' : 'Quelques secondes suffisent pour prendre votre premier rendez-vous.'}
          </p>
          <form onSubmit={onSubmit} noValidate={false}>
            <label className="field">
              Adresse e-mail
              <input
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="nom@exemple.ma"
                required
              />
            </label>
            <label className="field">
              Mot de passe
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                minLength={isLogin ? undefined : 12}
                required
              />
              {!isLogin && <span className="hint">12 caractères minimum, avec majuscule, minuscule, chiffre et symbole.</span>}
            </label>
            {error && (
              <p className="form-error" role="alert">
                <Icon name="WarningCircle" />
                {error}
              </p>
            )}
            <button type="submit" className="button primary wide" disabled={busy}>
              <span className={busy ? 'shimmer' : undefined}>
                {busy ? (isLogin ? 'Connexion…' : 'Création du compte…') : isLogin ? 'Se connecter' : 'Créer le compte'}
              </span>
              {!busy && <Icon name="ArrowRight" />}
            </button>
          </form>
          <p className="switch">
            {isLogin ? (
              <>
                Pas encore de compte ? <Link to="/register">Créer un compte</Link>
              </>
            ) : (
              <>
                Déjà inscrit ? <Link to="/login">Se connecter</Link>
              </>
            )}
          </p>
        </div>
        <p className="auth-foot">Projet académique · FST Marrakech</p>
      </section>
      <aside className="auth-aside" aria-hidden="true">
        <div className="aside-inner">
          <h2 className="aside-title">Vos rendez-vous médicaux, en quelques clics.</h2>
          <ul className="points">
            {points.map((p, i) => (
              <li key={p.title} className="point card" data-i={i}>
                <span className="topbar-glyph">
                  <Icon name={p.icon} />
                </span>
                <span>
                  <strong>{p.title}</strong>
                  <span className="point-text">{p.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  )
}
