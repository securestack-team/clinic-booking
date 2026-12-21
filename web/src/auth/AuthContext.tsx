import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { api, setUnauthorizedHandler } from '../api/client'
import type { AuthResponse } from '../api/client'

interface AuthState {
  token: string | null
  role: AuthResponse['role'] | null
  email: string | null
  expiresAt: string | null
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthState | null>(null)

// The token lives ONLY in React state (memory). A page refresh logs the user out: this is intended,
// it prevents XSS or disk access from stealing a persisted token.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<(AuthResponse & { email: string }) | null>(null)

  const logout = useCallback(() => setSession(null), [])

  useEffect(() => {
    setUnauthorizedHandler(logout)
  }, [logout])

  const value = useMemo<AuthState>(
    () => ({
      token: session?.accessToken ?? null,
      role: session?.role ?? null,
      email: session?.email ?? null,
      expiresAt: session?.expiresAtUtc ?? null,
      login: async (email, password) => setSession({ ...(await api.login(email, password)), email }),
      register: async (email, password) => setSession({ ...(await api.register(email, password)), email }),
      logout,
    }),
    [session, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
