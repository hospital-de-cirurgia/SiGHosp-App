import { readData } from '../api/client'
import type { DashboardSummary, TabData } from '../api/dashboards'
import { MODULE_DASHBOARDS, MODULE_FORMULARIOS } from '../api/types'
import { endOfDay } from '../components/DateRange'

const FRESH = 20_000

type Slot = { at: number; data: unknown }

const slots = new Map<string, Slot>()
const inflight = new Map<string, Promise<unknown>>()
const draftListeners = new Set<() => void>()
let knownDraftCount: number | null = null

export function getDraftCount(): number | null {
  return knownDraftCount
}

export function setDraftCount(count: number): void {
  if (!Number.isFinite(count)) return
  const next = Math.max(0, Math.round(count))
  if (knownDraftCount === next) return
  knownDraftCount = next
  for (const listener of draftListeners) listener()
}

export function subscribeDraftCount(listener: () => void): () => void {
  draftListeners.add(listener)
  return () => {
    draftListeners.delete(listener)
  }
}

function captureOverviewDrafts(data: unknown) {
  if (!data || typeof data !== 'object') return
  const summary = (data as { summary?: { drafts?: unknown } }).summary
  if (summary && typeof summary.drafts === 'number') setDraftCount(summary.drafts)
}

export const OVERVIEW_KEY = 'formularios.overview'
export const DASHBOARDS_KEY = 'dashboards.list'

export function dashboardEntryKey(id: number): string {
  return `dashboard.${id}`
}

function tabEntryKey(id: number, tabKey: string, query: string) {
  return `dashboard.${id}.tab.${tabKey}?${query}`
}

function remember(key: string, data: unknown) {
  slots.set(key, { at: Date.now(), data })
}

/** Devolve o último valor, mesmo velho — a tela pinta na hora e o ensure revalida. */
export function peekEntry<T>(key: string): T | null {
  const slot = slots.get(key)
  return slot ? (slot.data as T) : null
}

function isFresh(key: string) {
  const slot = slots.get(key)
  return Boolean(slot && Date.now() - slot.at <= FRESH)
}

function ensure<T>(key: string, load: () => Promise<T>, force = false): Promise<T> {
  if (!force) {
    if (isFresh(key)) {
      const known = peekEntry<T>(key)
      if (known) return Promise.resolve(known)
    }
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

export function ensureOverview<T>(softAuth = false): Promise<T> {
  return ensure(OVERVIEW_KEY, () =>
    readData<T>('/api/v1/formularios/overview', softAuth ? { softAuth: true } : undefined).then((data) => {
      captureOverviewDrafts(data)
      return data
    }),
  )
}

export function reloadOverview<T>(): Promise<T> {
  return ensure(
    OVERVIEW_KEY,
    () =>
      readData<T>('/api/v1/formularios/overview').then((data) => {
        captureOverviewDrafts(data)
        return data
      }),
    true,
  )
}

function asDashboardList(value: unknown): DashboardSummary[] {
  return Array.isArray(value) ? (value as DashboardSummary[]) : []
}

export function ensureDashboards(softAuth = false): Promise<DashboardSummary[]> {
  return ensure(DASHBOARDS_KEY, () =>
    readData<unknown>('/api/v1/dashboards', softAuth ? { softAuth: true } : undefined).then((data) => storeDashboards(asDashboardList(data))),
  )
}

export function reloadDashboards(): Promise<DashboardSummary[]> {
  return ensure(DASHBOARDS_KEY, () => readData<unknown>('/api/v1/dashboards').then((data) => storeDashboards(asDashboardList(data))), true)
}

/** Query do mês atual, a mesma da abertura do painel. */
export function dashboardMonthQuery(): string {
  const now = new Date()
  const from = new Date(now.getFullYear(), now.getMonth(), 1)
  const to = endOfDay(now)
  return new URLSearchParams({ from: from.toISOString(), to: to.toISOString() }).toString()
}

export function peekTab(id: number, tabKey: string, query: string): TabData | null {
  return peekEntry<TabData>(tabEntryKey(id, tabKey, query))
}

export function ensureTabData(id: number, tabKey: string, query: string, fresh = false): Promise<TabData> {
  const path = `/api/v1/dashboards/${id}/tabs/${tabKey}?${query}${fresh ? '&fresh=1' : ''}`
  return ensure(tabEntryKey(id, tabKey, query), () => readData<TabData>(path), fresh)
}

export function prefetchDashboard(dashboard: DashboardSummary) {
  const tabKey = dashboard.tabs[0]?.key
  if (!tabKey) return
  void ensureTabData(dashboard.id, tabKey, dashboardMonthQuery()).catch(() => undefined)
}

/** Dispara a primeira leitura do módulo no toque, antes da cena nova montar. */
export function prefetchModule(id: string) {
  if (id === MODULE_FORMULARIOS) void ensureOverview(true).catch(() => undefined)
  if (id === MODULE_DASHBOARDS) void ensureDashboards(true).catch(() => undefined)
}
