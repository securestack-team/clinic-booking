import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Icon } from './Icon'
import type { IconName } from './Icon'
import { Logo } from './Logo'
import { useTheme } from './theme'
import type { ThemeChoice } from './theme'

export interface NavItem {
  label: string
  icon: IconName
  current?: boolean
  onSelect: () => void
}

interface Props {
  nav: NavItem[]
  account: { email: string; role: string }
  onSignOut: () => void
  title: string
  subtitle?: string
  glyph: IconName
  actions?: ReactNode
  children: ReactNode
}

const themes: { value: ThemeChoice; label: string; icon: IconName }[] = [
  { value: 'system', label: 'Thème du système', icon: 'Monitor' },
  { value: 'light', label: 'Thème clair', icon: 'Sun' },
  { value: 'dark', label: 'Thème sombre', icon: 'Moon' },
]

// Agentflow layout: the frame holds the rail and the top bar in an L; the page is a recessed panel.
export function AppShell({ nav, account, onSignOut, title, subtitle, glyph, actions, children }: Props) {
  const [theme, setTheme] = useTheme()
  const [mini, setMini] = useState(false)
  const navRef = useRef<HTMLElement>(null)
  const thumbRef = useRef<HTMLSpanElement>(null)
  const current = nav.findIndex((n) => n.current)

  // The selected key is one element that glides to the current item (set through the CSSOM, CSP-safe).
  useLayoutEffect(() => {
    const thumb = thumbRef.current
    const nav = navRef.current
    const item = nav?.querySelectorAll('a').item(current)
    if (!thumb || !nav || !item) return
    // The nav is positioned, so the item's offset is relative to it: add the nav's own offset in the rail.
    thumb.style.transform = `translateY(${nav.offsetTop + item.offsetTop}px)`
    thumb.style.opacity = '1'
    requestAnimationFrame(() => thumb.setAttribute('data-settled', ''))
  }, [current, mini])

  return (
    <div className={`shell intro${mini ? ' mini' : ''}`}>
      <aside className="rail">
        <div className="brand">
          <Logo />
          <span className="brand-name">Clinique</span>
        </div>
        <span ref={thumbRef} className="rail-thumb" aria-hidden="true" />
        <nav ref={navRef} aria-label="Navigation principale">
          {nav.map((n) => (
            <a
              key={n.label}
              href="#"
              className={n.current ? 'on' : undefined}
              aria-current={n.current ? 'page' : undefined}
              title={mini ? n.label : undefined}
              onClick={(e) => {
                e.preventDefault()
                n.onSelect()
              }}
            >
              <Icon name={n.icon} />
              <span className="label">{n.label}</span>
            </a>
          ))}
        </nav>
        <div className="spacer" />
        <div className="railfoot">
          <div className="account">
            <span className="avatar" aria-hidden="true">
              {account.email.charAt(0).toUpperCase()}
            </span>
            <span className="label account-text">
              <span className="account-email">{account.email}</span>
              <span className="account-role">{account.role}</span>
            </span>
          </div>
          <div className="footrow">
            <div className="seg icons" role="radiogroup" aria-label="Thème">
              {themes.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  role="radio"
                  aria-checked={theme === t.value}
                  aria-label={t.label}
                  title={t.label}
                  onClick={() => setTheme(t.value)}
                >
                  <Icon name={t.icon} />
                </button>
              ))}
            </div>
          </div>
          <button type="button" className="railitem" onClick={onSignOut} title={mini ? 'Se déconnecter' : undefined}>
            <Icon name="SignOut" />
            <span className="label">Se déconnecter</span>
          </button>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <button
            type="button"
            className="button quiet key"
            aria-label={mini ? 'Déplier la barre latérale' : 'Réduire la barre latérale'}
            onClick={() => setMini((m) => !m)}
          >
            <Icon name="SidebarSimple" />
          </button>
          <span className="topbar-glyph" aria-hidden="true">
            <Icon name={glyph} />
          </span>
          <h1>{title}</h1>
          {subtitle && <span className="sub">{subtitle}</span>}
          <span className="grow" />
          <div className="actions">
            {actions}
            <button type="button" className="button quiet key mobile-only" aria-label="Se déconnecter" onClick={onSignOut}>
              <Icon name="SignOut" />
            </button>
          </div>
        </header>
        <main className="page">{children}</main>
      </div>
    </div>
  )
}
