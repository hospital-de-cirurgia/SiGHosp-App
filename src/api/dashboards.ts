import { Platform } from 'react-native'
import { ApiError, apiBase } from './client'
import { getToken } from '../auth/token'

export type DashboardTabRef = { key: string; name: string; type: string }

export type DashboardSummary = {
  can_publish_indicators?: boolean
  id: number
  name: string
  description: string | null
  forms: { id: number; name: string; goal: string | null }[]
  tabs: DashboardTabRef[]
}

export function dashboardDisplayName(name: string): string {
  const normalized = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleUpperCase('pt-BR')
  if (normalized.includes('NSP') || normalized.includes('NUCLEO DE SEGURANCA DO PACIENTE')) return 'NSP — Segurança do Paciente'
  if (normalized.includes('SCIH')) return 'SCIH — Prevenção de Infecções'
  return name
}

export function dashboardIconKey(name: string): 'nsp' | 'scih' | null {
  const normalized = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleUpperCase('pt-BR')
  if (normalized.includes('NSP') || normalized.includes('NUCLEO DE SEGURANCA DO PACIENTE')) return 'nsp'
  if (normalized.includes('SCIH')) return 'scih'
  return null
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
  filters: { sector_id: number | null; sector_ids?: number[]; goal: string | null }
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
  filters?: { sector_id: number | null; sector_ids?: number[] }
  sectors: GoalSector[]
  sector_options?: { id: number; name: string }[]
  questions: AuditQuestion[]
}

export type AnalysisMonth = { month: string; evaluations: number }

export type AnalysisGoalMonth = Tally & { month: string }

export type AnalysisSector = Tally & { id: number | null; name: string }

export type AnalysisQuestion = Tally & { id: number; text: string }

export type AnalysisGoal = Tally & GoalRef & {
  kind?: 'goal' | 'risk'
  question_details?: AnalysisQuestion[]
  months: AnalysisGoalMonth[]
  sectors: AnalysisSector[]
}

export type IndicatorAnalysisData = {
  tab: DashboardTabRef
  period: { from: string; to: string }
  evaluations: number
  summary: Tally
  /** Série geral (mesma conta da aba Geral) dos últimos meses. */
  history?: MonthTally[]
  filters: { sector_id: number | null; sector_ids?: number[]; goal: string | null }
  sectors: { id: number; name: string }[]
  by_sector: (Tally & { id: number | null; name: string })[]
  by_month: AnalysisMonth[]
  goal_options: GoalRef[]
  goals: AnalysisGoal[]
}

export type HygieneDistribution = { label: string; count: number }

export type HygieneActionGroup = HygieneDistribution & { indications: HygieneDistribution[] }

export type HygieneAuditRecord = {
  id: number
  date: string
  sector: string
  category: string
  indication: string
  shift: string
  author: string
  action: string
  observation: string
}

export type ScihHygieneData = {
  tab: DashboardTabRef
  period: { from: string; to: string }
  evaluations: number
  filters: { sector_id: number | null; sector_ids?: number[] }
  sectors: { id: number; name: string }[]
  monthly: { month: string; evaluations: number; adherence?: Tally }[]
  adherence: Tally
  by_sector: (Tally & { id: number | null; name: string; evaluations?: number })[]
  categories: HygieneDistribution[]
  shifts: HygieneDistribution[]
  technique: Tally
  indications: HygieneDistribution[]
  actions: HygieneActionGroup[]
  records: HygieneAuditRecord[]
  mapping: Record<string, string | null>
}

export type TabData = GoalsBySectorData | SectorHistoryData | QuestionsAuditData | IndicatorAnalysisData | ScihHygieneData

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

export function isScihHygiene(data: TabData): data is ScihHygieneData {
  return data.tab.type === 'scih_hygiene'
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
  '5': { bar: '#1f8a5b', text: '#ffffff', ink: '#17704a' },
  '6.1': { bar: '#f7b267', text: '#141a2e', ink: '#9a5300' },
  '6.2': { bar: '#e8590c', text: '#ffffff', ink: '#c2410c' },
}

const FALLBACK_COLOR: GoalColor = { bar: '#10182B', text: '#ffffff', ink: '#10182B' }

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

/** Carrega os módulos de download e compartilhamento disponíveis no aplicativo. */
function loadNativePdfModules(): NativePdfModules | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- download nativo só entra quando o aparelho tem o módulo
    const FileSystem = require('expo-file-system/legacy') as typeof import('expo-file-system/legacy')
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- download nativo só entra quando o aparelho tem o módulo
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

    if (Platform.OS === 'android') {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- o visualizador de PDF é opcional nesta build
        const IntentLauncher = require('expo-intent-launcher') as typeof import('expo-intent-launcher')
        const contentUri = await native.FileSystem.getContentUriAsync(finalUri)
        await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
          data: contentUri,
          type: 'application/pdf',
          flags: 1, // Grant the viewer read access to this file.
        })
        return true
      } catch {
        // Devices without a PDF viewer can still share or save the report.
      }
    }

    if (!(await native.Sharing.isAvailableAsync())) return false
    await native.Sharing.shareAsync(finalUri, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: 'Relatório',
    })
    return true
  } catch {
    return false
  }
}

