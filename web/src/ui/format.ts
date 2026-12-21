// Display helpers. Dates are shown in French, in the browser's time zone.
const dayFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
const shortFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
const timeFmt = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })
const monthFmt = new Intl.DateTimeFormat('fr-FR', { month: 'short' })

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export const formatDay = (d: Date) => cap(dayFmt.format(d))
export const formatShort = (d: Date) => `${cap(shortFmt.format(d))} · ${timeFmt.format(d)}`
export const formatTime = (d: Date) => timeFmt.format(d)
export const formatMonth = (d: Date) => monthFmt.format(d).replace('.', '')

// "dr.benali@clinic.ma" -> "Dr Benali". Falls back to the address when it has no usable name.
export function doctorName(email: string): string {
  const local = email.split('@')[0] ?? ''
  const parts = local
    .replace(/^dr[._-]?/i, '')
    .split(/[._-]+/)
    .filter(Boolean)
  if (parts.length === 0) return email
  return `Dr ${parts.map(cap).join(' ')}`
}

// Value for <input type="datetime-local" min>: the current local minute.
export function localNowInput(): string {
  const d = new Date()
  d.setSeconds(0, 0)
  const off = d.getTimezoneOffset() * 60000
  return new Date(d.getTime() - off).toISOString().slice(0, 16)
}

// "3 praticiens", "1 praticien", or the empty wording for zero.
export function plural(n: number, one: string, many: string, none?: string): string {
  if (n === 0 && none) return none
  return `${n} ${n === 1 ? one : many}`
}

// Monday 00:00 of the week holding d.
export function startOfWeek(d: Date): Date {
  const s = new Date(d)
  s.setHours(0, 0, 0, 0)
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7))
  return s
}

export const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

const weekdayFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' })
const rangeFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
export const formatWeekday = (d: Date) => cap(weekdayFmt.format(d).replace('.', ''))
export const formatRange = (a: Date, b: Date) => `${a.getDate()} – ${rangeFmt.format(b)}`

// A short, readable reference for an id: "#3F2A·91C0".
export function shortRef(id: string): string {
  const hex = id.replace(/-/g, '').toUpperCase()
  return hex.length >= 8 ? `#${hex.slice(0, 4)}·${hex.slice(-4)}` : `#${id}`
}
