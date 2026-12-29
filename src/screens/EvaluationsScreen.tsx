import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, LayoutAnimation, Platform, StyleSheet, View } from 'react-native'
import { UpdatingStatus } from '../components/LoadingDots'
import { EvaluationSavedNotice } from '../components/EvaluationSavedNotice'
import { useFocusEffect, useNavigation, useRoute, useScrollToTop } from '@react-navigation/native'
import type { RouteProp } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context'
import { AvaliacoesIcon, EstrelaIcon, FormularioIcon, LenteIcon, PeriodoIcon, RascunhosIcon, SetorIcon } from '../components/SighospIcons'
import emptyCalendarSearch from '../../assets/animations/empty-calendar-search.json'
import { loadCatalog } from '../api/catalog'
import { prefetchEvaluation } from '../api/evaluationCache'
import { toggleEvaluationConfirmation, toggleEvaluationStar } from '../api/evaluationMutations'
import { api, errorText } from '../api/client'
import { plural, upper, type Evaluation, type FormModel, type PageMeta, type Sector } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { can, PERMS } from '../auth/permissions'
import { MODULE_SHEET_RADIUS, ModuleHeader } from '../components/HomeHeader'
import { findLayout, ListFindShell } from '../components/ListFindRail'
import { DateRangeSheet, endOfDay, formatRange, startOfDay, type DatePreset, type Range } from '../components/DateRange'
import { HomeEvaluationCard } from '../components/HomeEvaluationCard'
import { choiceFilter, ListFilters, ListResultBar, type ListFilter } from '../components/ListFilters'
import { type EvaluationStatKey } from '../components/EvaluationStatCards'
import { PullRefreshControl, PullRefreshIndicator } from '../components/PullRefreshIndicator'
import { FadeIn, useReduceMotion } from '../components/motion'
import { AlertBox, EmptyState, InPaneContext, PrimaryButton, SkeletonList, useStatusBar } from '../components/ui'
import { BREAKPOINT_SPLIT, LayoutWidth, SPLIT_LIST_WIDTH, useLayout } from '../layout'
import type { EvaluationParams, EvaluationsStack } from '../navigation/types'
import { EvaluationScreen } from './EvaluationScreen'
import { setDraftCount as publishDraftCount } from '../modules/entry'
import { useReportCreateLead } from '../navigation/createLead'
import { useModuleDockPadding } from '../navigation/moduleDock'
import { colors, motion, radius } from '../theme'

type Period = 'all' | 'today' | '7d' | '30d' | 'month' | 'custom'

/** Avaliações = salvas; Rascunhos = só rascunhos. */
export type EvaluationsMode = 'saved' | 'library'
type SavedLens = 'all' | 'confirmed' | 'starred'
type EvaluationFilters = { formId: string; sectorId: string; period: Period; custom: Range | null; lens: SavedLens }
const LENSES = [
  { value: 'all', label: 'Todas' },
  { value: 'starred', label: 'Com estrela' },
  { value: 'confirmed', label: 'Confirmadas' },
]
type SavedTally = { total: number; confirmed: number; starred: number }

const PERIODS: { key: Exclude<Period, 'custom'>; label: string }[] = [
  { key: 'all', label: 'Tudo' },
  { key: 'today', label: 'Hoje' },
  { key: '7d', label: '7 dias' },
  { key: '30d', label: '30 dias' },
  { key: 'month', label: 'Este mês' },
]

function evaluationsDetail({
  drafts,
  periodLabel,
  loading,
  error,
  total,
}: {
  drafts: boolean
  periodLabel: string
  loading: boolean
  error: string
  total: number | null
}): string {
  if (loading && total == null) return drafts ? 'Carregando rascunhos…' : 'Carregando avaliações…'
  if (error && total == null) return drafts ? 'Não foi possível carregar os rascunhos' : 'Não foi possível carregar as avaliações'
  const count = total ?? 0
  const noun = drafts ? plural(count, 'rascunho', 'rascunhos') : plural(count, 'avaliação', 'avaliações')
  return `${noun} · ${periodLabel}`
}

