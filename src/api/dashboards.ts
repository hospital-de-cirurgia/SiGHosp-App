import { Linking, Platform } from 'react-native'
import { ApiError, apiBase } from './client'
import { getToken } from '../auth/token'

export type DashboardTabRef = { key: string; name: string; type: string }

export type DashboardSummary = {
  id: number
  name: string
  description: string | null
  forms: { id: number; name: string; goal: string | null }[]
  tabs: DashboardTabRef[]
}

export type Tally = { yes: number; no: number; na: number; rate: number | null }

export type GoalSector = Tally & { id: number | null; name: string; evaluations: number }

export type Goal = Tally & {
  key: string
  short: string
  name: string
  questions: number
  in_overall?: boolean
  sectors: GoalSector[]
}

export type GoalsBySectorData = {
  tab: DashboardTabRef
  period: { from: string; to: string }
  evaluations: number
  summary: Tally
  goals: Goal[]
}

export type GoalRef = { key: string; short: string; name: string; in_overall?: boolean }

export type MonthTally = Tally & { month: string }

export type SectorHistoryData = {
  tab: DashboardTabRef
  period: { from: string; to: string }
  month: string
  months: number
  sectors: { id: number; name: string }[]
  goals: GoalRef[]
  filters: { sector_id: number | null; goal: string | null }
  evaluations: number
  current: MonthTally
  history: MonthTally[]
  by_goal: (GoalRef & Tally & { history?: MonthTally[]; evaluations?: number })[]
}

export type AuditQuestion = Tally & { id: number; text: string }

export type QuestionsAuditData = {
  tab: DashboardTabRef
  period: { from: string; to: string }
  form_id: number | null
  evaluations: number
  summary: Tally
  filters?: { sector_id: number | null }
  sectors: GoalSector[]
  questions: AuditQuestion[]
}

export type AnalysisMonth = { month: string; evaluations: number }

export type AnalysisGoalMonth = Tally & { month: string }

export type AnalysisSector = Tally & { id: number | null; name: string }

export type AnalysisGoal = Tally & GoalRef & { months: AnalysisGoalMonth[]; sectors: AnalysisSector[] }

export type IndicatorAnalysisData = {
  tab: DashboardTabRef
  period: { from: string; to: string }
  evaluations: number
  summary: Tally
  /** Série geral (mesma conta da aba Geral) dos últimos meses. */
  history?: MonthTally[]
  filters: { sector_id: number | null; goal: string | null }
  sectors: { id: number; name: string }[]
  by_sector: (Tally & { id: number | null; name: string })[]
  by_month: AnalysisMonth[]
  goal_options: GoalRef[]
  goals: AnalysisGoal[]
}

export type TabData = GoalsBySectorData | SectorHistoryData | QuestionsAuditData | IndicatorAnalysisData

export function isGoalsBySector(data: TabData): data is GoalsBySectorData {
  return data.tab.type === 'goals_by_sector'
}

export function isSectorHistory(data: TabData): data is SectorHistoryData {
  return data.tab.type === 'sector_history'
}

export function isQuestionsAudit(data: TabData): data is QuestionsAuditData {
  return data.tab.type === 'questions_audit'
}

