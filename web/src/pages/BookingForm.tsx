import { useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError, api } from '../api/client'
import type { Doctor } from '../api/client'

interface Props {
  token: string
  doctors: Doctor[]
  onCreated: () => void
}

export function BookingForm({ token, doctors, onCreated }: Props) {
  const [doctorId, setDoctorId] = useState('')
  const [when, setWhen] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      // datetime-local has no timezone: convert to an unambiguous ISO 8601 UTC instant.
      await api.createAppointment(token, doctorId, new Date(when).toISOString())
      setWhen('')
      onCreated()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unexpected error.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <h2>Book an appointment</h2>
      <label>
        Doctor
        <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} required>
          <option value="" disabled>
            Choose a doctor
          </option>
          {doctors.map((d) => (
            <option key={d.id} value={d.id}>
              {d.email}
            </option>
          ))}
        </select>
      </label>
      <label>
        Date and time
        <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required />
      </label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={busy}>
        Book
      </button>
    </form>
  )
}
