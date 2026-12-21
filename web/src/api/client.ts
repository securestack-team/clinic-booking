// The ONLY place that talks to the API. Contract: see TACHES-SEMAINE.md.
// The access token is never stored here: it is passed in by the caller (AuthContext keeps it in memory).

import { collectPages } from './paging'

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
    throw new ApiError(0, 'Le serveur est injoignable. Réessayez dans un instant.')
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
      return 'Données invalides. Vérifiez le formulaire.'
    case 401:
      return 'Identifiants incorrects ou session expirée.'
    case 403:
      return 'Vous n’avez pas le droit de faire cette action.'
    case 404:
      return 'Élément introuvable.'
    case 409:
      return 'Ce créneau est déjà pris. Choisissez une autre heure.'
    case 429:
      return 'Trop de tentatives. Patientez une minute.'
    default:
      return 'Erreur inattendue du serveur.'
  }
}

export const api = {
  login: (email: string, password: string) =>
    request<AuthResponse>('POST', '/api/auth/login', { body: { email, password } }),
  register: (email: string, password: string) =>
    request<AuthResponse>('POST', '/api/auth/register', { body: { email, password } }),
  listDoctors: (token: string) => request<Doctor[]>('GET', '/api/doctors', { token }),
  // Toutes les pages, dans la limite de MAX_PAGES requêtes (voir paging.ts).
  listAppointments: (token: string) =>
    collectPages((page, pageSize) =>
      request<Appointment[]>('GET', `/api/appointments?page=${page}&pageSize=${pageSize}`, { token }),
    ),
  getAppointment: (token: string, id: string) =>
    request<Appointment>('GET', `/api/appointments/${encodeURIComponent(id)}`, { token }),
  createAppointment: (token: string, doctorId: string, scheduledAt: string) =>
    request<Appointment>('POST', '/api/appointments', { token, body: { doctorId, scheduledAt } }),
  cancelAppointment: (token: string, id: string) =>
    request<void>('DELETE', `/api/appointments/${encodeURIComponent(id)}`, { token }),
}
