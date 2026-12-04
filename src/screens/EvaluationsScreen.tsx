import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { LoadingDots } from '../components/LoadingDots'
import { EvaluationSavedNotice } from '../components/EvaluationSavedNotice'
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native'
import type { RouteProp } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Building2, CalendarDays, ChevronDown, ClipboardList, FilePenLine, FileText, Search, Star, X } from 'lucide-react-native'
import { loadCatalog } from '../api/catalog'
import { prefetchEvaluation } from '../api/evaluationCache'
import { toggleEvaluationConfirmation, toggleEvaluationStar } from '../api/evaluationMutations'
import { api, errorText } from '../api/client'
import { plural, upper, type Evaluation, type FormModel, type PageMeta, type Sector } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { can, PERMS } from '../auth/permissions'
import { MODULE_SHEET_RADIUS, ModuleHeader, ModuleSheet } from '../components/HomeHeader'
import { DateRangeSheet, endOfDay, formatRange, startOfDay, type Range } from '../components/DateRange'
import { HomeEvaluationCard } from '../components/HomeEvaluationCard'
import { EvaluationStatCards, type EvaluationStatKey } from '../components/EvaluationStatCards'
import { PullRefreshControl, PullRefreshIndicator } from '../components/PullRefreshIndicator'
import { FadeIn, PressableScale } from '../components/motion'
import { AlertBox, Choice, EmptyState, Field, SkeletonList, useStatusBar } from '../components/ui'
import { BREAKPOINT_SPLIT, contentFrame, LayoutWidth, SPLIT_LIST_WIDTH, useLayout } from '../layout'
import type { EvaluationParams, EvaluationsStack } from '../navigation/types'
import { EvaluationScreen } from './EvaluationScreen'
import { useModuleDockPadding } from '../navigation/moduleDock'
import { colors, font, radius } from '../theme'

type Period = 'all' | 'today' | '7d' | '30d' | 'month' | 'custom'

/** Avaliações = salvas; Rascunhos = só rascunhos. */
export type EvaluationsMode = 'saved' | 'library'
type SavedLens = 'all' | 'confirmed' | 'starred'
type SavedTally = { total: number; confirmed: number; starred: number }

const PERIODS: { key: Exclude<Period, 'custom'>; label: string }[] = [
  { key: 'all', label: 'Tudo' },
  { key: 'today', label: 'Hoje' },
  { key: '7d', label: '7 dias' },
  { key: '30d', label: '30 dias' },
  { key: 'month', label: 'Este mês' },
]

const PER_PAGE = 20
type EvaluationsPage = { data: Evaluation[]; meta?: PageMeta; tally?: SavedTally }

function rangeFor(period: Period, custom: Range | null): Range | null {
  const now = new Date()
  const today = startOfDay(now)
  if (period === 'today') return { from: today, to: endOfDay(now) }
  if (period === '7d') return { from: new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6), to: endOfDay(now) }
  if (period === '30d') return { from: new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29), to: endOfDay(now) }
  if (period === 'month') return { from: new Date(today.getFullYear(), today.getMonth(), 1), to: endOfDay(now) }
  if (period === 'custom') return custom
  return null
}

