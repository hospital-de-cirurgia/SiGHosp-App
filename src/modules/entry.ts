import { readData } from '../api/client'
import type { DashboardSummary } from '../api/dashboards'
import { MODULE_DASHBOARDS, MODULE_FORMULARIOS } from '../api/types'

const FRESH = 20_000

type Slot = { at: number; data: unknown }

const slots = new Map<string, Slot>()
const inflight = new Map<string, Promise<unknown>>()

export const OVERVIEW_KEY = 'formularios.overview'
export const DASHBOARDS_KEY = 'dashboards.list'

export function dashboardEntryKey(id: number): string {
  return `dashboard.${id}`
}

function remember(key: string, data: unknown) {
  slots.set(key, { at: Date.now(), data })
}

export function peekEntry<T>(key: string): T | null {
  const slot = slots.get(key)
  if (!slot || Date.now() - slot.at > FRESH) return null
  return slot.data as T
}

function ensure<T>(key: string, load: () => Promise<T>, force = false): Promise<T> {
  if (!force) {
    const known = peekEntry<T>(key)
    if (known) return Promise.resolve(known)
    const pending = inflight.get(key) as Promise<T> | undefined
    if (pending) return pending
  }
  const job = load()
    .then((data) => {
      remember(key, data)
      return data
    })
    .finally(() => {
      if (inflight.get(key) === job) inflight.delete(key)
    })
  inflight.set(key, job)
  return job
}

function storeDashboards(list: DashboardSummary[]) {
  for (const item of list) remember(dashboardEntryKey(item.id), item)
  return list
}

export function ensureOverview<T>(): Promise<T> {
  return ensure(OVERVIEW_KEY, () => readData<T>('/api/v1/formularios/overview'))
}

export function reloadOverview<T>(): Promise<T> {
  return ensure(OVERVIEW_KEY, () => readData<T>('/api/v1/formularios/overview'), true)
}

export function ensureDashboards(): Promise<DashboardSummary[]> {
  return ensure(DASHBOARDS_KEY, () => readData<DashboardSummary[]>('/api/v1/dashboards').then(storeDashboards))
}

export function reloadDashboards(): Promise<DashboardSummary[]> {
  return ensure(DASHBOARDS_KEY, () => readData<DashboardSummary[]>('/api/v1/dashboards').then(storeDashboards), true)
}

/** Dispara a primeira leitura do módulo no toque, antes da cena nova montar. */
export function prefetchModule(id: string) {
  if (id === MODULE_FORMULARIOS) void ensureOverview()
  if (id === MODULE_DASHBOARDS) void ensureDashboards()
}
