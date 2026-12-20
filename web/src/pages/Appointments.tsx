import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import type { Appointment } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { useClinic } from '../data/ClinicData'
import { AppointmentRow } from '../ui/AppointmentRow'
import { Icon } from '../ui/Icon'
import { doctorName, formatDay, formatShort, sameDay, shortRef } from '../ui/format'
import { BookingForm } from './BookingForm'
import { Activity, Breakdown, StatusSplit } from './Insights'
import { WeekView } from './WeekView'

type View = 'list' | 'week'

export function Appointments() {
  const { token, role } = useAuth()
  const { appointments, doctors, upcoming, history, loaded, truncated, error, now, doctorEmail, refresh } = useClinic()
  const [view, setView] = useState<View>('list')
  const selectRef = useRef<HTMLSelectElement>(null)
  const location = useLocation()
  const state = location.state as { book?: number; doctorId?: string } | null
  const isPatient = role === 'Patient'

  // Arriving from "Prendre rendez-vous" (top bar or a doctor's card): bring the booking form into view.
  useEffect(() => {
    if (!state?.book && !state?.doctorId) return
    document.getElementById('booking')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    selectRef.current?.focus({ preventScroll: true })
  }, [state?.book, state?.doctorId])

  const next = upcoming[0]
  const cancelled = appointments.filter((a) => a.status === 'Cancelled').length
  const today = new Date(now)
  const weekEnd = now + 7 * 86400000
  const todayCount = upcoming.filter((a) => sameDay(new Date(a.scheduledAt), today)).length
  const weekCount = upcoming.filter((a) => {
    const t = Date.parse(a.scheduledAt)
    return t < weekEnd
  }).length
  const nextDoctor = next ? doctorEmail(next.doctorId) : undefined

  const stats = isPatient
    ? [
        { label: 'À venir', value: upcoming.length },
        { label: 'Annulés', value: cancelled },
      ]
    : [
        { label: 'Aujourd’hui', value: todayCount },
        { label: '7 prochains jours', value: weekCount },
      ]

  // Doctors read their agenda by day.
  const byDay: { day: Date; items: Appointment[] }[] = []
  for (const a of upcoming) {
    const d = new Date(a.scheduledAt)
    const last = byDay.at(-1)
    if (last && sameDay(last.day, d)) last.items.push(a)
    else byDay.push({ day: d, items: [a] })
  }

  return (
    <>
      <div className="stats">
        <div className="card stat">
          <span className="stat-label">{stats[0].label}</span>
          <span className="metric">{loaded ? stats[0].value : '–'}</span>
        </div>
        <div className="card stat" data-i="1">
          <span className="stat-label">Prochain rendez-vous</span>
          {next ? (
            <>
              <span className="stat-value">{formatShort(new Date(next.scheduledAt))}</span>
              <span className="stat-sub">
                {isPatient ? (nextDoctor ? doctorName(nextDoctor) : ' ') : `Patient ${shortRef(next.patientId)}`}
              </span>
            </>
          ) : (
            <span className="stat-value muted">{loaded ? 'Aucun' : '–'}</span>
          )}
        </div>
        <div className="card stat" data-i="2">
          <span className="stat-label">{stats[1].label}</span>
          <span className="metric">{loaded ? stats[1].value : '–'}</span>
        </div>
      </div>

      {error && (
        <p className="form-error page-error" role="alert">
          <Icon name="WarningCircle" />
          {error}
        </p>
      )}

      {truncated && (
        <p className="page-notice" role="status">
          <Icon name="WarningCircle" />
          Affichage limité aux {appointments.length} premiers rendez-vous, du plus ancien au plus récent : les
          suivants ne sont pas chargés et les statistiques portent sur cette partie seulement.
        </p>
      )}

      {loaded && appointments.length > 0 && <Activity />}

      <div className="split">
        <section className="card list" data-i="3" aria-label="Rendez-vous">
          <div className="list-toolbar">
            <div className="seg" role="radiogroup" aria-label="Affichage">
              <button type="button" role="radio" aria-checked={view === 'list'} onClick={() => setView('list')}>
                <Icon name="ListBullets" />
                Liste
              </button>
              <button type="button" role="radio" aria-checked={view === 'week'} onClick={() => setView('week')}>
                <Icon name="CalendarDots" />
                Semaine
              </button>
            </div>
            <span className="grow" />
            <span className="toolbar-hint">
              <Icon name="HandTap" />
              Cliquez sur un rendez-vous pour le détail
            </span>
          </div>

          {view === 'week' ? (
            <WeekView />
          ) : (
            <>
              <div className="list-head">
                <h2>À venir</h2>
                <span className="count">{upcoming.length}</span>
              </div>
              {loaded && upcoming.length === 0 ? (
                <div className="empty">
                  <span className="topbar-glyph">
                    <Icon name="CalendarBlank" />
                  </span>
                  <p>Aucun rendez-vous à venir.</p>
                </div>
              ) : isPatient ? (
                <ul className="appts">
                  {upcoming.map((a) => (
                    <AppointmentRow key={a.id} a={a} />
                  ))}
                </ul>
              ) : (
                byDay.map((g) => (
                  <div key={g.day.toDateString()} className="day-group">
                    <h3 className="day-head">
                      {sameDay(g.day, today) ? 'Aujourd’hui · ' : ''}
                      {formatDay(g.day)}
                    </h3>
                    <ul className="appts">
                      {g.items.map((a) => (
                        <AppointmentRow key={a.id} a={a} showDay={false} />
                      ))}
                    </ul>
                  </div>
                ))
              )}
              {history.length > 0 && (
                <>
                  <div className="list-head sub-head">
                    <h2>Historique</h2>
                    <span className="count">{history.length}</span>
                  </div>
                  <ul className="appts">
                    {history.map((a) => (
                      <AppointmentRow key={a.id} a={a} />
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </section>
        <div className="side" data-i="4">
          {isPatient && token && (
            <BookingForm
              key={state?.doctorId ?? 'none'}
              token={token}
              doctors={doctors}
              initialDoctorId={state?.doctorId}
              onCreated={() => void refresh()}
              selectRef={selectRef}
            />
          )}
          {loaded && appointments.length > 0 && (
            <>
              <StatusSplit />
              <Breakdown />
            </>
          )}
        </div>
      </div>
    </>
  )
}