export function EvaluationsScreen({ mode = 'saved' }: { mode?: EvaluationsMode }) {
  const layout = useLayout()
  const insets = useSafeAreaInsets()
  const navigation = useNavigation<NativeStackNavigationProp<EvaluationsStack>>()
  const route = useRoute<RouteProp<EvaluationsStack, 'EvaluationsList'>>()
  const entry = route.params?.entry
  const routeLens: SavedLens = mode === 'saved' && (route.params?.lens === 'confirmed' || route.params?.lens === 'starred') ? route.params.lens : 'all'
  const split = layout.isTablet && layout.width >= BREAKPOINT_SPLIT * Math.max(1, layout.fontScale)
  const [pane, setPane] = useState<{ key: number; params: EvaluationParams } | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const paneSeq = useRef(0)

  function openPane(params: EvaluationParams) {
    paneSeq.current += 1
    setPane({ key: paneSeq.current, params })
  }

  const paneNavigation = {
    goBack: () => {
      setPane(null)
      setReloadKey((value) => value + 1)
    },
    replace: (_screen: 'EvaluationEditor', params: EvaluationParams) => {
      openPane(params)
      setReloadKey((value) => value + 1)
    },
    setParams: (params: EvaluationParams) => {
      setPane((current) => (current ? { ...current, params: { ...current.params, ...params } } : current))
      setReloadKey((value) => value + 1)
    },
  }

  return (
    <View style={styles.split}>
      <View style={split ? styles.splitList : pane ? styles.hiddenPane : styles.splitDetail}>
        <LayoutWidth width={split ? SPLIT_LIST_WIDTH : layout.width}>
          <EvaluationsList
            key={entry?.key}
            entryPeriod={entry?.period}
            mode={mode}
            reloadKey={reloadKey}
            routeLens={routeLens}
            selectedId={pane?.params.id}
            onOpen={split ? openPane : (params) => navigation.navigate('EvaluationEditor', params)}
          />
        </LayoutWidth>
      </View>
      <View style={split || pane ? styles.splitDetail : styles.hiddenPane}>
        {pane ? (
          <LayoutWidth width={split ? layout.width - SPLIT_LIST_WIDTH : layout.width}>
            <EvaluationScreen key={pane.key} navigation={paneNavigation} route={{ params: pane.params }} />
          </LayoutWidth>
        ) : (
          <>
            <View style={[styles.splitStatusBar, { height: insets.top }]} />
            <View style={styles.splitEmpty}>
              <EmptyState icon={ClipboardList} message="Selecione uma avaliação" hint="Ela abre aqui, ao lado da lista." />
            </View>
          </>
        )}
      </View>
    </View>
  )
}

