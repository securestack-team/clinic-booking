import { useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { useClinic } from '../data/ClinicData'
import { statusOf } from '../ui/AppointmentRow'
import { Icon } from '../ui/Icon'
import { doctorName, formatRange, formatTime, formatWeekday, sameDay, shortRef, startOfWeek } from '../ui/format'

// Monday to Sunday, each day listing its appointments by time. Opens on the week of the next appointment.
export function WeekView() {
  const { role } = useAuth()
  const { appointments, upcoming, now, doctorEmail, open } = useClinic()
  const [start, setStart] = useState(() => startOfWeek(upcoming[0] ? new Date(upcoming[0].scheduledAt) : new Date(now)))
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    return d
  })
  const today = new Date(now)
  const shift = (weeks: number) => {
    const d = new Date(start)
    d.setDate(d.getDate() + weeks * 7)
    setStart(d)
  }
  const sorted = [...appointments].sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))

  return (
    <div className="week">
      <div className="week-bar">
        <div className="week-nav">
          <button type="button" className="button key small-key" aria-label="Semaine précédente" onClick={() => shift(-1)}>
            <Icon name="CaretLeft" />
          </button>
          <button type="button" className="button key small-key" aria-label="Semaine suivante" onClick={() => shift(1)}>
            <Icon name="CaretRight" />
          </button>
        </div>
        <span className="week-range">{formatRange(days[0], days[6])}</span>
        <span className="grow" />
        <button type="button" className="button small" onClick={() => setStart(startOfWeek(new Date(now)))}>
          Aujourd’hui
        </button>
      </div>
      <div className="week-grid">
        {days.map((d) => {
          const items = sorted.filter((a) => sameDay(new Date(a.scheduledAt), d))
          const isToday = sameDay(d, today)
          return (
            <div key={d.toISOString()} className={`week-day${isToday ? ' today' : ''}`}>
              <div className="week-day-head">
                <span className="wd">{formatWeekday(d)}</span>
                <span className="wn">{d.getDate()}</span>
              </div>
              <div className="week-day-body">
                {items.map((a) => {
                  const st = statusOf(a, now)
                  const mail = doctorEmail(a.doctorId)
                  return (
                    <button key={a.id} type="button" className={`slot ${st}`} onClick={() => open(a.id)}>
                      <span className="slot-time">{formatTime(new Date(a.scheduledAt))}</span>
                      <span className="slot-who">
                        {role === 'Patient' ? (mail ? doctorName(mail) : 'Médecin') : `Patient ${shortRef(a.patientId)}`}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
