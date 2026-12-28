import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { ReportPreview, type ReportPreviewProps } from '../components/ReportPreview'
import { alaPdfSource } from '../api/dashboards'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { BarChart3, Building2, Flag } from 'lucide-react-native'
import { DashboardFilterToolbar, DashboardPeriodBar } from '../components/DashboardFilters'
import { dashboardDisplayName, dashboardIconKey, exportAlaPdf, isGoalsBySector, isIndicatorAnalysis, isQuestionsAudit, isScihHygiene, isSectorHistory, type DashboardSummary, type TabData } from '../api/dashboards'
import { QuestionsAuditView } from '../components/QuestionsAuditView'
import { PullRefreshControl } from '../components/PullRefreshIndicator'
import {
  AnalysisBodySkeleton,
  AnalysisSkeleton,
  AuditBodySkeleton,
  AuditSkeleton,
  DashboardUpdating,
  GeralSkeleton,
  HistoryBodySkeleton,
  HistorySkeleton,
  HygieneBodySkeleton,
  HygieneSkeleton,
} from '../components/DashboardLoading'
import { IndicatorAnalysisView, type AnalysisFilter } from '../components/IndicatorAnalysisView'
import { ScihHygieneView } from '../components/ScihHygieneView'
import { SectorHistoryView, sectorHistoryCopy, type SectorHistoryFilter } from '../components/SectorHistoryView'
import { ExportPdfChip } from '../components/ExportPdfChip'
import { GoalChartCard } from '../components/GoalChartCard'
import { KpiHero } from '../components/KpiHero'
import { errorText, readData } from '../api/client'
import { plural } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { endOfDay, formatRange, startOfDay, type Range } from '../components/DateRange'
import { afterUi, useReduceMotion } from '../components/motion'
import { DashboardHeader } from '../components/DashboardHeader'
import { AlertBox, EmptyState, FilterChip, PrimaryButton } from '../components/ui'
import { contentFrame, useLayout } from '../layout'
import type { DashboardsStack } from '../navigation/types'
import { dashboardEntryKey, peekEntry } from '../modules/entry'
import { colors, font, radius, typography } from '../theme'
type Props = NativeStackScreenProps<DashboardsStack, 'Dashboard'>
type Period = 'month' | '7d' | '30d' | 'lastMonth' | 'custom'
const PERIODS: { key: Exclude<Period, 'custom'>; label: string }[] = [
  { key: 'month', label: 'Mês atual' },
  { key: '7d', label: '7 dias' },
  { key: '30d', label: '30 dias' },
  { key: 'lastMonth', label: 'Mês anterior' },
]
const MONTH_PERIODS = PERIODS.filter((item) => item.key === 'month' || item.key === 'lastMonth')
const SUPPORTED = ['goals_by_sector', 'sector_history', 'questions_audit', 'indicator_analysis', 'scih_hygiene']
const GRID_GAP = 12

function appendSectorIds(query: URLSearchParams, ids: string[]) {
  ids.forEach((id) => query.append('sector_ids[]', id))
}

function rangeFor(period: Period, custom: Range | null): Range {
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth()
  switch (period) {
    case '7d':
      return {
        from: startOfDay(new Date(year, month, now.getDate() - 6)),
        to: endOfDay(now),
      }
    case '30d':
      return {
        from: startOfDay(new Date(year, month, now.getDate() - 29)),
        to: endOfDay(now),
      }
    case 'lastMonth':
      return {
        from: new Date(year, month - 1, 1),
        to: endOfDay(new Date(year, month, 0)),
      }
    case 'custom':
      if (custom) return { from: startOfDay(custom.from), to: endOfDay(custom.to) }
      return { from: new Date(year, month, 1), to: endOfDay(now) }
    default:
      return { from: new Date(year, month, 1), to: endOfDay(now) }
  }
}

