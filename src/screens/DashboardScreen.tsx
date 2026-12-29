import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { ReportPreview, type ReportPreviewProps } from '../components/ReportPreview'
import { alaPdfSource } from '../api/dashboards'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { BarChart3, Building2, Flag } from 'lucide-react-native'
import { DashboardPublication, publicationMonth } from '../components/DashboardPublication'
import { DashboardFilterToolbar, DashboardPeriodBar, rangeForPreset } from '../components/DashboardFilters'
import { dashboardDisplayName, dashboardIconKey, exportAlaPdf, exportIndicatorAnalysisExcel, isGoalsBySector, isIndicatorAnalysis, isQuestionsAudit, isScihHygiene, isSectorHistory, type DashboardSummary, type TabData } from '../api/dashboards'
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
import { errorText } from '../api/client'
import { plural } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { endOfDay, formatRange, startOfDay, type Range } from '../components/DateRange'
import { afterUi, useReduceMotion } from '../components/motion'
import { DashboardHeader } from '../components/DashboardHeader'
import { AlertBox, EmptyState, FilterChip, PrimaryButton } from '../components/ui'
import emptyCalendarSearch from '../../assets/animations/empty-calendar-search.json'
import { contentFrame, useLayout } from '../layout'
import type { DashboardsStack } from '../navigation/types'
import { dashboardEntryKey, dashboardMonthQuery, ensureDashboards, ensureTabData, peekEntry, peekTab } from '../modules/entry'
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
  if (period === 'custom' && custom) return { from: startOfDay(custom.from), to: endOfDay(custom.to) }
  return rangeForPreset(period === 'custom' ? 'month' : period)
}

