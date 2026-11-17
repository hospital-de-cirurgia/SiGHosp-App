import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, ApiError, onUnauthorized, readData } from '../api/client'
import type { AppModule, User } from '../api/types'
import { clearLastModule, clearModule, hydrateModule, setModule } from './session'
import { clearToken, getToken, hydrateToken, setToken } from './token'

type AuthContextValue = {
  user: User | null
  modules: AppModule[]
  selectedModule: string | null
  ready: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
  selectModule: (id: string) => Promise<void>
  leaveModule: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

/** Aceita user plano ou envelopado em `{ data: ... }` (JsonResource). */
function asUser(value: unknown): User | null {
  if (!isRecord(value)) return null
  const raw = isRecord(value.data) && typeof value.data.username === 'string' ? value.data : value
  if (typeof raw.username !== 'string' || !raw.username.trim()) return null
  const username = raw.username.trim()
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name : username
  return {
    id: typeof raw.id === 'number' ? raw.id : Number(raw.id) || 0,
    name,
    username,
    email: typeof raw.email === 'string' ? raw.email : null,
    modules: stringList(raw.modules),
    roles: stringList(raw.roles),
    permissions: stringList(raw.permissions),
    is_admin: Boolean(raw.is_admin),
  }
}

function asModules(value: unknown): AppModule[] {
  if (!Array.isArray(value)) return []
  const rows: AppModule[] = []
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id) continue
    rows.push({
      id: item.id,
      name: typeof item.name === 'string' && item.name.trim() ? item.name : item.id,
      description: typeof item.description === 'string' ? item.description : null,
      icon: typeof item.icon === 'string' ? item.icon : null,
      base_path: typeof item.base_path === 'string' ? item.base_path : `/api/v1/${item.id}`,
    })
  }
  return rows
}

async function loadModules(): Promise<AppModule[]> {
  try {
    return asModules(await readData<unknown>('/api/v1/modules'))
  } catch {
    return []
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [modules, setModules] = useState<AppModule[]>([])
  const [selectedModule, setSelectedModule] = useState<string | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const stop = onUnauthorized(() => {
      setUser(null)
      setModules([])
      setSelectedModule(null)
      void clearModule()
    })
    ;(async () => {
      try {
        const [token, saved] = await Promise.all([hydrateToken(), hydrateModule()])
        if (!token) return
        const [me, list] = await Promise.all([readData<unknown>('/api/v1/me'), loadModules()])
        const next = asUser(me)
        if (!next) throw new Error('Sessão inválida.')
        setUser(next)
        setModules(list)
        if (saved && list.some((item) => item.id === saved)) setSelectedModule(saved)
        else await clearModule()
      } catch {
        await clearToken()
        await clearModule()
        setUser(null)
        setModules([])
        setSelectedModule(null)
      } finally {
        setReady(true)
      }
    })()
    return stop
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      modules,
      selectedModule,
      ready,
      async login(username, password) {
        const body = await api<unknown>('/api/v1/auth/login', {
          method: 'POST',
          body: JSON.stringify({ username, password }),
        })
        if (!isRecord(body) || !isRecord(body.data)) {
          throw new ApiError('Resposta de login inválida.', 0)
        }
        const token = typeof body.data.token === 'string' ? body.data.token : ''
        const next = asUser(body.data.user)
        if (!token || !next) throw new ApiError('Resposta de login inválida.', 0)
        await setToken(token)
        await clearModule()
        const list = await loadModules()
        setUser(next)
        setModules(list)
        setSelectedModule(null)
      },
      async logout() {
        try {
          if (getToken()) await api('/api/v1/logout', { method: 'POST' })
        } finally {
          await clearToken()
          await clearModule()
          await clearLastModule()
          setUser(null)
          setModules([])
          setSelectedModule(null)
        }
      },
      async selectModule(id) {
        if (!modules.some((item) => item.id === id)) throw new Error('Módulo indisponível.')
        setSelectedModule(id)
        try {
          await setModule(id)
        } catch (error) {
          setSelectedModule(null)
          throw error
        }
      },
      async leaveModule() {
        setSelectedModule(null)
        await clearModule()
      },
    }),
    [modules, ready, selectedModule, user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('AuthProvider ausente.')
  return value
}
