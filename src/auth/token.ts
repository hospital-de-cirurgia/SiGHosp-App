import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'

const KEY = 'formularios.token'
let memory: string | null = null

function webStorage(): Storage | null {
  if (typeof localStorage === 'undefined') return null
  return localStorage
}

export async function hydrateToken(): Promise<string | null> {
  try {
    memory =
      Platform.OS === 'web'
        ? (webStorage()?.getItem(KEY) ?? null)
        : await SecureStore.getItemAsync(KEY)
  } catch {
    memory = null
  }
  return memory
}

export function getToken(): string | null {
  return memory
}

export async function setToken(token: string): Promise<void> {
  memory = token
  if (Platform.OS === 'web') {
    webStorage()?.setItem(KEY, token)
    return
  }
  await SecureStore.setItemAsync(KEY, token)
}

export async function clearToken(): Promise<void> {
  memory = null
  try {
    if (Platform.OS === 'web') {
      webStorage()?.removeItem(KEY)
      return
    }
    await SecureStore.deleteItemAsync(KEY)
  } catch {
    /* já removido */
  }
}
