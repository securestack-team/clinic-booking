import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { ApiError, api } from '../api/client'
import type { Appointment, Doctor } from '../api/client'

interface ClinicData {
  appointments: Appointment[]
  doctors: Doctor[]
  loaded: boolean
  // La limite de pages a été atteinte : la liste peut être incomplète.
  truncated: boolean
  error: string | null
  // "Now" as of the last load, so components can split past and upcoming while rendering purely.
  now: number
  upcoming: Appointment[]
  history: Appointment[]
  refresh: () => Promise<void>
  cancel: (id: string) => Promise<boolean>
  doctorEmail: (id: string) => string | undefined
  // The appointment shown in the detail sheet.
  openId: string | null
  open: (id: string | null) => void
}

const Ctx = createContext<ClinicData | null>(null)

const message = (err: unknown) => (err instanceof ApiError ? err.message : 'Erreur inattendue.')

// Loads the user's appointments and the doctors once for every page of the signed-in area.
export function ClinicDataProvider({ token, children }: { token: string; children: ReactNode }) {
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [truncated, setTruncated] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [openId, setOpenId] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const [a, d] = await Promise.all([api.listAppointments(token), api.listDoctors(token)])
      setAppointments(a.items)
      setTruncated(a.truncated)
      setDoctors(d)
      setNow(Date.now())
      setError(null)
    } catch (err) {
      setError(message(err))
    }
  }, [token])

  // Initial load: setState only happens after the network answers (not synchronously in the effect).
  useEffect(() => {
    let cancelled = false
    Promise.all([api.listAppointments(token), api.listDoctors(token)])
      .then(([a, d]) => {
        if (cancelled) return
        setAppointments(a.items)
        setTruncated(a.truncated)
        setDoctors(d)
        setNow(Date.now())
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(message(err))
      })
      .finally(() => {
        if (!cancelled) setLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [token])

  const cancel = useCallback(
    async (id: string) => {
      try {
        await api.cancelAppointment(token, id)
        await refresh()
        return true
      } catch (err) {
        setError(message(err))
        return false
      }
    },
    [token, refresh],
  )

  const value = useMemo<ClinicData>(() => {
    const byDate = [...appointments].sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))
    const upcoming = byDate.filter((a) => a.status === 'Scheduled' && Date.parse(a.scheduledAt) >= now)
    const history = byDate.filter((a) => !upcoming.includes(a)).reverse()
    return {
      appointments,
      doctors,
      loaded,
      truncated,
      error,
      now,
      upcoming,
      history,
      refresh,
      cancel,
      doctorEmail: (id) => doctors.find((d) => d.id === id)?.email,
      openId,
      open: setOpenId,
    }
  }, [appointments, doctors, loaded, truncated, error, now, refresh, cancel, openId])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useClinic(): ClinicData {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useClinic must be used inside ClinicDataProvider')
  return ctx
}

export function isUpcoming(a: Appointment, now: number): boolean {
  return a.status === 'Scheduled' && Date.parse(a.scheduledAt) >= now
}
