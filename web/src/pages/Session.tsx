import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { Icon } from '../ui/Icon'
import type { IconName } from '../ui/Icon'

// What protects the session. Every line here is enforced by the API or the web app, not a promise.
const protections: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'LockKey',
    title: 'Jeton gardé en mémoire',
    text: 'Le jeton d’accès n’est jamais écrit sur l’appareil. Recharger la page vous déconnecte.',
  },
  {
    icon: 'Timer',
    title: 'Durée de vie limitée',
    text: 'Le serveur refuse un jeton expiré ; l’application vous déconnecte dès qu’il répond 401.',
  },
  {
    icon: 'Fingerprint',
    title: 'Tentatives limitées',
    text: 'La connexion et l’inscription sont limitées à quelques essais par minute contre le bourrage d’identifiants.',
  },
  {
    icon: 'Key',
    title: 'Mot de passe robuste',
    text: '12 caractères minimum, avec majuscule, minuscule, chiffre et symbole.',
  },
  {
    icon: 'UsersThree',
    title: 'Vos données seulement',
    text: 'Le serveur filtre chaque requête : un patient ne voit que ses rendez-vous, un médecin que les siens.',
  },
]

function remaining(ms: number): string {
  if (ms <= 0) return 'Expirée'
  const total = Math.floor(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h} h ${mm} min` : `${mm}:${ss}`
}

export function Session() {
  const { email, role, expiresAt, logout } = useAuth()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const expires = expiresAt ? Date.parse(expiresAt) : null
  const left = expires ? expires - now : 0
  const expiryText = expires
    ? new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(new Date(expires))
    : '—'
  const roleText = role === 'Doctor' ? 'Médecin' : role === 'Admin' ? 'Administrateur' : 'Patient'

  return (
    <>
      <div className="stats">
        <div className="card stat">
          <span className="stat-label">Compte</span>
          <span className="stat-value ellipsis">{email}</span>
          <span className="stat-sub">Connecté en tant que {roleText.toLowerCase()}</span>
        </div>
        <div className="card stat" data-i="1">
          <span className="stat-label">La session expire dans</span>
          <span className="metric">{remaining(left)}</span>
          <span className="stat-sub">à {expiryText}</span>
        </div>
        <div className="card stat" data-i="2">
          <span className="stat-label">Rôle</span>
          <span className="stat-value">{roleText}</span>
          <span className="stat-sub">Attribué par le serveur, jamais par le client</span>
        </div>
      </div>
      <section className="card protections" data-i="3">
        <div className="list-head">
          <h2>Comment votre session est protégée</h2>
        </div>
        <ul>
          {protections.map((p) => (
            <li key={p.title}>
              <span className="topbar-glyph" aria-hidden="true">
                <Icon name={p.icon} />
              </span>
              <span>
                <strong>{p.title}</strong>
                <span className="point-text">{p.text}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="protections-foot">
          <button type="button" className="button" onClick={logout}>
            <Icon name="SignOut" />
            Se déconnecter maintenant
          </button>
        </div>
      </section>
    </>
  )
}