function evaluationsDetailTone({
  loading,
  error,
  total,
}: {
  loading: boolean
  error: string
  total: number | null
}): 'danger' | 'default' {
  if (loading && total == null) return 'default'
  if (error && total == null) return 'danger'
  return 'default'
}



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
  // O painel da lista ajusta seus próprios filtros à largura que receber.
  const split = layout.isTablet && layout.width >= Math.max(BREAKPOINT_SPLIT, PANE_LIST_MIN + PANE_DETAIL_MIN + PANE_GUTTER + PANE_MARGIN + insets.right) * Math.max(1, layout.fontScale)
  const [pane, setPane] = useState<{ key: number; params: EvaluationParams } | null>(null)
  const [headerDetail, setHeaderDetail] = useState(mode === 'saved' ? 'Carregando avaliações…' : 'Carregando rascunhos…')
  const [headerTone, setHeaderTone] = useState<'danger' | 'default'>('default')
  const [reloadKey, setReloadKey] = useState(0)
  const [listPref, setListPref] = useState<number | null>(null)
  const reduceMotion = useReduceMotion()
  const paneSeq = useRef(0)

  function animateLayout() {
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(motion.base, 'easeInEaseOut', 'opacity'))
  }

  function openPane(params: EvaluationParams) {
    paneSeq.current += 1
    if (!pane) animateLayout()
    setPane({ key: paneSeq.current, params })
  }

  const paneNavigation = {
    goBack: () => {
      animateLayout()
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

  const cardInset = PANE_MARGIN + insets.right
  const maxList = Math.max(0, layout.width - PANE_GUTTER - cardInset - PANE_DETAIL_MIN)
  const half = Math.round((layout.width - PANE_GUTTER - cardInset) / 2)
  const preferredWidth = Math.max(SPLIT_LIST_WIDTH, Math.round(layout.width * 0.4))
  const anchors = [...new Set([0, Math.min(SPLIT_LIST_WIDTH, maxList), Math.min(preferredWidth, maxList), ...(half > SPLIT_LIST_WIDTH + 40 && half <= maxList ? [half] : [])])].sort((a, b) => a - b)
  const listWidth = Math.min(listPref ?? preferredWidth, maxList)
  const twoPane = split && pane !== null
  const cardWidth = Math.max(0, layout.width - listWidth - PANE_GUTTER - cardInset)

  function snapList(next: number) {
    animateLayout()
    setListPref(next)
  }

  return (
    <View style={styles.workspace}>
      {split ? (
        <ModuleHeader detail={headerDetail} detailTone={headerTone} title={mode === 'saved' ? 'Avaliações' : 'Rascunhos'} />
      ) : null}
      <View style={[styles.split, split && styles.splitWorkspace]}>
        <View
          style={
            twoPane
              ? { width: layout.leading + listWidth }
              : split || !pane
                ? styles.splitDetail
                : styles.hiddenPane
          }
        >
          <View style={twoPane && listWidth === 0 ? styles.hiddenPane : styles.splitDetail}>
            <LayoutWidth width={twoPane ? listWidth : layout.width}>
              <EvaluationsList
                key={entry?.key}
                embedded={split}
                entryPeriod={entry?.period}
                mode={mode}
                reloadKey={reloadKey}
                routeLens={routeLens}
                selectedId={pane?.params.id}
                onDetail={split ? (detail, tone) => { setHeaderDetail(detail); setHeaderTone(tone) } : undefined}
                onOpen={split ? openPane : (params) => navigation.navigate('EvaluationEditor', params)}
              />
            </LayoutWidth>
          </View>
        </View>
        {twoPane ? (
          <PaneHandle
            anchors={anchors}
            max={maxList}
            value={listWidth}
            onSnap={snapList}
            onResize={setListPref}
          />
        ) : null}
        {pane && twoPane ? (
          <View style={[styles.paneCard, { marginTop: 0, marginBottom: Math.max(insets.bottom, 8), marginRight: cardInset }]}>
            <SafeAreaInsetsContext.Provider value={NO_INSETS}>
              <InPaneContext.Provider value>
                <LayoutWidth leading={0} width={cardWidth}>
                  <FadeIn key={pane.key} axis="x" from={8} duration={motion.base} style={styles.splitDetail}>
                    <EvaluationScreen navigation={paneNavigation} route={{ params: pane.params }} />
                  </FadeIn>
                </LayoutWidth>
              </InPaneContext.Provider>
            </SafeAreaInsetsContext.Provider>
          </View>
        ) : pane && !split ? (
          <View style={styles.splitDetail}>
            <EvaluationScreen key={pane.key} navigation={paneNavigation} route={{ params: pane.params }} />
          </View>
        ) : null}
      </View>
    </View>
  )
}

const PANE_GUTTER = 48
const PANE_MARGIN = 16
const PANE_LIST_MIN = 360
const PANE_DETAIL_MIN = 480
const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 }

