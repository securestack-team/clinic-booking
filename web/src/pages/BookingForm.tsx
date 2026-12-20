import { useState } from 'react'
import type { FormEvent, RefObject } from 'react'
import { ApiError, api } from '../api/client'
import type { Doctor } from '../api/client'
import { Icon } from '../ui/Icon'
import { doctorName, formatShort, localNowInput } from '../ui/format'

interface Props {
  token: string
  doctors: Doctor[]
  onCreated: () => void
  initialDoctorId?: string
  selectRef: RefObject<HTMLSelectElement | null>
}

export function BookingForm({ token, doctors, onCreated, initialDoctorId, selectRef }: Props) {
  const [doctorId, setDoctorId] = useState(initialDoctorId ?? '')
  const [when, setWhen] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      // datetime-local has no timezone: convert to an unambiguous ISO 8601 UTC instant.
      const at = new Date(when)
      await api.createAppointment(token, doctorId, at.toISOString())
      const doc = doctors.find((d) => d.id === doctorId)
      setDone(`${formatShort(at)} avec ${doc ? doctorName(doc.email) : 'le médecin'}`)
      setWhen('')
      onCreated()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur inattendue.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card booking" id="booking" onSubmit={onSubmit}>
      <h2>Nouveau rendez-vous</h2>
      <p className="card-sub">Choisissez un médecin et un créneau. La clinique confirme immédiatement.</p>
      <label className="field">
        Médecin
        <select ref={selectRef} className="input select" value={doctorId} onChange={(e) => setDoctorId(e.target.value)} required>
          <option value="" disabled>
            Choisir un médecin
          </option>
          {doctors.map((d) => (
            <option key={d.id} value={d.id}>
              {doctorName(d.email)}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Date et heure
        <input
          className="input"
          type="datetime-local"
          value={when}
          min={localNowInput()}
          onChange={(e) => setWhen(e.target.value)}
          required
        />
      </label>
      {error && (
        <p className="form-error" role="alert">
          <Icon name="WarningCircle" />
          {error}
        </p>
      )}
      {done && (
        <p className="form-ok blur-in" role="status">
          <Icon name="CalendarCheck" />
          Rendez-vous confirmé : {done}
        </p>
      )}
      <button type="submit" className="button primary wide" disabled={busy}>
        <span className={busy ? 'shimmer' : undefined}>{busy ? 'Réservation…' : 'Confirmer le rendez-vous'}</span>
      </button>
    </form>
  )
}
