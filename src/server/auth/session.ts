import { clearSession, getSession, useSession } from '@tanstack/react-start/server'

export interface AuthSessionData {
  userId: number
}

type SessionConfig = Parameters<typeof useSession<AuthSessionData>>[0]

function sessionConfig(): SessionConfig {
  return {
    password: process.env.SESSION_SECRET!,
    name: 'tierwatch_session',
    maxAge: 60 * 60 * 24 * 30,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    },
  }
}

export function getAuthSession() {
  return useSession<AuthSessionData>(sessionConfig())
}

export function readAuthSession() {
  return getSession<AuthSessionData>(sessionConfig())
}

export function clearAuthSession() {
  return clearSession(sessionConfig())
}