function EvaluationsList({
  mode,
  entryPeriod,
  routeLens,
  onOpen,
  selectedId,
  reloadKey = 0,
}: {
  mode: EvaluationsMode
  entryPeriod?: 'today' | 'all'
  routeLens: SavedLens
  onOpen: (params: EvaluationParams) => void
  selectedId?: number
  reloadKey?: number
}) {
  const layout = useLayout()
  const { leaveModule, user } = useAuth()
  const canManage = can(user, PERMS.evaluationsManage)
  const paddingBottom = useModuleDockPadding()
  const multiCol = layout.listColumns > 1
  const [rows, setRows] = useState<Evaluation[]>([])
  const [forms, setForms] = useState<FormModel[]>([])
  const [sectors, setSectors] = useState<Sector[]>([])
  const [lens, setLens] = useState<SavedLens>(routeLens)
  const [tally, setTally] = useState<SavedTally | null>(null)
  const defaultPeriod: Period = entryPeriod ?? (mode === 'saved' ? 'today' : 'all')
  const [formId, setFormId] = useState('')
  const [sectorId, setSectorId] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [period, setPeriod] = useState<Period>(defaultPeriod)
  const [custom, setCustom] = useState<Range | null>(null)
  const [calendar, setCalendar] = useState(false)
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [meta, setMeta] = useState<PageMeta | null>(null)
  const [draftCount, setDraftCount] = useState(0)
  const [todayCount, setTodayCount] = useState<number | null>(null)
  const [starredCount, setStarredCount] = useState(0)
  const [error, setError] = useState('')
  const [switching, setSwitching] = useState(false)
  const pageRef = useRef(1)
  const loadingMoreRef = useRef(false)
  const shownKey = useRef<string | null>(null)
  const requestSeq = useRef(0)
  const pageCache = useRef(new Map<string, { rows: Evaluation[]; meta: PageMeta | null; tally: SavedTally | null }>())
  useStatusBar('light')

  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 350)
    return () => clearTimeout(timer)
  }, [search])

  const range = useMemo(() => rangeFor(period, custom), [custom, period])
  const formOptions = useMemo(() => [{ value: '', label: 'Todos os formulários' }, ...forms.map((form) => ({ value: String(form.id), label: upper(form.name) }))], [forms])
  const sectorOptions = useMemo(() => [{ value: '', label: 'Todos os setores' }, ...sectors.map((sector) => ({ value: String(sector.id), label: upper(sector.name) }))], [sectors])
  useEffect(() => {
    if (mode === 'saved') setLens(routeLens)
  }, [mode, routeLens])

  const drafts = mode === 'library'
  const starred = mode === 'saved' && lens === 'starred'
  const confirmedOnly = mode === 'saved' && lens === 'confirmed'
  const title = mode === 'saved' ? 'Avaliações' : 'Rascunhos'

  const listNavigation = useNavigation<NativeStackNavigationProp<EvaluationsStack>>()

  function selectStat(key: EvaluationStatKey) {
    if (key === 'drafts') {
      if (mode !== 'library') {
        listNavigation.getParent()?.navigate('Salvos', { screen: 'EvaluationsList', params: { slice: 'draft' } })
      }
      return
    }
    if (mode === 'library') {
      listNavigation.getParent()?.navigate('Avaliacoes', {
        screen: 'EvaluationsList',
        params: { lens: key === 'starred' ? 'starred' : 'all', entry: { period: key === 'today' ? 'today' : 'all', key: Date.now() } },
      })
      return
    }
    setFormId('')
    setSectorId('')
    setSearch('')
    setTerm('')
    setCustom(null)
    if (key === 'today') {
      setLens('all')
      setPeriod('today')
      listNavigation.setParams({ lens: 'all' })
    } else {
      setLens('starred')
      setPeriod('all')
      listNavigation.setParams({ lens: 'starred' })
    }
  }

  const refreshCounts = useCallback(async () => {
    try {
      const body = await api<{ data: { today: number; drafts: number; starred: number } }>('/api/v1/formularios/evaluations/summary')
      setTodayCount(body.data.today)
      setDraftCount(body.data.drafts)
      setStarredCount(body.data.starred)
    } catch {
      /* mantém o último valor conhecido */
    }
  }, [])

  const fetchPage = useCallback(
    async (page: number, mode: 'replace' | 'append' | 'refresh') => {
      const query = new URLSearchParams()
      query.set('page', String(page))
      query.set('per_page', String(PER_PAGE))
      if (drafts) query.set('status', 'draft')
      else {
        query.set('status', 'saved')
        if (confirmedOnly) query.set('confirmed', '1')
        if (starred) query.set('starred', '1')
      }
      if (formId) query.set('form_id', formId)
      if (sectorId) query.set('sector_id', sectorId)
      if (term) query.set('search', term)
      if (range) {
        query.set('created_from', range.from.toISOString())
        query.set('created_to', range.to.toISOString())
      }

      query.delete('page')
      const key = query.toString()
      query.set('page', String(page))
      const sameQuery = shownKey.current === key
      const seq = mode === 'append' ? requestSeq.current : ++requestSeq.current
      if (mode === 'append') {
        loadingMoreRef.current = true
        setLoadingMore(true)
      } else if (mode === 'refresh') {
        setRefreshing(true)
      } else if (!sameQuery) {
        const cached = pageCache.current.get(key)
        if (cached) {
          setRows(cached.rows)
          setMeta(cached.meta)
          if (cached.tally) setTally(cached.tally)
          pageRef.current = 1
          shownKey.current = key
          setError('')
        } else if (shownKey.current === null) {
          setLoading(true)
        } else {
          setSwitching(true)
        }
      }
      if (mode !== 'append') void refreshCounts()

      try {
        const body = await api<EvaluationsPage>(`/api/v1/formularios/evaluations?${query.toString()}`)
        if (seq !== requestSeq.current) return
        if (mode === 'append' && shownKey.current !== key) return
        pageRef.current = page
        setMeta(body.meta ?? null)
        if (body.tally) setTally(body.tally)
        setRows((current) => {
          if (mode !== 'append') return body.data
          const seen = new Set(current.map((row) => row.id))
          return [...current, ...body.data.filter((row) => !seen.has(row.id))]
        })
        if (mode !== 'append') {
          pageCache.current.set(key, { rows: body.data, meta: body.meta ?? null, tally: body.tally ?? null })
          shownKey.current = key
        }
        setError('')
      } catch (caught) {
        if (seq !== requestSeq.current) return
        if (mode !== 'append' && !sameQuery && shownKey.current !== key) setRows([])
        setError(errorText(caught))
      } finally {
        if (seq === requestSeq.current) {
          setLoading(false)
          setRefreshing(false)
          setSwitching(false)
        }
        if (mode === 'append') {
          setLoadingMore(false)
          loadingMoreRef.current = false
        }
      }
    },
    [confirmedOnly, drafts, formId, range, refreshCounts, sectorId, starred, term],
  )

  useFocusEffect(
    useCallback(() => {
      pageRef.current = 1
      void fetchPage(1, 'replace')
    }, [fetchPage]),
  )

  const fetchRef = useRef(fetchPage)
  fetchRef.current = fetchPage
  useEffect(() => {
    if (reloadKey === 0) return
    pageRef.current = 1
    void fetchRef.current(1, 'refresh')
  }, [reloadKey])

  const applyCatalog = useCallback((force = false) => {
    let active = true
    void loadCatalog(force)
      .then((catalog) => {
        if (!active) return
        setForms(catalog.forms)
        setSectors(catalog.sectors)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      return applyCatalog(false)
    }, [applyCatalog]),
  )

  const periodActive = period !== defaultPeriod
  const activeCount = [Boolean(formId), Boolean(sectorId), periodActive, Boolean(term)].filter(Boolean).length
  const appliedFilters = [
    formId ? { key: 'form', label: formOptions.find((option) => option.value === formId)?.label ?? 'Formulário', clear: () => setFormId('') } : null,
    sectorId ? { key: 'sector', label: sectorOptions.find((option) => option.value === sectorId)?.label ?? 'Setor', clear: () => setSectorId('') } : null,
  ].filter((item) => item !== null)
  const totalLabel = meta ? plural(meta.total, 'resultado', 'resultados') : plural(rows.length, 'resultado', 'resultados')
  function clearAll() {
    setFiltersOpen(false)
    setFormId('')
    setSectorId('')
    setPeriod(defaultPeriod)
    setCustom(null)
    setSearch('')
    setTerm('')
  }

  async function onRefresh() {
    applyCatalog(true)
    await fetchPage(1, 'refresh')
  }

  function onEndReached() {
    if (loading || refreshing || loadingMoreRef.current || !meta?.has_more) return
    void fetchPage(pageRef.current + 1, 'append')
  }

  async function toggleStar(item: Evaluation) {
    pageCache.current.clear()
    const next = !item.starred
    setRows((current) => current.map((row) => (row.id === item.id ? { ...row, starred: next } : row)))
    setStarredCount((count) => Math.max(0, count + (next ? 1 : -1)))
    setTally((current) => (current ? { ...current, starred: Math.max(0, current.starred + (next ? 1 : -1)) } : current))
    if (starred && !next) {
      setRows((current) => current.filter((row) => row.id !== item.id))
      setMeta((current) => (current ? { ...current, total: Math.max(0, current.total - 1) } : current))
    }
    try {
      const updated = await toggleEvaluationStar(item.id)
      setRows((current) => current.map((row) => (row.id === item.id ? { ...row, ...updated } : row)))
      void refreshCounts()
    } catch (caught) {
      setRows((current) => current.map((row) => (row.id === item.id ? { ...row, starred: item.starred } : row)))
      setStarredCount((count) => Math.max(0, count + (next ? -1 : 1)))
      setTally((current) => (current ? { ...current, starred: Math.max(0, current.starred + (next ? -1 : 1)) } : current))
      if (starred && !next) {
        setRows((current) => [...current, item])
        setMeta((current) => (current ? { ...current, total: current.total + 1 } : current))
      }
      setError(errorText(caught))
    }
  }

  async function toggleConfirm(item: Evaluation) {
    if (item.status === 'draft') return
    pageCache.current.clear()
    const next = !item.confirmed
    setRows((current) => current.map((row) => (row.id === item.id ? { ...row, confirmed: next } : row)))
    setTally((current) => (current ? { ...current, confirmed: Math.max(0, current.confirmed + (next ? 1 : -1)) } : current))
    if (confirmedOnly && !next) {
      setRows((current) => current.filter((row) => row.id !== item.id))
      setMeta((current) => (current ? { ...current, total: Math.max(0, current.total - 1) } : current))
    }
    try {
      const updated = await toggleEvaluationConfirmation(item.id)
      setRows((current) => current.map((row) => (row.id === item.id ? { ...row, ...updated } : row)))
    } catch (caught) {
      setRows((current) => (confirmedOnly && !next ? [...current, item] : current.map((row) => (row.id === item.id ? { ...row, confirmed: item.confirmed } : row))))
      if (confirmedOnly && !next) setMeta((current) => (current ? { ...current, total: current.total + 1 } : current))
      setTally((current) => (current ? { ...current, confirmed: Math.max(0, current.confirmed + (next ? -1 : 1)) } : current))
      setError(errorText(caught))
    }
  }

  // FlatList + numColumns>1 com data=[] derruba a aba no Android/tablet.
  const grid = !loading && rows.length > 0 && multiCol
  const columns = grid ? layout.listColumns : 1

  return (
    <View style={styles.page}>
      <EvaluationSavedNotice />
      <ModuleHeader title={title} onSwitchModule={() => void leaveModule()} />
      <View style={styles.listFrame}>
        <FlatList
          key={`evaluations-${columns}`}
          style={styles.list}
          contentContainerStyle={{ paddingBottom }}
          data={loading || switching ? [] : rows}
          keyExtractor={(item) => String(item.id)}
          numColumns={columns}
          columnWrapperStyle={grid ? [styles.columnRow, contentFrame(layout)] : undefined}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={9}
          removeClippedSubviews={Platform.OS === 'android' && !filtersOpen}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.35}
          refreshControl={<PullRefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
          ListHeaderComponent={
            <ModuleSheet inList>
              <EvaluationStatCards
                counts={{ today: todayCount, drafts: draftCount, starred: starredCount }}
                selected={mode === 'library' ? 'drafts' : lens === 'starred' ? 'starred' : period === 'today' ? 'today' : undefined}
                onSelect={selectStat}
              />

              <Field accessibilityLabel="Buscar por paciente ou atendimento" icon={Search} placeholder="Paciente ou nº do atendimento" returnKeyType="search" value={search} onChangeText={setSearch} />

              <View style={styles.filtersBlock}>
                <View style={styles.blockHead}>
                  <View style={styles.periodCopy}>
                    <Text accessibilityRole="header" style={styles.blockTitle}>Período</Text>
                    {range ? <Text style={styles.rangeText}>{formatRange(range)}</Text> : null}
                  </View>
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityState={{ expanded: filtersOpen }}
                    style={[styles.filterToggle, (filtersOpen || appliedFilters.length > 0) && styles.chipOn]}
                    onPress={() => setFiltersOpen((open) => !open)}
                  >
                    <Text style={styles.chipTextOn}>{appliedFilters.length ? `Filtros (${appliedFilters.length})` : 'Filtros'}</Text>
                    <ChevronDown color={colors.navy} size={15} strokeWidth={2} style={filtersOpen && styles.filterChevronOpen} />
                  </PressableScale>
                </View>
                <ScrollView horizontal contentContainerStyle={styles.chips} showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                  <Chip active={period === 'custom'} icon label={period === 'custom' && custom ? formatRange(custom) : 'Outro período'} onPress={() => setCalendar(true)} />
                  {PERIODS.map((item) => (
                    <Chip key={item.key} active={period === item.key} label={item.label} onPress={() => setPeriod(item.key)} />
                  ))}
                </ScrollView>

                {filtersOpen ? (
                  <FadeIn from={4} style={styles.filterPanel}>
                    <View style={styles.filterSelects}>
                      <Choice icon={FileText} label="Formulário" title="Filtrar por formulário" value={formId} onChange={setFormId} options={formOptions} variant="chip" />
                      <Choice icon={Building2} label="Setor" title="Filtrar por setor" value={sectorId} onChange={setSectorId} options={sectorOptions} variant="chip" />
                    </View>
                  </FadeIn>
                ) : null}
                {appliedFilters.length && !filtersOpen ? (
                  <View style={styles.appliedFilters}>
                    {appliedFilters.map((item) => (
                      <PressableScale key={item.key} accessibilityLabel={`Remover filtro: ${item.label}`} accessibilityRole="button" style={[styles.chip, styles.chipOn]} onPress={item.clear}>
                        <Text numberOfLines={1} style={[styles.chipTextOn, styles.appliedLabel]}>{item.label}</Text>
                        <X color={colors.navy} size={14} strokeWidth={2.25} />
                      </PressableScale>
                    ))}
                  </View>
                ) : null}
              </View>

              <View style={styles.resultRow}>
                <Text style={styles.resultText}>{loading || switching ? 'Buscando…' : totalLabel}</Text>
                {activeCount ? (
                  <Pressable accessibilityRole="button" style={styles.clear} onPress={clearAll}>
                    <Text style={styles.clearText}>Limpar filtros</Text>
                  </Pressable>
                ) : null}
              </View>

              {error ? <AlertBox tone="error" message={error} /> : null}
              {loading || switching ? <SkeletonList count={5} avatar={false} /> : null}
            </ModuleSheet>
          }
          ItemSeparatorComponent={multiCol ? undefined : ListGap}
          renderItem={({ item }) => (
            <View style={[grid ? styles.listCell : contentFrame(layout), grid && styles.listCellGap]}>
              <HomeEvaluationCard
                enter={false}
                item={item}
                selected={selectedId === item.id}
                swipeEnabled={canManage}
                onConfirm={canManage ? () => void toggleConfirm(item) : undefined}
                onPress={() => {
                  prefetchEvaluation(item.id)
                  onOpen({ id: item.id })
                }}
                onStar={canManage ? () => void toggleStar(item) : undefined}
              />
            </View>
          )}
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.footerLoad}>
                <LoadingDots label="Carregando mais avaliações" size="regular" />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            loading || switching ? undefined : (
              <View style={contentFrame(layout)}>
                <EmptyState
                  icon={starred ? Star : drafts ? FilePenLine : ClipboardList}
                  message={starred ? 'Nenhuma avaliação com estrela' : confirmedOnly ? 'Nenhuma avaliação confirmada' : drafts ? 'Nenhum rascunho' : period === 'today' ? 'Nenhuma avaliação hoje' : 'Nenhuma avaliação neste período'}
                  hint={
                    starred
                      ? 'Deslize um card para a direita para marcar com estrela.'
                      : activeCount
                        ? 'Nenhum registro com esses filtros. Tente outro período.'
                        : drafts
                          ? 'Coloque uma avaliação em rascunho para continuar depois.'
                          : 'Registre uma nova avaliação.'
                  }
                />
              </View>
            )
          }
        />
        <PullRefreshIndicator safeArea={false} visible={refreshing} />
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

