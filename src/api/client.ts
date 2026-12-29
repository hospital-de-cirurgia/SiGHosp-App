import { Platform } from 'react-native'
import { clearToken, getToken } from '../auth/token'

type Listener = () => void
const unauthorized = new Set<Listener>()

export function onUnauthorized(listener: Listener): () => void {
  unauthorized.add(listener)
  return () => unauthorized.delete(listener)
}

export function apiBase(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '')
  // No browser: LAN usa o mesmo host:8000; ngrok/túnel usa EXPO_PUBLIC_API_URL.
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      const host = window.location.hostname
      const tunneled = /\b(ngrok|loca\.lt|trycloudflare|cloudflare)\b/i.test(host)
      if (tunneled) {
        if (fromEnv) return fromEnv
      } else if (host && host !== 'localhost' && host !== '127.0.0.1') {
        return `http://${host}:8000`
      }
    }
    if (fromEnv) return fromEnv
    return 'http://127.0.0.1:8000'
  }
  if (fromEnv) return fromEnv
  // Android: preferir 127.0.0.1 com `adb reverse tcp:8000 tcp:8000`
  // (em alguns emuladores 10.0.2.2 falha). Dispositivo físico: use EXPO_PUBLIC_API_URL.
  return 'http://127.0.0.1:8000'
}

export class ApiError extends Error {
  readonly status: number
  readonly errors: Record<string, string[]>

  constructor(message: string, status: number, errors: Record<string, string[]> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.errors = errors
  }
}

export function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error && error.message) return error.message
  return 'Não foi possível concluir esta ação.'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function fieldErrors(value: unknown): Record<string, string[]> {
  if (!isRecord(value)) return {}
  const errors: Record<string, string[]> = {}
  for (const [key, messages] of Object.entries(value)) {
    if (Array.isArray(messages)) {
      errors[key] = messages.filter((item): item is string => typeof item === 'string')
    }
  }
  return errors
}

export type ApiInit = RequestInit & {
  /** Prefetch/pulso: 401 não derruba a sessão no meio da troca de tela. */
  softAuth?: boolean
}

const DEFAULT_TIMEOUT_MS = 25_000

export async function api<T>(path: string, init: ApiInit = {}): Promise<T> {
  const { softAuth, ...requestInit } = init
  const token = getToken()
  const headers = new Headers(requestInit.headers)
  headers.set('Accept', 'application/json')
  if (requestInit.body) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (apiBase().includes('ngrok')) headers.set('ngrok-skip-browser-warning', 'true')

  const controller = requestInit.signal ? null : new AbortController()
  const timeout = controller ? setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS) : null

  let response: Response
  try {
    response = await fetch(`${apiBase()}${path}`, {
      ...requestInit,
      headers,
      signal: requestInit.signal ?? controller?.signal,
    })
  } catch (caught) {
    if (caught instanceof Error && caught.name === 'AbortError') {
      throw new ApiError('A conexão demorou mais que o esperado. Tente novamente.', 0)
    }
    throw new ApiError('Não foi possível falar com a API.', 0)
  } finally {
    if (timeout) clearTimeout(timeout)
  }

  const text = await response.text()
  let payload: unknown = null
  if (text) {
    try {
      payload = JSON.parse(text) as unknown
    } catch {
      payload = null
    }
  }

  if (response.status === 401 && token && !softAuth) {
    await clearToken()
    unauthorized.forEach((listener) => listener())
  }

  if (!response.ok) {
    const record = isRecord(payload) ? payload : {}
    const errors = fieldErrors(record.errors)
    const firstField = Object.values(errors).flat().find((item) => item.trim())
    const message =
      firstField ||
      (typeof record.message === 'string' && record.message.trim()
        ? record.message.replace(/<[^>]*>/g, '').slice(0, 300)
        : 'Não foi possível concluir esta ação.')
    throw new ApiError(message, response.status, errors)
  }

  return payload as T
}

export async function readData<T>(path: string, init?: ApiInit): Promise<T> {
  const body = await api<unknown>(path, init)
  if (!isRecord(body) || !('data' in body)) {
    throw new ApiError('Resposta inválida da API.', 0)
  }
  return body.data as T
}

/** Percorre páginas até esgotar (pickers/filtros). Limite de segurança evita loop infinito. */
export async function fetchAllPages<T>(path: string, perPage = 100): Promise<T[]> {
  const rows: T[] = []
  let page = 1
  let hasMore = true
  const join = path.includes('?') ? '&' : '?'

  while (hasMore && page <= 50) {
    const body = await api<{ data?: T[]; meta?: { has_more?: boolean } }>(`${path}${join}page=${page}&per_page=${perPage}`)
    const chunk = Array.isArray(body?.data) ? body.data : []
    rows.push(...chunk)
    hasMore = Boolean(body?.meta?.has_more)
    page += 1
  }

  return rows
}
