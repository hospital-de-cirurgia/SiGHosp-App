import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, onUnauthorized, readData } from '../api/client'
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

async function loadModules(): Promise<AppModule[]> {
  return readData<AppModule[]>('/api/v1/modules')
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
        const [next, list] = await Promise.all([readData<User>('/api/v1/me'), loadModules()])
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
        const body = await api<{ data: { token?: string; user?: User } }>('/api/v1/auth/login', {
          method: 'POST',
          body: JSON.stringify({ username, password }),
        })
        const token = body.data?.token
        const next = body.data?.user
        if (!token || !next?.username) throw new Error('Resposta de login inválida.')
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