function ListGap() {
  return <View style={styles.listGap} />
}

function Chip({ label, active, onPress, icon }: { label: string; active: boolean; onPress: () => void; icon?: boolean }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityState={{ selected: active }} scaleTo={0.97} style={[styles.chip, active && styles.chipOn]} onPress={onPress}>
      {icon ? <CalendarDays color={colors.navy} size={14} strokeWidth={2} /> : null}
      <Text style={[styles.chipText, active && styles.chipTextOn]}>{label}</Text>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  split: { flex: 1, flexDirection: 'row', backgroundColor: colors.page },
  splitList: {
    width: SPLIT_LIST_WIDTH,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.line,
  },
  splitDetail: { flex: 1, backgroundColor: colors.page },
  hiddenPane: { display: 'none' },
  splitStatusBar: { backgroundColor: colors.navyDeep },
  splitEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  page: { flex: 1, position: 'relative', backgroundColor: colors.page },
  listFrame: { flex: 1, position: 'relative', marginTop: -20, backgroundColor: colors.page, borderTopLeftRadius: MODULE_SHEET_RADIUS, borderTopRightRadius: MODULE_SHEET_RADIUS, overflow: 'hidden' },
  list: { flex: 1 },
  filtersBlock: { gap: 8 },
  blockHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  periodCopy: { flex: 1, minWidth: 0, gap: 1 },
  blockTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 13 },
  rangeText: { color: colors.muted, fontFamily: font.semibold, fontSize: 12 },
  filterToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.white },
  filterChevronOpen: { transform: [{ rotate: '180deg' }] },
  filterPanel: { backgroundColor: colors.white, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, paddingTop: 12 },
  filterSelects: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  appliedFilters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  appliedLabel: { flexShrink: 1 },
  chipScroll: { flexGrow: 0 },
  chips: { gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    maxWidth: '100%',
    paddingVertical: 4,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  chipOn: { backgroundColor: colors.navigationSelected, borderColor: colors.brandGlow },
  chipText: { color: colors.body, fontFamily: font.semibold, fontSize: 13 },
  chipTextOn: { color: colors.navy, fontFamily: font.bold },
  resultRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginTop: 4, marginBottom: 4 },
  resultText: { color: colors.muted, fontFamily: font.semibold, fontSize: 12 },
  clear: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  clearText: { color: colors.navy, fontFamily: font.bold, fontSize: 12 },
  columnRow: { gap: 12 },
  listCell: { flex: 1, minWidth: 0 },
  listCellGap: { marginBottom: 12 },
  listGap: { height: 12 },
  footerLoad: { paddingVertical: 16, alignItems: 'center' },
})