export function isIndicatorAnalysis(data: TabData): data is IndicatorAnalysisData {
  return data.tab.type === 'indicator_analysis'
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** "2026-07" → "jul/26" */
export function shortMonth(month: string): string {
  const raw = String(month ?? '')
  const [year, value] = raw.split('-')
  if (!year || !value) return raw || '—'
  return `${MONTHS[Number(value) - 1] ?? value}/${year.slice(2)}`
}

/** "2026-07" → "07/2026" */
export function numericMonth(month: string): string {
  const raw = String(month ?? '')
  const [year, value] = raw.split('-')
  if (!year || !value) return raw || '—'
  return `${value}/${year}`
}

export function goalNumber(goal: Pick<GoalRef, 'short' | 'name'>): string | null {
  return /meta\s*(\d+(?:\.\d+)?)/i.exec(goal.short)?.[1] ?? /meta\s*(\d+(?:\.\d+)?)/i.exec(goal.name)?.[1] ?? null
}

export type GoalColor = { bar: string; text: string; ink: string }

const GOAL_COLORS: Record<string, GoalColor> = {
  '1': { bar: '#c62828', text: '#ffffff', ink: '#b71c1c' },
  '2': { bar: '#f2c014', text: '#141a2e', ink: '#8a6a00' },
  '3': { bar: '#2f4f8f', text: '#ffffff', ink: '#2f4f8f' },
  '4': { bar: '#13204a', text: '#ffffff', ink: '#13204a' },
  '5': { bar: '#1f8a5b', text: '#ffffff', ink: '#1f8a5b' },
  '6.1': { bar: '#f7b267', text: '#141a2e', ink: '#9a5300' },
  '6.2': { bar: '#e8590c', text: '#ffffff', ink: '#c2410c' },
}

const FALLBACK_COLOR: GoalColor = { bar: '#25335d', text: '#ffffff', ink: '#25335d' }

/** Cor fixa por número da meta ("Meta 6.1" → laranja fraco). */
export type GoalTarget = { min: number; excellence?: number }

/** Limite institucional de cada meta de segurança do paciente. A 5 tem mínimo e excelência. */
const GOAL_TARGETS: Record<string, GoalTarget> = {
  '1': { min: 95 },
  '2': { min: 90 },
  '3': { min: 95 },
  '4': { min: 85 },
  '5': { min: 70, excellence: 95 },
  '6.1': { min: 95 },
  '6.2': { min: 90 },
}

export function goalTarget(goal: Pick<GoalRef, 'short' | 'name'>): GoalTarget | null {
  const number = goalNumber(goal)
  return (number && GOAL_TARGETS[number]) || null
}

export function goalTargetLabel(target: GoalTarget): string {
  if (target.excellence != null) return `mín. ${target.min}% · excel. ${target.excellence}%`
  return `≥ ${target.min}%`
}

export type GoalStanding = 'met' | 'minimum' | 'excellence' | 'below'

/** Compara a taxa com o limite. Sem taxa ou sem limite, não há flag. */
export function goalStanding(rate: number | null, target: GoalTarget | null): GoalStanding | null {
  if (rate == null || !target) return null
  if (target.excellence != null && rate >= target.excellence) return 'excellence'
  if (rate >= target.min) return target.excellence != null ? 'minimum' : 'met'
  return 'below'
}

export function goalStandingLabel(standing: GoalStanding): string {
  if (standing === 'excellence') return 'Excelência'
  if (standing === 'minimum') return 'Mínima'
  if (standing === 'met') return 'Na meta'
  return 'Abaixo'
}

/** Flag do card: status + limite relevante (ex. "Na meta · ≥ 95%"). */
export function goalFlagLabel(standing: GoalStanding, target: GoalTarget): string {
  const line = standing === 'excellence' && target.excellence != null ? target.excellence : target.min
  return `${goalStandingLabel(standing)} · ≥ ${line}%`
}

/** Distância em pontos percentuais até o limite que a taxa ainda não alcançou, ou quanto já passou. */
export function goalGap(rate: number | null, target: GoalTarget | null): { label: string; tone: 'ok' | 'warn' | 'danger' } | null {
  if (rate == null || !target) return null
  const points = (value: number) => Math.abs(value - rate).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  if (rate < target.min) return { label: `Falta ${points(target.min)} p.p.`, tone: 'danger' }
  if (target.excellence != null && rate < target.excellence) return { label: `Falta ${points(target.excellence)} p.p. para a excelência`, tone: 'warn' }
  const line = target.excellence ?? target.min
  return { label: `${points(line)} p.p. acima`, tone: 'ok' }
}

export function goalColor(goal: Pick<GoalRef, 'short' | 'name'>): GoalColor {
  const number = goalNumber(goal)
  return (number && GOAL_COLORS[number]) || FALLBACK_COLOR
}

export function formatRate(rate: number | null): string {
  if (rate == null) return '—'
  return `${rate.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
}

/** "Meta 1 - Identificação do Paciente" → "Identificação do Paciente" */
export function goalTitle(goal: Pick<GoalRef, 'name'>): string {
  const parts = goal.name.split(/\s+-\s+/)
  return parts.length > 1 ? parts.slice(1).join(' - ') : goal.name
}

function filenameFromDisposition(header: string | null, fallback: string): string {
  if (!header) return fallback
  const utf = /filename\*=UTF-8''([^;]+)/i.exec(header)
  if (utf?.[1]) {
    try {
      return decodeURIComponent(utf[1].trim())
    } catch {
      /* keep looking */
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header)
  return plain?.[1]?.trim() || fallback
}

type NativePdfModules = {
  FileSystem: typeof import('expo-file-system/legacy')
  Sharing: typeof import('expo-sharing')
}

/** Carrega FS/Sharing só se o binário nativo tiver o módulo; senão a fachada abre no navegador. */
function loadNativePdfModules(): NativePdfModules | null {
  try {
    const FileSystem = require('expo-file-system/legacy') as typeof import('expo-file-system/legacy')
    const Sharing = require('expo-sharing') as typeof import('expo-sharing')
    if (!FileSystem.cacheDirectory) return null
    return { FileSystem, Sharing }
  } catch {
    return null
  }
}

async function exportAlaPdfNative(
  url: string,
  headers: Record<string, string>,
  fallbackName: string,
  native: NativePdfModules,
): Promise<boolean> {
  try {
    const tempUri = `${native.FileSystem.cacheDirectory}${fallbackName}`
    const result = await native.FileSystem.downloadAsync(url, tempUri, { headers })
    if (result.status < 200 || result.status >= 300) return false

    const filename = filenameFromDisposition(
      result.headers?.['Content-Disposition'] ?? result.headers?.['content-disposition'] ?? null,
      fallbackName,
    )
    let finalUri = result.uri
    const namedUri = `${native.FileSystem.cacheDirectory}${filename}`
    if (namedUri !== result.uri) {
      try {
        await native.FileSystem.deleteAsync(namedUri, { idempotent: true })
        await native.FileSystem.moveAsync({ from: result.uri, to: namedUri })
        finalUri = namedUri
      } catch {
        finalUri = result.uri
      }
    }

    if (!(await native.Sharing.isAvailableAsync())) return false
    await native.Sharing.shareAsync(finalUri, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: 'Relatório por ala',
    })
    return true
  } catch {
    return false
  }
}

/** Baixa o PDF da aba Alas: share nativo quando existir; senão abre no navegador (fachada). */
export async function exportAlaPdf(
  dashboardId: number,
  tabKey: string,
  params: { from: string; to: string; sectorId?: string },
): Promise<void> {
  const query = new URLSearchParams({ from: params.from, to: params.to })
  if (params.sectorId) query.set('sector_id', params.sectorId)
  const path = `/api/v1/dashboards/${dashboardId}/tabs/${encodeURIComponent(tabKey)}/pdf?${query.toString()}`
  const url = `${apiBase()}${path}`
  const token = getToken()
  const headers: Record<string, string> = { Accept: 'application/pdf' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (apiBase().includes('ngrok')) headers['ngrok-skip-browser-warning'] = 'true'

  if (Platform.OS === 'web') {
    let response: Response
    try {
      response = await fetch(url, { headers })
    } catch {
      throw new ApiError('Não foi possível falar com a API.', 0)
    }
    if (!response.ok) {
      throw new ApiError('Não foi possível gerar o PDF.', response.status)
    }
    const blob = await response.blob()
    const filename = filenameFromDisposition(response.headers.get('Content-Disposition'), 'alas.pdf')
    const objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = filename
    link.click()
    URL.revokeObjectURL(objectUrl)
    return
  }

  const native = loadNativePdfModules()
  if (native) {
    const ok = await exportAlaPdfNative(url, headers, `alas-${params.to.slice(0, 7)}.pdf`, native)
    if (ok) return
  }

  if (!token) throw new ApiError('Sessão expirada. Entre de novo.', 401)
  const openUrl = `${url}&token=${encodeURIComponent(token)}`
  try {
    await Linking.openURL(openUrl)
  } catch {
    throw new ApiError('Não foi possível abrir o PDF.', 0)
  }
}
