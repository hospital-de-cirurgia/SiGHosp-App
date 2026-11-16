import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'

const KEY = 'formularios.module'
const LAST_KEY = 'formularios.lastModule'
let memory: string | null = null
let last: string | null = null

function webStorage(): Storage | null {
  if (typeof localStorage === 'undefined') return null
  return localStorage
}

async function read(key: string): Promise<string | null> {
  return Platform.OS === 'web' ? (webStorage()?.getItem(key) ?? null) : await SecureStore.getItemAsync(key)
}

async function write(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    webStorage()?.setItem(key, value)
    return
  }
  await SecureStore.setItemAsync(key, value)
}

async function remove(key: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      webStorage()?.removeItem(key)
      return
    }
    await SecureStore.deleteItemAsync(key)
  } catch {
    /* já removido */
  }
}

export async function hydrateModule(): Promise<string | null> {
  try {
    ;[memory, last] = await Promise.all([read(KEY), read(LAST_KEY)])
  } catch {
    memory = null
    last = null
  }
  return memory
}

export function getModule(): string | null {
  return memory
}

/** Último módulo aberto neste aparelho; sobrevive a "trocar módulo", não ao logout. */
export function getLastModule(): string | null {
  return last
}

export async function setModule(module: string): Promise<void> {
  memory = module
  last = module
  await Promise.all([write(KEY, module), write(LAST_KEY, module)])
}

export async function clearModule(): Promise<void> {
  memory = null
  await remove(KEY)
}

export async function clearLastModule(): Promise<void> {
  last = null
  await remove(LAST_KEY)
}
