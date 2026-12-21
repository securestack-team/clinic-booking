import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useClinic } from '../data/ClinicData'
import { Icon } from '../ui/Icon'
import { doctorName, formatShort } from '../ui/format'

// The clinic's doctors, with what the signed-in patient has planned with each.
export function Doctors() {
  const { role } = useAuth()
  const { doctors, upcoming, appointments, loaded } = useClinic()
  const navigate = useNavigate()
  const isPatient = role === 'Patient'

  if (loaded && doctors.length === 0) {
    return (
      <div className="card empty">
        <span className="topbar-glyph">
          <Icon name="Stethoscope" />
        </span>
        <p>Aucun médecin n’est encore inscrit à la clinique.</p>
      </div>
    )
  }

  return (
    <div className="doctors">
      {doctors.map((d, i) => {
        const name = doctorName(d.email)
        const initials = name
          .replace(/^Dr\s+/, '')
          .split(' ')
          .map((w) => w.charAt(0))
          .join('')
          .slice(0, 2)
        const next = upcoming.find((a) => a.doctorId === d.id)
        const total = appointments.filter((a) => a.doctorId === d.id).length
        return (
          <article key={d.id} className="card doctor" data-i={String(Math.min(i, 4))}>
            <div className="doctor-head">
              <span className="doctor-avatar" aria-hidden="true">
                {initials}
              </span>
              <div className="doctor-id">
                <h2>{name}</h2>
                <a href={`mailto:${d.email}`} className="doctor-mail">
                  {d.email}
                </a>
              </div>
            </div>
            <dl className="doctor-facts">
              <div>
                <dt>Prochain rendez-vous</dt>
                <dd>{next ? formatShort(new Date(next.scheduledAt)) : '—'}</dd>
              </div>
              <div>
                <dt>{isPatient ? 'Vos rendez-vous' : 'Rendez-vous'}</dt>
                <dd>{total}</dd>
              </div>
            </dl>
            {isPatient && (
              <button
                type="button"
                className="button wide"
                onClick={() => navigate('/appointments', { state: { doctorId: d.id } })}
              >
                <Icon name="CalendarPlus" />
                Prendre rendez-vous
              </button>
            )}
          </article>
        )
      })}
    </div>
  )
}
