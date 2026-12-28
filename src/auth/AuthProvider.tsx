import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { api, ApiError, onUnauthorized, readData } from '../api/client'
import type { AppModule, User } from '../api/types'
import { clearLastModule, clearModule, hydrateModule, setModule } from './session'
import { clearToken, getToken, hydrateToken, setToken } from './token'

const INSTALLATION_KEY = 'sighosp.android.installation'

type ModuleList = {
  modules: AppModule[]
  modulesError: 'connection' | 'forbidden' | 'rateLimit' | 'unavailable' | null
}

const emptyList: ModuleList = { modules: [], modulesError: null }

type AuthContextValue = ModuleList & {
  user: User | null
  reloadModules: () => Promise<void>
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
    sector_id: typeof raw.sector_id === 'number' ? raw.sector_id : null,
    sector_name: typeof raw.sector_name === 'string' ? raw.sector_name : null,
    modules: stringList(raw.modules),
    roles: stringList(raw.roles),
    permissions: stringList(raw.permissions),
    is_admin: Boolean(raw.is_admin),
  }
}

function asModules(value: unknown[]): AppModule[] {
  const rows: AppModule[] = []
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id.trim()) continue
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

async function loadModules(): Promise<ModuleList> {
  try {
    const response = await api<unknown>('/api/v1/modules')
    if (isRecord(response) && Array.isArray(response.data)) {
      const modules = asModules(response.data)
      if (modules.length || !response.data.length) return { modules, modulesError: null }
    }
    return { modules: [], modulesError: 'unavailable' }
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) throw error
      if (error.status === 403) return { modules: [], modulesError: 'forbidden' }
      if (error.status === 429) return { modules: [], modulesError: 'rateLimit' }
      if (error.status === 0 || error.status === 408) return { modules: [], modulesError: 'connection' }
    }
    return { modules: [], modulesError: 'unavailable' }
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [list, setList] = useState<ModuleList>(emptyList)
  const [selectedModule, setSelectedModule] = useState<string | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const stop = onUnauthorized(() => {
      setUser(null)
      setList(emptyList)
      setSelectedModule(null)
      void clearModule()
    })
      ; (async () => {
        try {
          const [token, saved] = await Promise.all([hydrateToken(), hydrateModule()])
          if (!token) return
          const [me, result] = await Promise.all([readData<unknown>('/api/v1/me'), loadModules()])
          const next = asUser(me)
          if (!next) throw new Error('Sessão inválida.')
          setUser(next)
          setList(result)
          if (saved && result.modules.some((item) => item.id === saved)) setSelectedModule(saved)
          else if (!result.modulesError) await clearModule()
        } catch {
          await clearToken()
          await clearModule()
          setUser(null)
          setList(emptyList)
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
      ...list,
      selectedModule,
      ready,
      async login(username, password) {
        const android = Platform.OS === 'android'
        const installation = android ? await SecureStore.getItemAsync(INSTALLATION_KEY).catch(() => null) : null
        const body = await api<unknown>('/api/v1/auth/login', {
          method: 'POST',
          body: JSON.stringify({ username, password, ...(android && { client: 'android', installation }) }),
        })
        if (!isRecord(body) || !isRecord(body.data)) {
          throw new ApiError('Resposta de login inválida.', 0)
        }
        const token = typeof body.data.token === 'string' ? body.data.token : ''
        const next = asUser(body.data.user)
        if (!token || !next) throw new ApiError('Resposta de login inválida.', 0)
        if (android && typeof body.data.installation === 'string') {
          await SecureStore.setItemAsync(INSTALLATION_KEY, body.data.installation)
        }
        await setToken(token)
        await clearModule()
        const result = await loadModules()
        setUser(next)
        setList(result)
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
          setList(emptyList)
          setSelectedModule(null)
        }
      },
      async reloadModules() {
        const token = getToken()
        if (!token) return
        try {
          const result = await loadModules()
          if (getToken() !== token) return
          setList((current) => {
            // Falha transitória não apaga módulos que a pessoa já está vendo.
            if (result.modulesError && result.modulesError !== 'forbidden' && current.modules.length) {
              return { modules: current.modules, modulesError: result.modulesError }
            }
            return result
          })
        } catch (error) {
          // O cliente já encerrou a sessão quando a API respondeu com 401.
          if (!(error instanceof ApiError && error.status === 401)) throw error
        }
      },
      async selectModule(id) {
        if (!list.modules.some((item) => item.id === id)) throw new Error('Módulo indisponível.')
        const token = getToken()
        await setModule(id)
        if (token && token === getToken()) setSelectedModule(id)
      },
      async leaveModule() {
        setSelectedModule(null)
        await clearModule()
      },
    }),
    [list, ready, selectedModule, user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('AuthProvider ausente.')
  return value
}
