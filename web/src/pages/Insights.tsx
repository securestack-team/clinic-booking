import type { CSSProperties } from 'react'
import { useAuth } from '../auth/AuthContext'
import { useClinic } from '../data/ClinicData'
import { statusOf } from '../ui/AppointmentRow'
import type { Status } from '../ui/AppointmentRow'
import { doctorName, formatWeekday, sameDay } from '../ui/format'

// Small read-outs computed from the appointments already loaded: no extra request.

const DAYS = 14

export function Activity() {
  const { appointments, now } = useClinic()
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  const days = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    const count = appointments.filter((a) => a.status === 'Scheduled' && sameDay(new Date(a.scheduledAt), d)).length
    return { d, count }
  })
  const max = Math.max(1, ...days.map((x) => x.count))
  const total = days.reduce((n, x) => n + x.count, 0)
  const busiest = days.reduce((b, x) => (x.count > b.count ? x : b), days[0])

  return (
    <section className="card insight activity" data-i="2">
      <div className="insight-head">
        <h2>Les 14 prochains jours</h2>
        <span className="insight-sub">
          {total === 0
            ? 'Aucun rendez-vous prévu'
            : busiest.count > 1
              ? `${total} prévus · journée la plus chargée : ${formatWeekday(busiest.d).toLowerCase()} ${busiest.d.getDate()}`
              : `${total} prévu${total > 1 ? 's' : ''} · un rendez-vous par jour au plus`}
        </span>
      </div>
      <div className="bars" role="img" aria-label={`Rendez-vous prévus par jour sur ${DAYS} jours : ${total} au total`}>
        {days.map(({ d, count }, i) => (
          <div key={d.toISOString()} className={`bar-col${i === 0 ? ' today' : ''}${d.getDay() === 0 || d.getDay() === 6 ? ' weekend' : ''}`}>
            <span className="bar-value">{count > 0 ? count : ''}</span>
            <span className="bar-track">
              <span className="bar" style={{ '--h': `${(count / max) * 100}%` } as CSSProperties} />
            </span>
            <span className="bar-label">
              <span>{formatWeekday(d).charAt(0)}</span>
              <span className="bar-date">{d.getDate()}</span>
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}

const statusMeta: Record<Status, { label: string; cls: string }> = {
  scheduled: { label: 'Prévus', cls: 'blue' },
  past: { label: 'Passés', cls: 'slate' },
  cancelled: { label: 'Annulés', cls: 'red' },
}
const order: Status[] = ['scheduled', 'past', 'cancelled']

export function StatusSplit() {
  const { appointments, now } = useClinic()
  const counts = order.map((s) => ({ s, n: appointments.filter((a) => statusOf(a, now) === s).length }))
  const total = appointments.length
  const kept = total - (counts[2]?.n ?? 0)
  return (
    <section className="card insight" data-i="3">
      <div className="insight-head">
        <h2>Statuts</h2>
        <span className="insight-sub">{total === 0 ? 'Pas encore de rendez-vous' : `${Math.round((kept / total) * 100)} % maintenus`}</span>
      </div>
      <div className="stack" role="img" aria-label={counts.map((c) => `${c.n} ${statusMeta[c.s].label.toLowerCase()}`).join(', ')}>
        {counts
          .filter((c) => c.n > 0)
          .map((c) => (
            <span key={c.s} className={`stack-part ${statusMeta[c.s].cls}`} style={{ '--w': String(c.n) } as CSSProperties} />
          ))}
      </div>
      <ul className="legend">
        {counts.map((c) => (
          <li key={c.s}>
            <span className={`swatch ${statusMeta[c.s].cls}`} aria-hidden="true" />
            <span className="legend-label">{statusMeta[c.s].label}</span>
            <span className="legend-value">{c.n}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

// Patients: appointments per doctor. Doctors: upcoming consultations by time of day.
export function Breakdown() {
  const { role } = useAuth()
  const { appointments, upcoming, doctors } = useClinic()
  const isPatient = role === 'Patient'

  const rows = isPatient
    ? doctors
        .map((d) => ({ label: doctorName(d.email), n: appointments.filter((a) => a.doctorId === d.id).length }))
        .sort((a, b) => b.n - a.n)
    : [
        { label: 'Matin (avant 12 h)', test: (h: number) => h < 12 },
        { label: 'Après-midi (12 h – 17 h)', test: (h: number) => h >= 12 && h < 17 },
        { label: 'Soir (après 17 h)', test: (h: number) => h >= 17 },
      ].map((p) => ({ label: p.label, n: upcoming.filter((a) => p.test(new Date(a.scheduledAt).getHours())).length }))
  const max = Math.max(1, ...rows.map((r) => r.n))

  return (
    <section className="card insight" data-i="4">
      <div className="insight-head">
        <h2>{isPatient ? 'Par médecin' : 'Moments de la journée'}</h2>
        <span className="insight-sub">{isPatient ? 'Tous vos rendez-vous' : 'Consultations à venir'}</span>
      </div>
      <ul className="hbars">
        {rows.map((r) => (
          <li key={r.label}>
            <span className="hbar-label">{r.label}</span>
            <span className="hbar-track">
              <span className="hbar" style={{ '--w': `${(r.n / max) * 100}%` } as CSSProperties} />
            </span>
            <span className="hbar-value">{r.n}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
