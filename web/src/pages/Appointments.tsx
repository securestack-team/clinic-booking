import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { ApiError, api } from '../api/client'
import type { Appointment, Doctor } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { BookingForm } from './BookingForm'

export function Appointments() {
  const { token, role, logout } = useAuth()
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!token) return
    try {
      const [a, d] = await Promise.all([api.listAppointments(token), api.listDoctors(token)])
      setAppointments(a)
      setDoctors(d)
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unexpected error.')
    }
  }, [token])

  // Initial load: setState only happens after the network answers (not synchronously in the effect).
  useEffect(() => {
    if (!token) return
    let cancelled = false
    Promise.all([api.listAppointments(token), api.listDoctors(token)])
      .then(([a, d]) => {
        if (cancelled) return
        setAppointments(a)
        setDoctors(d)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Unexpected error.')
      })
    return () => {
      cancelled = true
    }
  }, [token])

  if (!token) return <Navigate to="/login" replace />

  async function cancel(id: string) {
    try {
      await api.cancelAppointment(token as string, id)
      await refresh()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unexpected error.')
    }
  }

  const doctorEmail = (id: string) => doctors.find((d) => d.id === id)?.email ?? id

  return (
    <main>
      <header>
        <h1>My appointments</h1>
        <button type="button" onClick={logout}>
          Sign out
        </button>
      </header>
      {error && <p role="alert">{error}</p>}
      {appointments.length === 0 ? (
        <p>No appointments.</p>
      ) : (
        <ul>
          {appointments.map((a) => (
            <li key={a.id}>
              {new Date(a.scheduledAt).toLocaleString()} with {doctorEmail(a.doctorId)} — {a.status}
              {a.status === 'Scheduled' && (
                <button type="button" onClick={() => void cancel(a.id)}>
                  Cancel
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {role === 'Patient' && <BookingForm token={token} doctors={doctors} onCreated={() => void refresh()} />}
    </main>
  )
}
