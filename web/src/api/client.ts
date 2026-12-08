// The ONLY place that talks to the API. Contract: see TACHES-SEMAINE.md.
// The access token is never stored here: it is passed in by the caller (AuthContext keeps it in memory).

const API_URL: string = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8080'

export interface AuthResponse {
  accessToken: string
  expiresAtUtc: string
  role: 'Patient' | 'Doctor' | 'Admin'
}

export interface Doctor {
  id: string
  email: string
}

export interface Appointment {
  id: string
  patientId: string
  doctorId: string
  scheduledAt: string
  status: 'Scheduled' | 'Cancelled' | string
}

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// Called when the API answers 401 on an authenticated request (expired or invalid token).
let onUnauthorized: () => void = () => {}
export function setUnauthorizedHandler(handler: () => void): void {
  onUnauthorized = handler
}

async function request<T>(
  method: string,
  path: string,
  options: { token?: string; body?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.token) headers.Authorization = `Bearer ${options.token}`

  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the server.')
  }

  if (response.status === 401 && options.token) onUnauthorized()
  if (!response.ok) throw new ApiError(response.status, messageFor(response.status))
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

// Generic messages only: never display raw server errors.
function messageFor(status: number): string {
  switch (status) {
    case 400:
      return 'Invalid data. Check the form and try again.'
    case 401:
      return 'Invalid credentials or expired session.'
    case 403:
      return 'You are not allowed to do this.'
    case 404:
      return 'Not found.'
    case 409:
      return 'This time slot is already taken.'
    case 429:
      return 'Too many attempts. Please wait a minute.'
    default:
      return 'Unexpected server error.'
  }
}

export const api = {
  login: (email: string, password: string) =>
    request<AuthResponse>('POST', '/api/auth/login', { body: { email, password } }),
  register: (email: string, password: string) =>
    request<AuthResponse>('POST', '/api/auth/register', { body: { email, password } }),
  listDoctors: (token: string) => request<Doctor[]>('GET', '/api/doctors', { token }),
  listAppointments: (token: string) => request<Appointment[]>('GET', '/api/appointments', { token }),
  createAppointment: (token: string, doctorId: string, scheduledAt: string) =>
    request<Appointment>('POST', '/api/appointments', { token, body: { doctorId, scheduledAt } }),
  cancelAppointment: (token: string, id: string) =>
    request<void>('DELETE', `/api/appointments/${encodeURIComponent(id)}`, { token }),
}
