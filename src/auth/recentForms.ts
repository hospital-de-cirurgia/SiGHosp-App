import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'

const KEY = 'formularios.recentForms'
const LIMIT = 8
let memory: number[] | null = null

function webStorage(): Storage | null {
  if (typeof localStorage === 'undefined') return null
  return localStorage
}

function parse(raw: string | null): number[] {
  if (!raw) return []
  try {
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return []
    return value.map(Number).filter((id) => Number.isFinite(id) && id > 0)
  } catch {
    return []
  }
}

export async function hydrateRecentForms(): Promise<number[]> {
  try {
    const raw =
      Platform.OS === 'web' ? (webStorage()?.getItem(KEY) ?? null) : await SecureStore.getItemAsync(KEY)
    memory = parse(raw)
  } catch {
    memory = []
  }
  return memory
}

export function getRecentForms(): number[] {
  return memory ?? []
}

export async function rememberForm(id: number): Promise<void> {
  const next = [id, ...(memory ?? []).filter((item) => item !== id)].slice(0, LIMIT)
  memory = next
  const raw = JSON.stringify(next)
  if (Platform.OS === 'web') {
    webStorage()?.setItem(KEY, raw)
    return
  }
  await SecureStore.setItemAsync(KEY, raw)
}