/** Alça entre lista e detalhe: arrasta e prende nas larguras; toque alterna entre elas (0 = lista recolhida). */
function PaneHandle({ anchors, max, value, onSnap, onResize }: {
  anchors: number[]
  max: number
  value: number
  onSnap: (next: number) => void
  onResize: (next: number) => void
}) {
  const [dragging, setDragging] = useState(false)
  const moved = useRef(false)
  const startWidth = useRef(value)
  const frame = useRef<number | null>(null)
  const pendingWidth = useRef(value)
  const touchX = useRef(0)
  const latest = useRef({ anchors, max, value, onSnap, onResize })
  useEffect(() => {
    latest.current = { anchors, max, value, onSnap, onResize }
  }, [anchors, max, onResize, onSnap, value])

  function cancelFrame() {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    frame.current = null
  }

  useEffect(() => cancelFrame, [])

  const collapsed = value === 0
  return (
    <View
      onTouchStart={(event) => {
        touchX.current = event.nativeEvent.pageX
      }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={(event) => Math.abs(event.nativeEvent.pageX - touchX.current) > 4}
      onResponderGrant={() => {
        cancelFrame()
        startWidth.current = latest.current.value
        moved.current = false
        setDragging(true)
      }}
      onResponderMove={(event) => {
        const dx = event.nativeEvent.pageX - touchX.current
        if (!moved.current && Math.abs(dx) < 6) return
        moved.current = true
        const limit = latest.current.max
        pendingWidth.current = Math.min(limit, Math.max(PANE_LIST_MIN, startWidth.current + dx))
        // Coalesce pointer events: resize at most once per display frame.
        if (frame.current === null) {
          frame.current = requestAnimationFrame(() => {
            frame.current = null
            latest.current.onResize(pendingWidth.current)
          })
        }
      }}
      onResponderRelease={(event) => {
        cancelFrame()
        setDragging(false)
        const { anchors: points, max: limit, onSnap: snap } = latest.current
        const start = startWidth.current
        if (!moved.current) {
          snap(points.find((point) => point > start + 2) ?? points[0])
          return
        }
        const raw = start + (event.nativeEvent.pageX - touchX.current)
        if (raw < PANE_LIST_MIN / 2) {
          snap(0)
          return
        }
        const target = Math.min(limit, Math.max(PANE_LIST_MIN, raw))
        const nearest = points.reduce((best, point) => Math.abs(point - target) < Math.abs(best - target) ? point : best, points[0])
        snap(Math.abs(nearest - target) <= 24 ? nearest : target)
      }}
      onResponderTerminate={() => {
        cancelFrame()
        setDragging(false)
        latest.current.onSnap(Math.min(startWidth.current, latest.current.max))
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
      accessibilityHint="Arraste para os lados ou toque para alternar a largura da lista"
      accessibilityLabel={collapsed ? 'Mostrar lista' : 'Largura da lista'}
      accessibilityRole="adjustable"
      accessibilityValue={{ text: collapsed ? 'Lista recolhida' : `${Math.round(value)} pontos` }}
      accessible
      style={styles.paneHandle}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'decrement') onSnap([...anchors].reverse().find((point) => point < value - 2) ?? anchors[0])
        else if (event.nativeEvent.actionName === 'increment') onSnap(anchors.find((point) => point > value + 2) ?? anchors[anchors.length - 1])
        else onSnap(anchors.find((point) => point > value + 2) ?? anchors[0])
      }}
    >
      <View style={[styles.paneHandleBar, dragging && styles.paneHandleBarActive]} />
    </View>
  )
}

