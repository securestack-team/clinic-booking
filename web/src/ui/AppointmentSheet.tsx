import { useEffect, useRef, useState } from 'react'
import { ApiError, api } from '../api/client'
import type { Appointment } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { useClinic } from '../data/ClinicData'
import { StatusTag, statusOf } from './AppointmentRow'
import { Icon } from './Icon'
import type { IconName } from './Icon'
import { doctorName, formatDay, formatTime, shortRef } from './format'

// The detail of one appointment, fetched fresh from GET /api/appointments/{id}, in a sheet on the right.
export function AppointmentSheet() {
  const { openId } = useClinic()
  if (!openId) return null
  return <Sheet key={openId} id={openId} />
}

function Sheet({ id }: { id: string }) {
  const { token, role } = useAuth()
  const { now, doctorEmail, cancel, open } = useClinic()
  const [appt, setAppt] = useState<Appointment | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const closeRef = useRef<HTMLButtonElement>(null)
  const close = () => open(null)

  useEffect(() => {
    if (!token) return
    let cancelled = false
    api
      .getAppointment(token, id)
      .then((a) => {
        if (!cancelled) setAppt(a)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Erreur inattendue.')
      })
    return () => {
      cancelled = true
    }
  }, [token, id])

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') open(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const at = appt ? new Date(appt.scheduledAt) : null
  const mail = appt ? doctorEmail(appt.doctorId) : undefined
  const status = appt ? statusOf(appt, now) : null

  async function onCancel() {
    if (!appt) return
    setBusy(true)
    const ok = await cancel(appt.id)
    setBusy(false)
    if (ok) setAppt({ ...appt, status: 'Cancelled' })
    setConfirming(false)
  }

  // A calendar file built in the browser: nothing is sent anywhere.
  function downloadIcs() {
    if (!appt || !at) return
    const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
    const end = new Date(at.getTime() + 30 * 60000)
    const who = mail ? doctorName(mail) : 'Médecin'
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Clinique//Rendez-vous//FR',
      'BEGIN:VEVENT',
      `UID:${appt.id}@clinique`,
      `DTSTAMP:${stamp(new Date())}`,
      `DTSTART:${stamp(at)}`,
      `DTEND:${stamp(end)}`,
      `SUMMARY:Rendez-vous avec ${who}`,
      `DESCRIPTION:Référence ${shortRef(appt.id)}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n')
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'rendez-vous.ics'
    link.click()
    URL.revokeObjectURL(url)
  }

  const rows: { icon: IconName; label: string; value: string }[] =
    appt && at
      ? [
          { icon: 'CalendarBlank', label: 'Date', value: formatDay(at) },
          { icon: 'Clock', label: 'Heure', value: formatTime(at) },
          { icon: 'Stethoscope', label: 'Médecin', value: mail ? `${doctorName(mail)} · ${mail}` : 'Médecin' },
          ...(role !== 'Patient' ? [{ icon: 'User' as const, label: 'Patient', value: shortRef(appt.patientId) }] : []),
          { icon: 'IdentificationCard', label: 'Référence', value: shortRef(appt.id) },
        ]
      : []

  return (
    <div className="sheet-layer">
      <div className="sheet-backdrop" onClick={close} aria-hidden="true" />
      <aside className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <header className="sheet-head">
          <span className="topbar-glyph" aria-hidden="true">
            <Icon name="CalendarCheck" />
          </span>
          <h2 id="sheet-title">Rendez-vous</h2>
          <span className="grow" />
          <button ref={closeRef} type="button" className="button quiet key" aria-label="Fermer" onClick={close}>
            <Icon name="X" />
          </button>
        </header>
        {error && (
          <p className="form-error" role="alert">
            <Icon name="WarningCircle" />
            {error}
          </p>
        )}
        {!appt && !error && <p className="sheet-loading shimmer">Chargement du rendez-vous…</p>}
        {appt && at && status && (
          <div className="sheet-body blur-in">
            <div className="sheet-hero">
              <span className="sheet-when">
                {formatDay(at)} · {formatTime(at)}
              </span>
              <StatusTag status={status} />
            </div>
            <dl className="facts">
              {rows.map((r) => (
                <div key={r.label} className="fact">
                  <dt>
                    <Icon name={r.icon} />
                    {r.label}
                  </dt>
                  <dd>{r.value}</dd>
                </div>
              ))}
            </dl>
            <p className="sheet-note">
              <Icon name="LockKey" />
              Ce détail est relu auprès du serveur, qui ne renvoie que vos propres rendez-vous.
            </p>
            {status === 'scheduled' && (
              <div className="sheet-actions">
                {!confirming && (
                  <button type="button" className="button" onClick={downloadIcs}>
                    <Icon name="CalendarPlus" />
                    Ajouter à mon agenda
                  </button>
                )}
                {confirming ? (
                  <>
                    <button type="button" className="button" onClick={() => setConfirming(false)}>
                      Garder
                    </button>
                    <button type="button" className="button danger confirm" disabled={busy} onClick={() => void onCancel()}>
                      Confirmer l’annulation
                    </button>
                  </>
                ) : (
                  <button type="button" className="button danger" onClick={() => setConfirming(true)}>
                    <Icon name="CalendarX" />
                    Annuler le rendez-vous
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  )
}