export function DashboardScreen({ navigation, route }: Props) {
  const [reportPreview, setReportPreview] = useState<Omit<ReportPreviewProps, 'onClose'> | null>(null)
  const { id } = route.params
  const { leaveModule } = useAuth()
  const isRoot = route.params.direct === true || !navigation.canGoBack()
  const layout = useLayout()
  const wideHistory = layout.innerWidth >= 680 * Math.max(1, layout.fontScale)
  const seeded = peekEntry<DashboardSummary>(dashboardEntryKey(id))
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(seeded)
  const [tabKey, setTabKey] = useState(seeded?.tabs[0]?.key ?? '')
  const [period, setPeriod] = useState<Period>('month')
  const [custom, setCustom] = useState<Range | null>(null)
  const [data, setData] = useState<TabData | null>(null)
  const [historyFilter, setHistoryFilter] = useState<SectorHistoryFilter>({
    sectors: [],
    goals: [],
  })
  const [auditSectors, setAuditSectors] = useState<string[]>([])
  const [analysisFilter, setAnalysisFilter] = useState<AnalysisFilter>({ sectors: [], goals: [] })
  const [, setLoading] = useState(true)
  const [switching, setSwitching] = useState(false)
  const [quietUpdate, setQuietUpdate] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const cache = useRef(new Map<string, TabData>())
  const inflight = useRef(new Map<string, Promise<TabData>>())
  const requestSeq = useRef(0)
  const dataRef = useRef<TabData | null>(null)
  useEffect(() => {
    dataRef.current = data
  }, [data])

  const range = useMemo(() => rangeFor(period, custom), [custom, period])
  const tab = dashboard?.tabs.find((item) => item.key === tabKey) ?? null
  const monthly = tab?.type === 'sector_history'
  const auditTab = tab?.type === 'questions_audit'
  const analysisTab = tab?.type === 'indicator_analysis'
  const hygieneTab = tab?.type === 'scih_hygiene'
  const periods = monthly ? MONTH_PERIODS : PERIODS
  const reduceMotion = useReduceMotion()

  const loadDashboard = useCallback(async () => {
    try {
      const next = await readData<DashboardSummary>(`/api/v1/dashboards/${id}`)
      setDashboard(next)
      setTabKey((current) => (next.tabs.some((item) => item.key === current) ? current : (next.tabs[0]?.key ?? '')))
      if (!next.tabs.length) setLoading(false)
      setError('')
    } catch (caught) {
      setError(errorText(caught))
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    const task = queueMicrotask(() => {
      void loadDashboard()
    })
    return () => {
      void task
    }
  }, [loadDashboard])

  const ensureTab = useCallback((key: string, query: string, fresh = false) => {
    const cacheKey = `${key}?${query}`
    if (!fresh) {
      const hit = cache.current.get(cacheKey)
      if (hit) return Promise.resolve(hit)
      const pending = inflight.current.get(cacheKey)
      if (pending) return pending
    }
    const path = `/api/v1/dashboards/${id}/tabs/${key}?${query}${fresh ? '&fresh=1' : ''}`
    const job = readData<TabData>(path)
      .then((data) => {
        cache.current.set(cacheKey, data)
        return data
      })
      .finally(() => {
        if (inflight.current.get(cacheKey) === job) inflight.current.delete(cacheKey)
      })
    inflight.current.set(cacheKey, job)
    return job
  }, [id])

  const loadTab = useCallback(
    async (mode: 'auto' | 'refresh' = 'auto') => {
      if (!tabKey) return
      const query = new URLSearchParams({
        from: range.from.toISOString(),
        to: range.to.toISOString(),
      })
      const sectorIds = monthly ? historyFilter.sectors : auditTab ? auditSectors : (analysisTab || hygieneTab) ? analysisFilter.sectors : []
      appendSectorIds(query, sectorIds)
      const qs = query.toString()
      const cacheKey = `${tabKey}?${qs}`
      const seq = ++requestSeq.current

      // Abertura / troca de aba: só memória. Rede só na 1ª vez ou no refresh manual.
      if (mode === 'auto' && cache.current.has(cacheKey)) {
        startTransition(() => {
          setData(cache.current.get(cacheKey) as TabData)
          setLoading(false)
          setSwitching(false)
          setQuietUpdate(false)
          setRefreshing(false)
        })
        return
      }

      const keepContent = dataRef.current?.tab.key === tabKey
      if (mode === 'refresh') {
        cache.current.delete(cacheKey)
        inflight.current.delete(cacheKey)
        setSwitching(false)
        setQuietUpdate(false)
        setRefreshing(true)
      } else {
        setRefreshing(false)
        // Mesma aba: mantém o conteúdo e só mostra “Atualizando…” (evita sumir e voltar).
        setSwitching(!keepContent)
        setQuietUpdate(keepContent)
      }

      try {
        const next = await ensureTab(tabKey, qs, mode === 'refresh')
        if (seq !== requestSeq.current) return
        startTransition(() => {
          setData(next)
          setUpdatedAt(new Date())
          setError('')
          setLoading(false)
          setSwitching(false)
          setQuietUpdate(false)
          setRefreshing(false)
        })
      } catch (caught) {
        if (seq === requestSeq.current) {
          setError(errorText(caught))
          setLoading(false)
          setSwitching(false)
          setQuietUpdate(false)
          setRefreshing(false)
        }
      }
    },
    [analysisFilter.sectors, analysisTab, auditSectors, auditTab, ensureTab, historyFilter.sectors, hygieneTab, monthly, range, tabKey],
  )

  useEffect(() => {
    queueMicrotask(() => {
      void loadTab()
    })
  }, [loadTab])

  const refresh = useCallback(() => {
    cache.current.clear()
    if (!dashboard) void loadDashboard()
    void loadTab('refresh')
  }, [dashboard, loadDashboard, loadTab])

  const exportPdf = useCallback(async () => {
    if (!tabKey || exporting) return
    const params = {
      from: range.from.toISOString(),
      to: range.to.toISOString(),
      ...(monthly ? { sectorIds: historyFilter.sectors, goals: historyFilter.goals } : {}),
    }
    if (Platform.OS === 'android') {
      setReportPreview({
        source: alaPdfSource(id, tabKey, params),
        title: `Relatório · ${dashboard?.tabs.find((tab) => tab.key === tabKey)?.name ?? 'Alas'}`,
        period: formatRange(range),
        orientation: monthly ? 'landscape' : 'portrait',
      })
      return
    }
    setExporting(true)
    setExportError('')
    try {
      await exportAlaPdf(id, tabKey, params)
    } catch (caught) {
      setExportError(errorText(caught))
    } finally {
      setExporting(false)
    }
  }, [dashboard, exporting, historyFilter.goals, historyFilter.sectors, id, monthly, range, tabKey])

  const exportScope = `${tabKey}|${period}|${historyFilter.sectors.join(',')}|${historyFilter.goals.join(',')}`
  const [exportScopeSeen, setExportScopeSeen] = useState(exportScope)
  if (exportScope !== exportScopeSeen) {
    setExportScopeSeen(exportScope)
    setExportError('')
  }

  const selectTab = useCallback((key: string) => {
    const next = dashboard?.tabs.find((item) => item.key === key)
    const enteringMonthly = next?.type === 'sector_history'
    const nextPeriod = enteringMonthly && (period === '7d' || period === '30d') ? 'month' : period
    if (enteringMonthly) {
      setHistoryFilter((current) => (!current.sectors.length && !current.goals.length ? current : { sectors: [], goals: [] }))
      if (nextPeriod !== period) setPeriod(nextPeriod)
    }
    const nextRange = nextPeriod === period ? range : rangeFor(nextPeriod, custom)
    const query = new URLSearchParams({
      from: nextRange.from.toISOString(),
      to: nextRange.to.toISOString(),
    })
    if (next?.type === 'questions_audit') appendSectorIds(query, auditSectors)
    if (next?.type === 'indicator_analysis' || next?.type === 'scih_hygiene') appendSectorIds(query, analysisFilter.sectors)
    const cached = cache.current.get(`${key}?${query.toString()}`)
    setTabKey(key)
    if (cached) {
      // Aba já vista: pinta do cache na hora, sem esqueleto (DESIGN §6 / registro).
      setData(cached)
      setSwitching(false)
      return
    }
    setSwitching(true)
  }, [analysisFilter.sectors, auditSectors, custom, dashboard, period, range])

  const current = data && data.tab.key === tabKey ? data : null
  const geral = current && isGoalsBySector(current) ? current : null
  const history = current && isSectorHistory(current) ? current : null
  const audit = current && isQuestionsAudit(current) ? current : null
  const analysis = current && isIndicatorAnalysis(current) ? current : null
  const hygiene = current && isScihHygiene(current) ? current : null
  const goals = useMemo(() => (geral?.goals ?? []).filter((goal) => goal.sectors.length > 0), [geral])
  const showGoals = goals.length > 0 && (geral?.evaluations ?? 0) > 0
  const supported = !tab || SUPPORTED.includes(tab.type)
  const historyMonths = dashboardIconKey(dashboard?.name ?? '') === 'nsp' && (tabKey === 'alas' || tabKey === 'ccg-cc') ? 2 : undefined
  const historyCopy = sectorHistoryCopy(tabKey)
  const hygieneSectors = useMemo(
    () => (hygiene?.sectors ?? []).map((sector) => ({ value: String(sector.id), label: sector.name })),
    [hygiene],
  )
  const historySectors = useMemo(
    () => (history?.sectors ?? []).map((sector) => ({ value: String(sector.id), label: sector.name })),
    [history],
  )
  const historyGoals = useMemo(
    () => (history?.by_goal ?? []).map((goal) => ({ value: goal.key, label: goal.name })),
    [history],
  )
  const analysisSectors = useMemo(
    () => (analysis?.sectors ?? []).map((sector) => ({ value: String(sector.id), label: sector.name })),
    [analysis],
  )
  const analysisGoals = useMemo(
    () => (analysis?.goal_options ?? []).map((goal) => ({ value: goal.key, label: goal.short })),
    [analysis],
  )
  const auditSectorOptions = useMemo(() => {
    const source = audit?.sector_options ?? audit?.sectors ?? []
    return source.filter((item) => item.id != null).map((item) => ({ value: String(item.id), label: item.name }))
  }, [audit])
  const filterActive = history
    ? historyFilter.sectors.length > 0 || historyFilter.goals.length > 0
    : audit
      ? auditSectors.length > 0
      : analysis
        ? analysisFilter.sectors.length > 0 || analysisFilter.goals.length > 0
        : hygiene
          ? analysisFilter.sectors.length > 0
          : false

  return (
    <View style={styles.page}>
      <DashboardHeader
        busy={refreshing}
        showBack={!isRoot}
        title={dashboard ? dashboardDisplayName(dashboard.name) : route.params.name}
        subtitle={updatedAt ? `Atualizado às ${updatedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}
        tabKey={tabKey}
        tabs={dashboard?.tabs ?? []}
        onBack={isRoot ? undefined : () => navigation.goBack()}
        onSwitchModule={() => void leaveModule()}
        onTab={selectTab}
      />
      <View style={styles.filterBar}>
        <View style={contentFrame(layout)}>
          <DashboardFilterToolbar
            active={filterActive}
            period={(
              <DashboardPeriodBar
                custom={custom}
                options={periods}
                range={range}
                value={period}
                onCustom={(next) => {
                  setCustom(next)
                  setPeriod('custom')
                }}
                onSelect={setPeriod}
              />
            )}
            actions={
              history && !switching ? (
                <ExportPdfChip exporting={exporting} label={historyCopy.pdfLabel} onPress={() => void exportPdf()} />
              ) : geral && !switching ? (
                <ExportPdfChip exporting={exporting} label="Baixar PDF da aba Geral" onPress={() => void exportPdf()} />
              ) : null
            }
            onClear={
              history
                ? () => afterUi(() => setHistoryFilter({ sectors: [], goals: [] }))
                : audit
                  ? () => afterUi(() => setAuditSectors([]))
                  : analysis
                    ? () => afterUi(() => setAnalysisFilter({ sectors: [], goals: [] }))
                    : hygiene
                      ? () => afterUi(() => setAnalysisFilter({ ...analysisFilter, sectors: [] }))
                      : undefined
            }
          >
            {hygiene ? (
              <FilterChip
                icon={Building2}
                label="Ala"
                options={hygieneSectors}
                title="Filtrar por ala"
                values={analysisFilter.sectors}
                onChange={(sectors) => setAnalysisFilter({ ...analysisFilter, sectors })}
              />
            ) : null}
            {history ? (
              <>
                <FilterChip
                  icon={Building2}
                  label={historyCopy.sectorLabel}
                  options={historySectors}
                  title={historyCopy.sectorTitle}
                  values={historyFilter.sectors}
                  onChange={(sectors) => setHistoryFilter({ sectors, goals: [] })}
                />
                <FilterChip
                  icon={Flag}
                  label="Meta"
                  options={historyGoals}
                  title="Qual meta?"
                  values={historyFilter.goals}
                  onChange={(goals) => setHistoryFilter({ ...historyFilter, goals })}
                />
              </>
            ) : null}
            {analysis ? (
              <>
                <FilterChip
                  icon={Building2}
                  label="Setor"
                  options={analysisSectors}
                  title="Qual setor?"
                  values={analysisFilter.sectors}
                  onChange={(sectors) => setAnalysisFilter({ ...analysisFilter, sectors })}
                />
                {analysisGoals.length > 0 ? (
                  <FilterChip
                    icon={Flag}
                    label="Meta"
                    options={analysisGoals}
                    title="Qual meta?"
                    values={analysisFilter.goals}
                    onChange={(goals) => setAnalysisFilter({ ...analysisFilter, goals })}
                  />
                ) : null}
              </>
            ) : null}
            {audit ? (
              <FilterChip
                icon={Building2}
                label="Setor"
                options={auditSectorOptions}
                title="Qual setor?"
                values={auditSectors}
                onChange={setAuditSectors}
              />
            ) : null}
          </DashboardFilterToolbar>
        </View>
      </View>
      <View style={[contentFrame(layout), styles.body, styles.fill]}>
          {error ? (
            <View style={styles.alert}>
              <AlertBox tone="error" message={error} />
              <PrimaryButton title="Tentar novamente" tone="soft" onPress={refresh} />
            </View>
          ) : null}
          {(switching || quietUpdate) && !refreshing ? <DashboardUpdating /> : null}

          {quietUpdate ? (
            <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} style={styles.fill}>
              {audit || auditTab ? (
                <AuditBodySkeleton />
              ) : history || monthly ? (
                <HistoryBodySkeleton compact={historyMonths === 2} wide={wideHistory} />
              ) : hygiene || hygieneTab ? (
                <HygieneBodySkeleton />
              ) : analysis || analysisTab ? (
                <AnalysisBodySkeleton />
              ) : (
                <GeralSkeleton />
              )}
            </ScrollView>
          ) : audit ? (
            <QuestionsAuditView busy={switching} data={audit} refreshing={refreshing} onRefresh={refresh} />
          ) : geral ? (
            <FlatList
              contentContainerStyle={styles.scroll}
              data={showGoals ? goals : []}
              ItemSeparatorComponent={GoalSeparator}
              keyExtractor={(item) => item.key}
              ListEmptyComponent={<EmptyState icon={BarChart3} message="Sem avaliações no período" hint="Escolha outro período para ver a conformidade das metas." />}
              ListHeaderComponent={
                <View>
                  {exportError ? (
                    <View style={styles.alert}>
                      <AlertBox tone="error" message={exportError} />
                    </View>
                  ) : null}
                  <KpiHero
                    evaluations={geral.evaluations}
                    period={formatRange({ from: new Date(geral.period.from), to: new Date(geral.period.to) })}
                    summary={geral.summary}
                    title="Conformidade geral"
                  />
                  {showGoals ? (
                    <View style={styles.sectionHead}>
                      <Text accessibilityRole="header" style={styles.sectionTitle}>
                        {plural(goals.length, 'meta', 'metas')}
                      </Text>
                      <Text style={styles.sectionHint}>por setor, maior → menor</Text>
                    </View>
                  ) : null}
                </View>
              }
              refreshControl={<PullRefreshControl align="viewport" refreshing={refreshing} onRefresh={refresh} />}
              renderItem={({ item, index }) => <GoalChartCard goal={item} reduceMotion={reduceMotion || index > 0} />}
              style={styles.fill}
            />
          ) : (
          <ScrollView
            contentContainerStyle={styles.scroll}
            refreshControl={<PullRefreshControl align="viewport" refreshing={refreshing} onRefresh={refresh} />}
            showsVerticalScrollIndicator={false}
            style={styles.fill}
          >
          {!supported ? (
            <EmptyState icon={BarChart3} message="Aba indisponível nesta versão" hint="Atualize o aplicativo para ver este painel." />
          ) : history ? (
            <SectorHistoryView
              busy={switching}
              copy={historyCopy}
              data={history}
              historyMonths={historyMonths}
              exportError={exportError}
              filter={historyFilter}
              wide={wideHistory}
              onFilter={setHistoryFilter}
            />
          ) : analysis ? (
            <IndicatorAnalysisView busy={switching} data={analysis} filter={analysisFilter} onFilter={setAnalysisFilter} />
          ) : hygiene ? (
            <ScihHygieneView busy={switching} data={hygiene} />
          ) : error ? null : auditTab ? (
            <AuditSkeleton />
          ) : hygieneTab ? (
            <HygieneSkeleton />
          ) : analysisTab ? (
            <AnalysisSkeleton />
          ) : monthly ? (
            <HistorySkeleton wide={wideHistory} />
          ) : (
            <GeralSkeleton />
          )}
          </ScrollView>
          )}
      </View>

      {reportPreview ? <ReportPreview {...reportPreview} onClose={() => setReportPreview(null)} /> : null}
    </View>
  )
}

function GoalSeparator() {
  return <View style={{ height: GRID_GAP }} />
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  scroll: { paddingBottom: 48, flexGrow: 1 },
  filterBar: { marginTop: -20, paddingTop: 14, paddingBottom: 6, backgroundColor: colors.page, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, overflow: 'hidden' },
  body: { paddingTop: 8, position: 'relative' },
  fill: { flex: 1 },
  alert: { gap: 8, marginBottom: 12 },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 10 },
  sectionTitle: { color: colors.ink, fontFamily: font.bold, fontSize: typography.section.fontSize },
  sectionHint: { color: colors.muted, fontFamily: font.medium, fontSize: typography.meta.fontSize },
})
