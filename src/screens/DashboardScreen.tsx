import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { FlashList } from '@shopify/flash-list'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { BarChart3, CalendarDays } from 'lucide-react-native'
import { exportAlaPdf, isGoalsBySector, isIndicatorAnalysis, isQuestionsAudit, isSectorHistory, type DashboardSummary, type TabData } from '../api/dashboards'
import { QuestionsAuditView } from '../components/QuestionsAuditView'
import { AnalysisSkeleton, AuditSkeleton, GeralSkeleton, HistorySkeleton, LoadingBar } from '../components/DashboardLoading'
import { IndicatorAnalysisView, type AnalysisFilter } from '../components/IndicatorAnalysisView'
import { SectorHistoryView, sectorHistoryCopy, type SectorHistoryFilter } from '../components/SectorHistoryView'
import { GoalChartCard } from '../components/GoalChartCard'
import { KpiHero } from '../components/KpiHero'
import { errorText, readData } from '../api/client'
import { plural } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { DateRangeSheet, endOfDay, formatRange, startOfDay, type Range } from '../components/DateRange'
import { PressableScale, useReduceMotion } from '../components/motion'
import { DashboardHeader } from '../components/DashboardHeader'
import { AlertBox, EmptyState } from '../components/ui'
import { contentFrame, useLayout } from '../layout'
import type { DashboardsStack } from '../navigation/types'
import { dashboardEntryKey, peekEntry } from '../modules/entry'
import { colors, font, radius, shadowSoft } from '../theme'
type Props = NativeStackScreenProps<DashboardsStack, 'Dashboard'>
type Period = 'month' | '7d' | '30d' | 'lastMonth' | 'custom'
const PERIODS: { key: Exclude<Period, 'custom'>; label: string }[] = [
  { key: 'month', label: 'Mês atual' },
  { key: '7d', label: '7 dias' },
  { key: '30d', label: '30 dias' },
  { key: 'lastMonth', label: 'Mês anterior' },
]
const MONTH_PERIODS = PERIODS.filter((item) => item.key === 'month' || item.key === 'lastMonth')
const SUPPORTED = ['goals_by_sector', 'sector_history', 'questions_audit', 'indicator_analysis']
const GRID_GAP = 12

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
  const { id } = route.params
  const { leaveModule } = useAuth()
  const isRoot = route.params.direct === true || !navigation.canGoBack()
  const layout = useLayout()
  const seeded = peekEntry<DashboardSummary>(dashboardEntryKey(id))
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(seeded)
  const [tabKey, setTabKey] = useState(seeded?.tabs[0]?.key ?? '')
  const [period, setPeriod] = useState<Period>('month')
  const [custom, setCustom] = useState<Range | null>(null)
  const [calendar, setCalendar] = useState(false)
  const [data, setData] = useState<TabData | null>(null)
  const [historyFilter, setHistoryFilter] = useState<SectorHistoryFilter>({
    sector: '',
    goal: '',
  })
  const [auditSector, setAuditSector] = useState('')
  const [analysisFilter, setAnalysisFilter] = useState<AnalysisFilter>({ sector: '', goal: '' })
  const [loading, setLoading] = useState(true)
  const [switching, setSwitching] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const cache = useRef(new Map<string, TabData>())
  const inflight = useRef(new Map<string, Promise<TabData>>())
  const requestSeq = useRef(0)

  const range = useMemo(() => rangeFor(period, custom), [custom, period])
  const tab = dashboard?.tabs.find((item) => item.key === tabKey) ?? null
  const monthly = tab?.type === 'sector_history'
  const auditTab = tab?.type === 'questions_audit'
  const analysisTab = tab?.type === 'indicator_analysis'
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
    void loadDashboard()
  }, [loadDashboard])

  const ensureTab = useCallback((key: string, query: string) => {
    const cacheKey = `${key}?${query}`
    const hit = cache.current.get(cacheKey)
    if (hit) return Promise.resolve(hit)
    const pending = inflight.current.get(cacheKey)
    if (pending) return pending
    const job = readData<TabData>(`/api/v1/dashboards/${id}/tabs/${key}?${query}`)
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
      if (monthly && historyFilter.sector) query.set('sector_id', historyFilter.sector)
      if (auditTab && auditSector) query.set('sector_id', auditSector)
      if (analysisTab && analysisFilter.sector) query.set('sector_id', analysisFilter.sector)
      const qs = query.toString()
      const cacheKey = `${tabKey}?${qs}`
      const seq = ++requestSeq.current
      if (mode === 'refresh') {
        cache.current.delete(cacheKey)
        inflight.current.delete(cacheKey)
        setRefreshing(true)
      } else if (cache.current.has(cacheKey)) {
        setData(cache.current.get(cacheKey) as TabData)
      } else {
        setSwitching(true)
      }

      try {
        const next = await ensureTab(tabKey, qs)
        if (seq !== requestSeq.current) return
        setData(next)
        setUpdatedAt(new Date())
        setError('')
      } catch (caught) {
        if (seq === requestSeq.current) setError(errorText(caught))
      } finally {
        if (seq === requestSeq.current) {
          setLoading(false)
          setSwitching(false)
          setRefreshing(false)
        }
      }
    },
    [analysisFilter.sector, analysisTab, auditSector, auditTab, ensureTab, historyFilter.sector, id, monthly, range, tabKey],
  )

  useEffect(() => {
    void loadTab()
  }, [loadTab])

  useEffect(() => {
    if (!dashboard || loading) return
    let stop = false
    const pending = dashboard.tabs.filter((item) => item.key !== tabKey)
    const qs = new URLSearchParams({
      from: range.from.toISOString(),
      to: range.to.toISOString(),
    }).toString()
    ;(async () => {
      for (const item of pending) {
        if (stop) return
        try {
          await ensureTab(item.key, qs)
        } catch {
          // A troca mostra o erro se essa aba for aberta.
        }
      }
    })()
    return () => {
      stop = true
    }
  }, [dashboard, ensureTab, loading, range, tabKey])

  const refresh = useCallback(() => {
    cache.current.clear()
    if (!dashboard) void loadDashboard()
    void loadTab('refresh')
  }, [dashboard, loadDashboard, loadTab])

  const exportPdf = useCallback(async () => {
    if (!tabKey || exporting) return
    setExporting(true)
    setExportError('')
    try {
      await exportAlaPdf(id, tabKey, {
        from: range.from.toISOString(),
        to: range.to.toISOString(),
        sectorId: historyFilter.sector || undefined,
      })
    } catch (caught) {
      setExportError(errorText(caught))
    } finally {
      setExporting(false)
    }
  }, [exporting, historyFilter.sector, id, range.from, range.to, tabKey])

  useEffect(() => {
    setExportError('')
  }, [historyFilter.sector, period, tabKey])

  const selectTab = useCallback((key: string) => {
    const next = dashboard?.tabs.find((item) => item.key === key)
    const enteringMonthly = next?.type === 'sector_history'
    const nextPeriod = enteringMonthly && (period === '7d' || period === '30d') ? 'month' : period
    if (enteringMonthly) {
      setHistoryFilter((current) => (current.sector === '' && current.goal === '' ? current : { sector: '', goal: '' }))
      if (nextPeriod !== period) setPeriod(nextPeriod)
    }
    const nextRange = nextPeriod === period ? range : rangeFor(nextPeriod, custom)
    const query = new URLSearchParams({
      from: nextRange.from.toISOString(),
      to: nextRange.to.toISOString(),
    })
    if (next?.type === 'questions_audit' && auditSector) query.set('sector_id', auditSector)
    if (next?.type === 'indicator_analysis' && analysisFilter.sector) query.set('sector_id', analysisFilter.sector)
    const cached = cache.current.get(`${key}?${query.toString()}`)
    if (cached) {
      setData(cached)
      setSwitching(false)
    }
    setTabKey(key)
  }, [analysisFilter.sector, auditSector, custom, dashboard, period, range])

  const current = data && data.tab.key === tabKey ? data : null
  const geral = current && isGoalsBySector(current) ? current : null
  const history = current && isSectorHistory(current) ? current : null
  const audit = current && isQuestionsAudit(current) ? current : null
  const analysis = current && isIndicatorAnalysis(current) ? current : null
  const goals = useMemo(() => (geral?.goals ?? []).filter((goal) => goal.sectors.length > 0), [geral])
  const showGoals = goals.length > 0 && (geral?.evaluations ?? 0) > 0
  const supported = !tab || SUPPORTED.includes(tab.type)

  return (
    <View style={styles.page}>
      <DashboardHeader
        busy={refreshing}
        showBack={!isRoot}
        title={dashboard?.name}
        subtitle={updatedAt ? `Atualizado às ${updatedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}
        tabKey={tabKey}
        tabs={dashboard?.tabs ?? []}
        onBack={isRoot ? undefined : () => navigation.goBack()}
        onRefresh={refresh}
        onSwitchModule={() => void leaveModule()}
        onTab={selectTab}
      />
      <View style={styles.filterBar}>
        <View style={contentFrame(layout)}>
          <ScrollView horizontal contentContainerStyle={styles.track} showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
            {periods.map((item) => (
              <Chip key={item.key} active={period === item.key} label={item.label} onPress={() => setPeriod(item.key)} />
            ))}
            <Chip icon active={period === 'custom'} label={period === 'custom' && custom ? formatRange(custom) : 'Outro'} onPress={() => setCalendar(true)} />
          </ScrollView>
        </View>
      </View>
      <View style={[contentFrame(layout), styles.body, styles.fill]}>
        <LoadingBar active={refreshing && current != null} />

          {error ? (
            <View style={styles.alert}>
              <AlertBox tone="error" message={error} />
              <Pressable accessibilityRole="button" style={styles.retry} onPress={refresh}>
                <Text style={styles.retryText}>Tentar de novo</Text>
              </Pressable>
            </View>
          ) : null}

          {audit ? (
            <QuestionsAuditView busy={switching} data={audit} refreshing={refreshing} sector={auditSector} onRefresh={refresh} onSector={setAuditSector} />
          ) : geral && !switching ? (
            <FlashList
              contentContainerStyle={styles.scroll}
              data={showGoals ? goals : []}
              ItemSeparatorComponent={GoalSeparator}
              keyExtractor={(item) => item.key}
              ListEmptyComponent={<EmptyState icon={BarChart3} message="Sem avaliações no período" hint="Escolha outro período para ver a conformidade das metas." />}
              ListHeaderComponent={
                <View>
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
              refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.navy} colors={[colors.navy]} onRefresh={refresh} />}
              renderItem={({ item, index }) => <GoalChartCard goal={item} reduceMotion={reduceMotion || index > 0} />}
              style={styles.fill}
            />
          ) : (
          <ScrollView
            contentContainerStyle={styles.scroll}
            refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.navy} colors={[colors.navy]} onRefresh={refresh} />}
            showsVerticalScrollIndicator={false}
            style={styles.fill}
          >
          {!supported ? (
            <EmptyState icon={BarChart3} message="Aba indisponível nesta versão" hint="Atualize o aplicativo para ver este painel." />
          ) : history ? (
            <SectorHistoryView
              busy={switching}
              copy={sectorHistoryCopy(tabKey)}
              data={history}
              exportError={exportError}
              exporting={exporting}
              filter={historyFilter}
              wide={layout.isTablet}
              onExport={() => void exportPdf()}
              onFilter={setHistoryFilter}
            />
          ) : analysis ? (
            <IndicatorAnalysisView busy={switching} data={analysis} filter={analysisFilter} onFilter={setAnalysisFilter} />
          ) : error ? null : auditTab ? (
            <AuditSkeleton />
          ) : analysisTab ? (
            <AnalysisSkeleton />
          ) : monthly ? (
            <HistorySkeleton wide={layout.isTablet} />
          ) : (
            <GeralSkeleton />
          )}
          </ScrollView>
          )}
      </View>

      <DateRangeSheet
        open={calendar}
        value={custom}
        onClose={() => setCalendar(false)}
        onApply={(next) => {
          setCustom(next)
          setPeriod('custom')
          setCalendar(false)
        }}
      />
    </View>
  )
}

function GoalSeparator() {
  return <View style={{ height: GRID_GAP }} />
}

function Chip({ label, active, onPress, icon }: { label: string; active: boolean; onPress: () => void; icon?: boolean }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityState={{ selected: active }} scaleTo={0.95} style={[styles.chip, active && styles.chipOn]} onPress={onPress}>
      {icon ? <CalendarDays color={active ? colors.navy : colors.muted} size={14} strokeWidth={2} /> : null}
      <Text style={[styles.chipText, active && styles.chipTextOn]}>{label}</Text>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  scroll: { paddingBottom: 48 },
  filterBar: { backgroundColor: colors.page, paddingTop: 12, paddingBottom: 8 },
  body: { paddingTop: 4 },
  fill: { flex: 1 },
  chipScroll: { marginHorizontal: -4 },
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.fill,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
  },
  chipOn: { backgroundColor: colors.white, ...shadowSoft },
  chipText: { color: colors.muted, fontFamily: font.semibold, fontSize: 13 },
  chipTextOn: { color: colors.ink, fontFamily: font.bold },
  alert: { gap: 8, marginBottom: 12 },
  retry: { alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 2 },
  retryText: { color: colors.navy, fontFamily: font.bold, fontSize: 13 },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 10 },
  sectionTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 15 },
  sectionHint: { color: colors.muted, fontFamily: font.medium, fontSize: 12 },
})
