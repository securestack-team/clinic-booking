import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ClinicDataProvider, useClinic } from '../data/ClinicData'
import { AppointmentSheet } from './AppointmentSheet'
import { AppShell } from './AppShell'
import type { NavItem } from './AppShell'
import { Icon } from './Icon'
import type { IconName } from './Icon'
import { plural } from './format'

function roleLabel(role: string | null): string {
  if (role === 'Doctor') return 'Médecin'
  if (role === 'Admin') return 'Administrateur'
  return role === 'Patient' ? 'Patient' : ''
}

// The signed-in area: one shell for every page, so the rail stays in place and glides between them.
export function Layout() {
  const { token } = useAuth()
  if (!token) return <Navigate to="/login" replace />
  return (
    <ClinicDataProvider token={token}>
      <Frame />
    </ClinicDataProvider>
  )
}

function Frame() {
  const { role, email, logout } = useAuth()
  const { upcoming, doctors, loaded } = useClinic()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const isPatient = role === 'Patient'

  const nav: NavItem[] = [
    {
      label: isPatient ? 'Mes rendez-vous' : 'Mon agenda',
      icon: 'CalendarBlank',
      current: pathname === '/appointments',
      onSelect: () => navigate('/appointments'),
    },
    { label: 'Médecins', icon: 'Stethoscope', current: pathname === '/doctors', onSelect: () => navigate('/doctors') },
    { label: 'Ma session', icon: 'ShieldCheck', current: pathname === '/session', onSelect: () => navigate('/session') },
  ]

  let title = isPatient ? 'Mes rendez-vous' : 'Mon agenda'
  let glyph: IconName = 'CalendarBlank'
  let subtitle = loaded ? plural(upcoming.length, 'rendez-vous à venir', 'rendez-vous à venir', 'Aucun rendez-vous à venir') : 'Chargement…'
  if (pathname === '/doctors') {
    title = 'Médecins'
    glyph = 'Stethoscope'
    subtitle = loaded ? plural(doctors.length, 'praticien', 'praticiens') : 'Chargement…'
  } else if (pathname === '/session') {
    title = 'Ma session'
    glyph = 'ShieldCheck'
    subtitle = 'Votre compte et la protection de votre session'
  }

  return (
    <AppShell
      nav={nav}
      account={{ email: email ?? '', role: roleLabel(role) }}
      onSignOut={logout}
      title={title}
      subtitle={subtitle}
      glyph={glyph}
      actions={
        isPatient && (
          <button
            type="button"
            className="button primary"
            aria-label="Prendre rendez-vous"
            onClick={() => navigate('/appointments', { state: { book: Date.now() } })}
          >
            <Icon name="CalendarPlus" />
            <span className="action-label">Prendre rendez-vous</span>
          </button>
        )
      }
    >
      <Outlet />
      <AppointmentSheet />
    </AppShell>
  )
}