/** Abre o PDF no visualizador disponível, com compartilhamento como alternativa. */
export function alaPdfSource(
  dashboardId: number,
  tabKey: string,
  params: { from: string; to: string; sectorIds?: string[]; goals?: string[] },
): { uri: string; headers: Record<string, string>; cache: false } {
  const query = new URLSearchParams({ from: params.from, to: params.to })
  params.sectorIds?.forEach((id) => query.append('sector_ids[]', id))
  params.goals?.forEach((key) => query.append('goals[]', key))
  const path = `/api/v1/dashboards/${dashboardId}/tabs/${encodeURIComponent(tabKey)}/pdf?${query.toString()}`
  const url = `${apiBase()}${path}`
  const token = getToken()
  const headers: Record<string, string> = { Accept: 'application/pdf' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (apiBase().includes('ngrok')) headers['ngrok-skip-browser-warning'] = 'true'
  return { uri: url, headers, cache: false }
}

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export async function exportIndicatorAnalysisExcel(
  dashboardId: number,
  tabKey: string,
  params: { from: string; to: string; sectorIds?: string[]; goals?: string[] },
): Promise<void> {
  const query = new URLSearchParams({ from: params.from, to: params.to })
  params.sectorIds?.forEach((id) => query.append('sector_ids[]', id))
  params.goals?.forEach((key) => query.append('goals[]', key))
  const path = `/api/v1/dashboards/${dashboardId}/tabs/${encodeURIComponent(tabKey)}/excel?${query.toString()}`
  const url = `${apiBase()}${path}`
  const token = getToken()
  const headers: Record<string, string> = { Accept: XLSX_MIME }
  if (token) headers.Authorization = `Bearer ${token}`
  if (apiBase().includes('ngrok')) headers['ngrok-skip-browser-warning'] = 'true'
  const fallbackName = `analise-indicadores-${params.to.slice(0, 10)}.xlsx`

  if (Platform.OS === 'web') {
    let response: Response
    try {
      response = await fetch(url, { headers })
    } catch {
      throw new ApiError('Não foi possível falar com a API.', 0)
    }
    if (!response.ok) {
      throw new ApiError('Não foi possível gerar a planilha Excel.', response.status)
    }
    const blob = new Blob([await response.arrayBuffer()], { type: XLSX_MIME })
    const filename = filenameFromDisposition(response.headers.get('Content-Disposition'), fallbackName)
    const objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = filename
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
    return
  }

  const native = loadNativePdfModules()
  if (native) {
    try {
      const tempUri = `${native.FileSystem.cacheDirectory}${fallbackName}`
      const result = await native.FileSystem.downloadAsync(url, tempUri, { headers })
      if (result.status < 200 || result.status >= 300) {
        throw new ApiError('Não foi possível gerar a planilha Excel.', result.status)
      }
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
      if (await native.Sharing.isAvailableAsync()) {
        await native.Sharing.shareAsync(finalUri, {
          mimeType: XLSX_MIME,
          UTI: 'org.openxmlformats.spreadsheetml.sheet',
          dialogTitle: 'Exportar detalhamento em Excel',
        })
        return
      }
    } catch (caught) {
      if (caught instanceof ApiError) throw caught
    }
  }

  if (!token) throw new ApiError('Sessão expirada. Entre de novo.', 401)
  throw new ApiError(
    native
      ? 'Não foi possível baixar a planilha. Confira sua conexão e tente novamente.'
      : 'Atualize o aplicativo para baixar e compartilhar planilhas.',
    0,
  )
}

export async function exportAlaPdf(
  dashboardId: number,
  tabKey: string,
  params: { from: string; to: string; sectorIds?: string[]; goals?: string[] },
): Promise<void> {
  const { uri: url, headers } = alaPdfSource(dashboardId, tabKey, params)
  if (Platform.OS === 'web') {
    // Open during the tap so browsers do not block the preview after the fetch.
    const preview = window.open('about:blank', '_blank')
    if (preview) {
      preview.opener = null
      preview.document.title = 'Gerando PDF…'
      preview.document.body.textContent = 'Gerando relatório…'
    }
    let response: Response
    try {
      response = await fetch(url, { headers })
    } catch {
      preview?.close()
      throw new ApiError('Não foi possível falar com a API.', 0)
    }
    if (!response.ok) {
      preview?.close()
      throw new ApiError('Não foi possível gerar o PDF.', response.status)
    }
    let blob: Blob
    try {
      blob = new Blob([await response.arrayBuffer()], { type: 'application/pdf' })
    } catch {
      preview?.close()
      throw new ApiError('Não foi possível carregar o PDF.', 0)
    }
    const filename = filenameFromDisposition(response.headers.get('Content-Disposition'), `${tabKey}.pdf`)
    const objectUrl = URL.createObjectURL(blob)
    if (preview && !preview.closed) {
      preview.location.replace(objectUrl)
      const cleanup = window.setInterval(() => {
        if (preview.closed) {
          URL.revokeObjectURL(objectUrl)
          window.clearInterval(cleanup)
        }
      }, 1000)
      return
    }
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = filename
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
    return
  }

  const native = loadNativePdfModules()
  if (native) {
    const ok = await exportAlaPdfNative(url, headers, `${tabKey}-${params.to.slice(0, 7)}.pdf`, native)
    if (ok) return
  }

  if (!getToken()) throw new ApiError('Sessão expirada. Entre de novo.', 401)
  throw new ApiError(
    native
      ? 'Não foi possível abrir o PDF. Confira sua conexão e tente novamente.'
      : 'Atualize o aplicativo para abrir e compartilhar relatórios.',
    0,
  )
}