function EvaluationsList({
  mode,
  entryPeriod,
  routeLens: lens,
  onOpen,
  selectedId,
  reloadKey = 0,
  embedded = false,
  onDetail,
}: {
  mode: EvaluationsMode
  entryPeriod?: 'today' | 'all'
  routeLens: SavedLens
  onOpen: (params: EvaluationParams) => void
  selectedId?: number
  reloadKey?: number
  embedded?: boolean
  onDetail?: (detail: string, tone: 'danger' | 'default') => void
}) {
  const layout = useLayout()
  const { user } = useAuth()
  const canManage = can(user, PERMS.evaluationsManage)
  const paddingBottom = useModuleDockPadding()
  const { multiCol, frame } = findLayout(layout)
  const [rows, setRows] = useState<Evaluation[]>([])
  const [forms, setForms] = useState<FormModel[]>([])
  const [sectors, setSectors] = useState<Sector[]>([])
  const [, setTally] = useState<SavedTally | null>(null)
  const defaultPeriod: Period = entryPeriod ?? (mode === 'saved' ? 'today' : 'all')
  const [formId, setFormId] = useState('')
  const [sectorId, setSectorId] = useState('')
  const [period, setPeriod] = useState<Period>(defaultPeriod)
  const [custom, setCustom] = useState<Range | null>(null)
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [meta, setMeta] = useState<PageMeta | null>(null)
  const [draftCount, setDraftCount] = useState<number | null>(null)
  const [todayCount, setTodayCount] = useState<number | null>(null)
  const [starredCount, setStarredCount] = useState<number | null>(null)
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

  const drafts = mode === 'library'
  const starred = mode === 'saved' && lens === 'starred'
  const confirmedOnly = mode === 'saved' && lens === 'confirmed'
  const title = mode === 'saved' ? 'Avaliações' : 'Rascunhos'

  const listNavigation = useNavigation<NativeStackNavigationProp<EvaluationsStack>>()

  function selectStat(key: EvaluationStatKey, timeStamp: number) {
    if (key === 'drafts') {
      if (mode !== 'library') {
        listNavigation.getParent()?.navigate('Rascunhos', { screen: 'EvaluationsList', params: { slice: 'draft' } })
      }
      return
    }
    if (mode === 'library') {
      listNavigation.getParent()?.navigate('Avaliacoes', {
        screen: 'EvaluationsList',
        params: { lens: key === 'starred' ? 'starred' : 'all', entry: { period: key === 'today' ? 'today' : 'all', key: timeStamp } },
      })
      return
    }
    clearAll(key === 'today' ? 'today' : 'all', key === 'starred' ? 'starred' : 'all')
  }

  const listRef = useRef<FlatList<Evaluation>>(null)
  useScrollToTop(listRef)
  const refreshCounts = useCallback(async () => {
    try {
      const body = await api<{ data: { today: number; drafts: number; starred: number } }>('/api/v1/formularios/evaluations/summary')
      setTodayCount(body.data.today)
      setDraftCount(body.data.drafts)
      setStarredCount(body.data.starred)
      publishDraftCount(body.data.drafts)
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
        if (mode !== 'append' && !sameQuery && shownKey.current !== key) {
          setRows([])
          setMeta(null)
          shownKey.current = null
        }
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
  useEffect(() => {
    fetchRef.current = fetchPage
  }, [fetchPage])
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

  const defaults: EvaluationFilters = { formId: '', sectorId: '', period: defaultPeriod, custom: null, lens: 'all' }
  const hasFilters = Boolean(formId || sectorId || period !== defaultPeriod || lens !== 'all' || search.trim())
  useReportCreateLead(canManage && !starred && !hasFilters && !loading && !switching && !error && rows.length === 0)
  const totalLabel = plural(meta?.total ?? rows.length, 'resultado', 'resultados')
  const periodLabel = period === 'custom' && range
    ? formatRange(range)
    : period === 'all'
      ? 'Todo o período'
      : (PERIODS.find((item) => item.key === period)?.label ?? 'Todo o período')
  const headerTotal = meta?.total ?? (rows.length ? rows.length : null)
  const headerDetail = evaluationsDetail({
    drafts,
    periodLabel,
    loading: loading || switching,
    error,
    total: headerTotal,
  })
  const headerTone = evaluationsDetailTone({
    loading: loading || switching,
    error,
    total: headerTotal,
  })

  useEffect(() => {
    onDetail?.(headerDetail, headerTone)
  }, [headerDetail, headerTone, onDetail])

  function applyFilters(next: EvaluationFilters) {
    setFormId(next.formId)
    setSectorId(next.sectorId)
    setPeriod(next.period)
    setCustom(next.custom)
    if (next.lens !== lens) listNavigation.setParams({ lens: next.lens })
  }

  function clearAll(period = defaultPeriod, lens: SavedLens = 'all') {
    setSearch('')
    setTerm('')
    applyFilters({ ...defaults, period, lens })
  }

  async function onRefresh() {
    applyCatalog(true)
    await fetchPage(1, 'refresh')
  }

  function onEndReached() {
    if (loading || switching || refreshing || loadingMoreRef.current || !meta?.has_more) return
    void fetchPage(pageRef.current + 1, 'append')
  }

  async function toggleStar(item: Evaluation) {
    pageCache.current.clear()
    const next = !item.starred
    setRows((current) => current.map((row) => (row.id === item.id ? { ...row, starred: next } : row)))
    setStarredCount((count) => count == null ? null : Math.max(0, count + (next ? 1 : -1)))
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
      setStarredCount((count) => count == null ? null : Math.max(0, count + (next ? -1 : 1)))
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
  const grid = !loading && !switching && rows.length > 0 && multiCol
  const columns = grid ? 2 : 1

  const shortcut = drafts ? 'drafts' : starred ? 'starred' : !confirmedOnly && period === 'today' ? 'today' : undefined
  // Só a consulta sem critérios adicionais corresponde ao total do atalho.
  const unrestricted = !sectorId && !formId && !term
  const currentTotal = !loading && !switching && !error && unrestricted ? meta?.total : undefined
  const periodPresets = useMemo<DatePreset[]>(
    () => PERIODS.map((item) => ({
      key: item.key,
      label: item.label,
      range: rangeFor(item.key, null) ?? { from: startOfDay(new Date()), to: endOfDay(new Date()) },
    })),
    [],
  )

  function fields(current: EvaluationFilters, change: (next: EvaluationFilters) => void): ListFilter[] {
    const selected = current.period === period && current.custom === custom ? range : rangeFor(current.period, current.custom)
    const preset = PERIODS.find((item) => item.key === current.period)
    const dates = selected ? formatRange(selected) : 'Todo o período'
    const periodField: ListFilter = {
      label: 'Período',
      icon: PeriodoIcon,
      direct: true,
      text: preset && selected ? `${preset.label} · ${dates}` : dates,
      reset: current.period !== defaultPeriod ? () => change({ ...current, period: defaultPeriod, custom: null }) : undefined,
      picker: (open, close) => (
        <DateRangeSheet
          open={open}
          value={selected}
          presets={periodPresets}
          activePreset={preset?.key ?? null}
          onClose={close}
          onPreset={(key) => change({ ...current, period: key as Period, custom: null })}
          onApply={(custom) => change({ ...current, period: 'custom', custom })}
        />
      ),
    }
    const controls = [periodField]
    if (!drafts) {
      const icon = current.lens === 'starred' ? EstrelaIcon : LenteIcon
      controls.push({
        ...choiceFilter('Avaliações', icon, LENSES, current.lens, (lens) => change({ ...current, lens: lens as SavedLens })),
        textOnlyChip: true,
      })
    }
    return [
      ...controls,
      choiceFilter('Setor', SetorIcon, sectorOptions, current.sectorId, (sectorId) => change({ ...current, sectorId })),
      choiceFilter('Formulário', FormularioIcon, formOptions, current.formId, (formId) => change({ ...current, formId })),
    ]
  }

  const rail = (
    <ListFilters
      search={search}
      placeholder="Paciente ou atendimento"
      searchLabel="Buscar por paciente ou atendimento"
      onSearch={setSearch}
      onSubmit={setTerm}
      value={{ period, custom, formId, sectorId, lens }}
      defaults={defaults}
      onApply={applyFilters}
      fields={fields}
      shortcuts={[
        {
          label: 'Hoje', icon: PeriodoIcon, selected: shortcut === 'today',
          count: shortcut === 'today' ? currentTotal ?? todayCount : todayCount,
          onPress: (time) => selectStat('today', time),
        },
        {
          label: 'Rascunhos', icon: RascunhosIcon, selected: shortcut === 'drafts',
          count: drafts && period === 'all' ? currentTotal ?? draftCount : draftCount,
          onPress: (time) => selectStat('drafts', time),
        },
        {
          label: 'Com estrela', icon: EstrelaIcon, selected: shortcut === 'starred',
          count: starred && period === 'all' ? currentTotal ?? starredCount : starredCount,
          onPress: (time) => selectStat('starred', time),
        },
      ]}
    />
  )

  return (
    <View style={styles.page}>
      <EvaluationSavedNotice />
      {!embedded ? <ModuleHeader detail={headerDetail} detailTone={headerTone} title={title} /> : null}
      <View style={[styles.listFrame, embedded && styles.listFrameEmbedded]}>
        <ListFindShell rail={rail}>
        <ListResultBar
          label={loading || switching ? 'Buscando…' : error && !rows.length ? undefined : totalLabel}
          onClear={hasFilters ? () => clearAll() : undefined}
        />
        {error && !loading && !switching ? (
          <View style={[frame, styles.feedback]}>
            <AlertBox tone="error" message={error} />
            {!rows.length && <PrimaryButton title="Tentar novamente" tone="soft" onPress={() => void onRefresh()} disabled={refreshing} />}
          </View>
        ) : null}
        <FlatList
          ref={listRef}
          key={`evaluations-${columns}`}
          style={styles.list}
          contentContainerStyle={{ paddingBottom, paddingTop: 8, flexGrow: 1 }}
          data={loading || switching ? [] : rows}
          keyExtractor={(item) => String(item.id)}
          numColumns={columns}
          columnWrapperStyle={grid ? [styles.columnRow, frame] : undefined}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={9}
          removeClippedSubviews={Platform.OS === 'android'}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.35}
          refreshControl={<PullRefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
          ListHeaderComponent={
            loading || switching ? (
              <View style={frame}>
                <SkeletonList count={5} avatar={false} />
              </View>
            ) : undefined
          }
          ItemSeparatorComponent={multiCol ? undefined : ListGap}
          renderItem={({ item }) => (
            <View style={[grid ? styles.listCell : frame, grid && styles.listCellGap]}>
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
              <View style={[frame, styles.footerLoad]}>
                <UpdatingStatus align="center" label="Carregando mais avaliações" />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            loading || switching || error ? undefined : (
              <View style={[frame, styles.emptyFill]}>
                <EmptyState
                  icon={starred ? EstrelaIcon : drafts ? RascunhosIcon : AvaliacoesIcon}
                  lottie={!starred && !drafts ? emptyCalendarSearch : undefined}
                  message={starred ? 'Nenhuma avaliação com estrela' : confirmedOnly ? 'Nenhuma avaliação confirmada' : drafts ? 'Nenhum rascunho' : period === 'today' ? 'Nenhuma avaliação hoje' : 'Nenhuma avaliação neste período'}
                  hint={
                    starred
                      ? 'Deslize um card para a direita para marcar com estrela.'
                      : hasFilters
                        ? 'Nenhum registro com esses filtros. Tente outro período.'
                        : drafts
                          ? 'Coloque uma avaliação em rascunho para continuar depois.'
                          : 'Registre uma nova avaliação.'
                  }
                  action={
                    hasFilters
                      ? { title: 'Limpar filtros', tone: 'soft', onPress: () => clearAll() }
                      : canManage && !starred
                        ? { title: 'Nova avaliação', onPress: () => listNavigation.navigate('EvaluationEditor', { pick: true }) }
                        : undefined
                  }
                />
              </View>
            )
          }
        />
        <PullRefreshIndicator safeArea={false} visible={refreshing} />
        </ListFindShell>
      </View>
    </View>
  )
}

function ListGap() {
  return <View style={styles.listGap} />
}

const styles = StyleSheet.create({
  workspace: { flex: 1, backgroundColor: colors.page },
  splitWorkspace: { marginTop: -20, borderTopLeftRadius: MODULE_SHEET_RADIUS, borderTopRightRadius: MODULE_SHEET_RADIUS, overflow: 'hidden', paddingTop: 16 },
  split: { flex: 1, flexDirection: 'row', backgroundColor: colors.page },
  splitDetail: { flex: 1 },
  hiddenPane: { display: 'none' },
  paneCard: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
    borderRadius: radius.lg,
    backgroundColor: colors.page,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  paneHandle: { width: PANE_GUTTER, alignItems: 'center', justifyContent: 'center' },
  paneHandleBar: { width: 4, height: 48, borderRadius: radius.pill, backgroundColor: colors.faint },
  paneHandleBarActive: { width: 4, height: 48, backgroundColor: colors.navy },
  page: { flex: 1, position: 'relative', backgroundColor: colors.page },
  listFrameEmbedded: { marginTop: 0 },
  listFrame: { flex: 1, position: 'relative', marginTop: -20, backgroundColor: colors.page, borderTopLeftRadius: MODULE_SHEET_RADIUS, borderTopRightRadius: MODULE_SHEET_RADIUS, overflow: 'hidden' },
  list: { flex: 1 },
  emptyFill: { flexGrow: 1 },
  feedback: { gap: 8, marginBottom: 8 },
  columnRow: { gap: 12, alignItems: 'stretch' },
  listCell: { flex: 1, minWidth: 0, alignSelf: 'stretch' },
  listCellGap: { marginBottom: 12 },
  listGap: { height: 12 },
  footerLoad: { paddingVertical: 16, alignItems: 'center' },
})
