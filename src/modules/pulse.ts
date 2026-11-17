import { api } from '../api/client'
import { plural } from '../api/types'

export type ModulePulse = { count: number; label: string }

/** O que cada módulo tem esperando pelo usuário. Módulo sem entrada não mostra pulso. */
const PULSES: Record<string, () => Promise<ModulePulse | null>> = {
  formularios: async () => {
    const body = await api<{ data?: { drafts?: number } }>('/api/v1/formularios/evaluations/summary', { softAuth: true })
    const count = Number(body?.data?.drafts ?? 0)
    return count > 0 ? { count, label: plural(count, 'rascunho pendente', 'rascunhos pendentes') } : null
  },
}

let last: Record<string, ModulePulse> | null = null

/** Último resultado conhecido, para a tela abrir sem esperar a rede. */
export function cachedPulses(): Record<string, ModulePulse> | null {
  return last
}

export async function loadPulses(ids: string[]): Promise<Record<string, ModulePulse>> {
  const entries = await Promise.all(
    ids.map(async (id) => {
      const read = PULSES[id]
      if (!read) return null
      try {
        const pulse = await read()
        return pulse ? ([id, pulse] as const) : null
      } catch {
        const known = last?.[id]
        return known ? ([id, known] as const) : null
      }
    }),
  )
  last = Object.fromEntries(entries.filter((entry): entry is readonly [string, ModulePulse] => entry !== null))
  return last
}
