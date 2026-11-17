import { useEffect, useState } from 'react'
import { Platform } from 'react-native'
import * as Application from 'expo-application'
import { readData } from '../api/client'

export type ReleasePolicy = {
  minVersionCode: number
  latestVersionCode: number
  url: string | null
  message: string
}

type ReleaseState =
  | { status: 'checking'; policy: null }
  | { status: 'ok'; policy: null }
  | { status: 'required'; policy: ReleasePolicy }

type ReleasePayload = {
  min_version_code?: number
  latest_version_code?: number
  url?: string | null
  message?: string | null
}

function localAndroidVersionCode(): number | null {
  if (Platform.OS !== 'android') return null
  const code = Number(Application.nativeBuildVersion)
  return Number.isFinite(code) && code > 0 ? code : null
}

/** Fail-open: sem rede ou sem versionCode, o app abre. Só bloqueia com resposta válida e versão abaixo do mínimo. */
export async function checkRequiredRelease(): Promise<ReleaseState> {
  const local = localAndroidVersionCode()
  if (local === null) return { status: 'ok', policy: null }

  try {
    const data = await readData<ReleasePayload>('/api/v1/app/release?platform=android')
    const min = Number(data?.min_version_code ?? 0)
    if (!Number.isFinite(min) || min <= 0 || local >= min) return { status: 'ok', policy: null }
    const url = typeof data?.url === 'string' && data.url.trim() ? data.url.trim() : null
    const message =
      typeof data?.message === 'string' && data.message.trim()
        ? data.message.trim()
        : 'Há uma versão nova do SIGHosp. Atualize para continuar.'
    return {
      status: 'required',
      policy: {
        minVersionCode: min,
        latestVersionCode: Number(data?.latest_version_code ?? min) || min,
        url,
        message,
      },
    }
  } catch {
    return { status: 'ok', policy: null }
  }
}

export function useRequiredRelease(): ReleaseState {
  const [state, setState] = useState<ReleaseState>({ status: 'checking', policy: null })

  useEffect(() => {
    let active = true
    void checkRequiredRelease().then((next) => {
      if (active) setState(next)
    })
    return () => {
      active = false
    }
  }, [])

  return state
}
