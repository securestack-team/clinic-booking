import { useEffect, useState } from 'react'
import type { Appointment } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { isUpcoming, useClinic } from '../data/ClinicData'
import { doctorName, formatDay, formatMonth, formatTime, shortRef } from './format'

export type Status = 'scheduled' | 'past' | 'cancelled'

export function statusOf(a: Appointment, now: number): Status {
  if (a.status === 'Cancelled') return 'cancelled'
  return isUpcoming(a, now) ? 'scheduled' : 'past'
}

export function StatusTag({ status }: { status: Status }) {
  if (status === 'scheduled') return <span className="tag blue">Prévu</span>
  if (status === 'past') return <span className="tag slate">Passé</span>
  return <span className="tag red">Annulé</span>
}

// One appointment in a list. Clicking it opens the detail sheet; cancelling takes two clicks.
export function AppointmentRow({ a, showDay = true }: { a: Appointment; showDay?: boolean }) {
  const { role } = useAuth()
  const { now, doctorEmail, cancel, open } = useClinic()
  const [confirming, setConfirming] = useState(false)
  const isPatient = role === 'Patient'
  const at = new Date(a.scheduledAt)
  const mail = doctorEmail(a.doctorId)
  const status = statusOf(a, now)

  // A pending "confirm cancellation" falls back after a few seconds.
  useEffect(() => {
    if (!confirming) return
    const t = setTimeout(() => setConfirming(false), 4000)
    return () => clearTimeout(t)
  }, [confirming])

  return (
    <li className={`appt ${status}`}>
      <button type="button" className="appt-open" onClick={() => open(a.id)} aria-label="Voir le détail du rendez-vous" />
      {showDay ? (
        <span className="date-tile" aria-hidden="true">
          <span className="date-month">{formatMonth(at)}</span>
          <span className="date-day">{at.getDate()}</span>
        </span>
      ) : (
        <span className="time-tile">{formatTime(at)}</span>
      )}
      <span className="appt-main">
        <span className="appt-title">{isPatient ? (mail ? doctorName(mail) : 'Médecin') : `Patient ${shortRef(a.patientId)}`}</span>
        <span className="appt-meta">
          {showDay && (
            <>
              <span>{formatDay(at)}</span>
              <span className="dot" aria-hidden="true">·</span>
              <span>{formatTime(at)}</span>
            </>
          )}
          {!showDay && <span>Consultation</span>}
          {mail && isPatient && (
            <>
              <span className="dot" aria-hidden="true">·</span>
              <span className="appt-mail">{mail}</span>
            </>
          )}
        </span>
      </span>
      <StatusTag status={status} />
      {status === 'scheduled' ? (
        confirming ? (
          <button
            type="button"
            className="button small danger confirm blur-in"
            onClick={() => {
              setConfirming(false)
              void cancel(a.id)
            }}
          >
            Confirmer l’annulation
          </button>
        ) : (
          <button type="button" className="button small quiet" onClick={() => setConfirming(true)}>
            Annuler
          </button>
        )
      ) : (
        <span className="appt-spacer" />
      )}
    </li>
  )
}