export function DashboardScreen({ navigation, route }: Props) {
  const [reportPreview, setReportPreview] = useState<Omit<ReportPreviewProps, 'onClose'> | null>(null)
  const { id } = route.params
  const { leaveModule } = useAuth()
  const isRoot = route.params.direct === true || !navigation.canGoBack()
  const layout = useLayout()
  const wideHistory = layout.innerWidth >= 680 * Math.max(1, layout.fontScale)
  const seeded = peekEntry<DashboardSummary>(dashboardEntryKey(id))
  const firstTab = seeded?.tabs[0]?.key ?? ''
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(seeded)
  const [tabKey, setTabKey] = useState(firstTab)
  const [period, setPeriod] = useState<Period>('month')
  const [custom, setCustom] = useState<Range | null>(null)
  const [data, setData] = useState<TabData | null>(() => (firstTab ? peekTab(id, firstTab, dashboardMonthQuery()) : null))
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

  const tabQuery = useCallback((key: string, nextRange = range) => {
    const query = new URLSearchParams({
      from: nextRange.from.toISOString(),
      to: nextRange.to.toISOString(),
    })
    const type = dashboard?.tabs.find((item) => item.key === key)?.type
    const sectorIds = type === 'sector_history'
      ? historyFilter.sectors
      : type === 'questions_audit'
        ? auditSectors
        : type === 'indicator_analysis' || type === 'scih_hygiene'
          ? analysisFilter.sectors
          : []
    appendSectorIds(query, sectorIds)
    return query.toString()
  }, [analysisFilter.sectors, auditSectors, dashboard, historyFilter.sectors, range])

  const loadDashboard = useCallback(async () => {
    try {
      const list = await ensureDashboards()
      const next = list.find((item) => item.id === id)
      if (!next) {
        setError('Painel indisponível.')
        setLoading(false)
        return
      }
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
    queueMicrotask(() => {
      void loadDashboard()
    })
  }, [loadDashboard])

  const loadTab = useCallback(
    async (mode: 'auto' | 'refresh' = 'auto') => {
      if (!tabKey) return
      const qs = tabQuery(tabKey)
      const seq = ++requestSeq.current
      const cached = mode === 'refresh' ? null : peekTab(id, tabKey, qs)

      if (cached) {
        startTransition(() => {
          setData(cached)
          setLoading(false)
          setSwitching(false)
          setQuietUpdate(false)
          setRefreshing(false)
        })
      }

      const keepContent = Boolean(cached) || dataRef.current?.tab.key === tabKey
      if (mode === 'refresh') {
        setSwitching(false)
        setQuietUpdate(false)
        setRefreshing(true)
      } else if (!cached) {
        setRefreshing(false)
        setSwitching(!keepContent)
        setQuietUpdate(keepContent)
      }

      try {
        const next = await ensureTabData(id, tabKey, qs, mode === 'refresh')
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
        if (seq === requestSeq.current && !cached) {
          setError(errorText(caught))
          setLoading(false)
          setSwitching(false)
          setQuietUpdate(false)
          setRefreshing(false)
        }
      }
    },
    [id, tabKey, tabQuery],
  )

  useEffect(() => {
    queueMicrotask(() => {
      void loadTab()
    })
  }, [loadTab])

  useEffect(() => {
    if (!dashboard) return
    const query = new URLSearchParams({
      from: range.from.toISOString(),
      to: range.to.toISOString(),
    }).toString()
    let cancelled = false
    const timer = setTimeout(() => {
      void (async () => {
        for (const item of dashboard.tabs) {
          if (cancelled) return
          if (item.key === tabKey || peekTab(id, item.key, query)) continue
          try {
            await ensureTabData(id, item.key, query)
          } catch {
            // Falhas de prefetch não bloqueiam a aba ativa.
          }
        }
      })()
    }, 600)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [dashboard, id, range, tabKey])

  const refresh = useCallback(() => {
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

  const exportExcel = useCallback(async () => {
    if (!tabKey || exporting) return
    setExporting(true)
    setExportError('')
    try {
      await exportIndicatorAnalysisExcel(id, tabKey, {
        from: range.from.toISOString(),
        to: range.to.toISOString(),
        sectorIds: analysisFilter.sectors,
        goals: analysisFilter.goals,
      })
    } catch (caught) {
      setExportError(errorText(caught))
    } finally {
      setExporting(false)
    }
  }, [analysisFilter.goals, analysisFilter.sectors, exporting, id, range, tabKey])

  const exportScope = `${tabKey}|${period}|${historyFilter.sectors.join(',')}|${historyFilter.goals.join(',')}|${analysisFilter.sectors.join(',')}|${analysisFilter.goals.join(',')}`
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
    const cached = peekTab(id, key, query.toString())
    setTabKey(key)
    if (cached) {
      setData(cached)
      setSwitching(false)
      return
    }
    setSwitching(true)
  }, [analysisFilter.sectors, auditSectors, custom, dashboard, id, period, range])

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
  const month = period === '7d' || period === '30d' ? null : publicationMonth(range)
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
        detail
        busy={refreshing}
        showBack
        backHint={isRoot ? 'Volta para a lista de módulos' : 'Volta para a lista de painéis'}
        backLabel={isRoot ? 'Voltar para Módulos' : 'Voltar para Dashboards'}
        title={dashboard ? dashboardDisplayName(dashboard.name) : route.params.name}
        subtitle={updatedAt ? `Atualizado às ${updatedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}
        tabKey={tabKey}
        tabs={dashboard?.tabs ?? []}
        action={dashboard?.id === id && dashboard.can_publish_indicators && month ? (
          <DashboardPublication key={id + '/' + month} id={id} name={dashboard.name} month={month} />
        ) : null}
        onBack={isRoot ? () => void leaveModule() : () => navigation.goBack()}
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
              (history || geral || analysis) && !switching ? (
                history ? (
                  <ExportPdfChip exporting={exporting} label={historyCopy.pdfLabel} onPress={() => void exportPdf()} />
                ) : analysis ? (
                  <ExportPdfChip exporting={exporting} format="excel" label="Baixar detalhamento em Excel" onPress={() => void exportExcel()} />
                ) : (
                  <ExportPdfChip exporting={exporting} label="Baixar PDF da aba Geral" onPress={() => void exportPdf()} />
                )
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
              ListEmptyComponent={<EmptyState icon={BarChart3} lottie={emptyCalendarSearch} message="Sem avaliações no período" hint="Escolha outro período para ver a conformidade das metas." />}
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
            <>
              {exportError ? (
                <View style={styles.alert}>
                  <AlertBox tone="error" message={exportError} />
                </View>
              ) : null}
              <IndicatorAnalysisView busy={switching} data={analysis} filter={analysisFilter} onFilter={setAnalysisFilter} />
            </>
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
  filterBar: {
    marginTop: -20,
    paddingTop: 16,
    paddingBottom: 10,
    backgroundColor: colors.page,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.lineSoft,
    overflow: 'hidden',
  },
  body: { paddingTop: 12, position: 'relative' },
  fill: { flex: 1 },
  alert: { gap: 8, marginBottom: 12 },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, paddingTop: 4, marginBottom: 12 },
  sectionTitle: { color: colors.ink, fontFamily: font.semibold, fontSize: typography.section.fontSize },
  sectionHint: { color: colors.muted, fontFamily: font.medium, fontSize: typography.meta.fontSize },
})
