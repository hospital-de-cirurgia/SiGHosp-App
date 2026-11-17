import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native'
import type { RouteProp } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { BadgeCheck, Building2, CalendarDays, ClipboardList, FilePenLine, FileText, Search, Star, X } from 'lucide-react-native'
import * as Haptics from 'expo-haptics'
import { loadCatalog } from '../api/catalog'
import { prefetchEvaluation } from '../api/evaluationCache'
import { api, errorText } from '../api/client'
import { plural, upper, type Evaluation, type FormModel, type PageMeta, type Sector } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { can, PERMS } from '../auth/permissions'
import { ModuleHeader, ModuleSheet } from '../components/HomeHeader'
import { DateRangeSheet, endOfDay, formatRange, startOfDay, type Range } from '../components/DateRange'
import { HomeEvaluationCard } from '../components/HomeEvaluationCard'
import { FadeIn, PressableScale, Skeleton } from '../components/motion'
import { AlertBox, Choice, EmptyState, Field, SkeletonList, useStatusBar } from '../components/ui'
import { BREAKPOINT_SPLIT, contentFrame, LayoutWidth, SPLIT_LIST_WIDTH, useLayout } from '../layout'
import type { EvaluationParams, EvaluationsStack } from '../navigation/types'
import { EvaluationScreen } from './EvaluationScreen'
import { FAB_CLEARANCE } from '../components/FloatingAction'
import { colors, font, radius, shadowSoft } from '../theme'

type Period = 'all' | 'today' | '7d' | '30d' | 'month' | 'custom'

/** Avaliações = salvas; Salvos = só rascunhos. */
export type EvaluationsMode = 'saved' | 'library'
type SavedLens = 'all' | 'confirmed' | 'starred'
type SavedTally = { total: number; confirmed: number; starred: number }

const LENSES: { key: SavedLens; label: string; icon: typeof ClipboardList; wash: string; ink: string; well: string; onWell: string }[] = [
  { key: 'all', label: 'Quantidade', icon: ClipboardList, wash: colors.navySoft, ink: colors.navy, well: colors.navy, onWell: colors.white },
  { key: 'confirmed', label: 'Confirmadas', icon: BadgeCheck, wash: colors.okSoft, ink: colors.ok, well: colors.ok, onWell: colors.white },
  { key: 'starred', label: 'Estrelas', icon: Star, wash: colors.warnSoft, ink: colors.gold, well: colors.white, onWell: colors.gold },
]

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
  const navigation = useNavigation<NativeStackNavigationProp<EvaluationsStack>>()
  const route = useRoute<RouteProp<EvaluationsStack, 'EvaluationsList'>>()
  const routeLens: SavedLens = mode === 'saved' && (route.params?.lens === 'confirmed' || route.params?.lens === 'starred') ? route.params.lens : 'all'
  const split = layout.isTablet && layout.width >= BREAKPOINT_SPLIT
  const [pane, setPane] = useState<{ key: number; params: EvaluationParams } | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const paneSeq = useRef(0)

  useEffect(() => {
    if (!split) setPane(null)
  }, [split])

  if (!split) {
    return <EvaluationsList mode={mode} routeLens={routeLens} onOpen={(params) => navigation.navigate('EvaluationEditor', params)} />
  }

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
      <View style={styles.splitList}>
        <LayoutWidth width={SPLIT_LIST_WIDTH}>
          <EvaluationsList
            mode={mode}
            reloadKey={reloadKey}
            routeLens={routeLens}
            selectedId={pane?.params.id}
            onOpen={openPane}
          />
        </LayoutWidth>
      </View>
      <View style={styles.splitDetail}>
        {pane ? (
          <LayoutWidth width={Math.max(0, layout.width - SPLIT_LIST_WIDTH)}>
            <EvaluationScreen key={pane.key} navigation={paneNavigation} route={{ params: pane.params }} />
          </LayoutWidth>
        ) : (
          <View style={styles.splitEmpty}>
            <EmptyState icon={ClipboardList} message="Selecione uma avaliação" hint="Ela abre aqui, ao lado da lista." />
          </View>
        )}
      </View>
    </View>
  )
}

function EvaluationsList({
  mode,
  routeLens,
  onOpen,
  selectedId,
  reloadKey = 0,
}: {
  mode: EvaluationsMode
  routeLens: SavedLens
  onOpen: (params: EvaluationParams) => void
  selectedId?: number
  reloadKey?: number
}) {
  const layout = useLayout()
  const { leaveModule, user } = useAuth()
  const canManage = can(user, PERMS.evaluationsManage)
  const multiCol = layout.listColumns > 1
  const [rows, setRows] = useState<Evaluation[]>([])
  const [forms, setForms] = useState<FormModel[]>([])
  const [sectors, setSectors] = useState<Sector[]>([])
  const [lens, setLens] = useState<SavedLens>(routeLens)
  const [tally, setTally] = useState<SavedTally | null>(null)
  const defaultPeriod: Period = mode === 'saved' ? 'today' : 'all'
  const [formId, setFormId] = useState('')
  const [sectorId, setSectorId] = useState('')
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
  const title = mode === 'saved' ? 'Avaliações' : 'Salvos'

  const listNavigation = useNavigation<NativeStackNavigationProp<EvaluationsStack>>()

  function selectLens(next: SavedLens) {
    if (mode !== 'saved' || next === lens) return
    if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => undefined)
    setLens(next)
    listNavigation.setParams({ lens: next })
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
  const totalLabel = meta ? plural(meta.total, 'resultado', 'resultados') : plural(rows.length, 'resultado', 'resultados')
  const statusLine =
    todayCount === null
      ? ''
      : drafts
        ? plural(draftCount, 'rascunho para continuar', 'rascunhos para continuar')
        : tally
          ? plural(tally.total, 'avaliação no período', 'avaliações no período')
          : plural(todayCount, 'salva hoje', 'salvas hoje')

  function clearAll() {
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
      const body = await api<{ data: Evaluation }>(`/api/v1/formularios/evaluations/${item.id}/star`, { method: 'POST' })
      setRows((current) => current.map((row) => (row.id === item.id ? { ...row, ...body.data } : row)))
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
      const body = await api<{ data: Evaluation }>(`/api/v1/formularios/evaluations/${item.id}/confirm`, { method: 'POST' })
      setRows((current) => current.map((row) => (row.id === item.id ? { ...row, ...body.data } : row)))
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
      <FlatList
        key={`evaluations-${columns}`}
        style={styles.list}
        contentContainerStyle={styles.content}
        data={loading || switching ? [] : rows}
        keyExtractor={(item) => String(item.id)}
        numColumns={columns}
        columnWrapperStyle={grid ? [styles.columnRow, contentFrame(layout)] : undefined}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={9}
        removeClippedSubviews={Platform.OS === 'android'}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.35}
        refreshControl={<RefreshControl colors={[colors.white]} refreshing={refreshing} tintColor={colors.white} onRefresh={() => void onRefresh()} />}
        ListHeaderComponent={
          <View>
            <ModuleHeader detail={statusLine} title={title} onSwitchModule={() => void leaveModule()} />
            <ModuleSheet>
              {mode === 'saved' ? (
                <View style={styles.lensRow}>
                  {LENSES.map((item) => (
                    <LensCard
                      key={item.key}
                      active={lens === item.key}
                      count={tally ? tally[item.key === 'all' ? 'total' : item.key] : null}
                      ink={item.ink}
                      label={item.label}
                      icon={item.icon}
                      onWell={item.onWell}
                      wash={item.wash}
                      well={item.well}
                      onPress={() => selectLens(item.key)}
                    />
                  ))}
                </View>
              ) : null}

              <FadeIn delay={50}>
                <Field icon={Search} placeholder="Nome do paciente ou nº do atendimento" returnKeyType="search" value={search} onChangeText={setSearch} />
              </FadeIn>

              <FadeIn delay={90} style={styles.filtersBlock}>
                <View style={styles.blockHead}>
                  <CalendarDays color={colors.navy} size={15} strokeWidth={2} />
                  <Text style={styles.blockTitle}>Período</Text>
                  {range ? <Text style={styles.rangeText}>{formatRange(range)}</Text> : null}
                </View>
                <ScrollView horizontal contentContainerStyle={styles.chips} showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                  <Chip active={period === 'custom'} icon label={period === 'custom' && custom ? formatRange(custom) : 'Outro período'} onPress={() => setCalendar(true)} />
                  {PERIODS.map((item) => (
                    <Chip key={item.key} active={period === item.key} label={item.label} onPress={() => setPeriod(item.key)} />
                  ))}
                </ScrollView>

                <View style={[styles.selects, !layout.isTablet && styles.selectsPhone]}>
                  <View style={styles.select}>
                    <Choice icon={FileText} placeholder="Todos os formulários" title="Qual formulário?" value={formId} onChange={setFormId} options={formOptions} />
                  </View>
                  <View style={styles.select}>
                    <Choice icon={Building2} placeholder="Todos os setores" title="Qual setor?" value={sectorId} onChange={setSectorId} options={sectorOptions} />
                  </View>
                </View>
              </FadeIn>

              <View style={styles.resultRow}>
                <Text style={styles.resultText}>{loading || switching ? 'Buscando…' : totalLabel}</Text>
                {activeCount ? (
                  <Pressable hitSlop={8} style={styles.clear} onPress={clearAll}>
                    <X color={colors.navy} size={13} strokeWidth={2.5} />
                    <Text style={styles.clearText}>Limpar ({activeCount})</Text>
                  </Pressable>
                ) : null}
              </View>

              {error ? <AlertBox tone="error" message={error} /> : null}
              {loading || switching ? <SkeletonList count={5} avatar={false} /> : null}
            </ModuleSheet>
          </View>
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
              <ActivityIndicator color={colors.navy} />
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

function LensCard({
  label,
  count,
  active,
  icon: Glyph,
  wash,
  ink,
  well,
  onWell,
  onPress,
}: {
  label: string
  count: number | null
  active: boolean
  icon: typeof ClipboardList
  wash: string
  ink: string
  well: string
  onWell: string
  onPress: () => void
}) {
  return (
    <PressableScale
      accessibilityLabel={count == null ? label : `${label}: ${count}`}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      scaleTo={0.97}
      style={[styles.lens, { backgroundColor: active ? colors.white : wash }, active && { borderColor: ink }]}
      onPress={onPress}
    >
      <View style={[styles.lensWell, { backgroundColor: well }]}>
        <Glyph color={onWell} size={16} strokeWidth={2.3} />
      </View>
      {count == null ? (
        <Skeleton height={22} width={36} />
      ) : (
        <Text style={[styles.lensValue, { color: ink }]}>{count.toLocaleString('pt-BR')}</Text>
      )}
      <Text numberOfLines={1} style={styles.lensLabel}>
        {label}
      </Text>
    </PressableScale>
  )
}

function ListGap() {
  return <View style={styles.listGap} />
}

function Chip({ label, active, onPress, icon }: { label: string; active: boolean; onPress: () => void; icon?: boolean }) {
  return (
    <FadeIn>
      <PressableScale scaleTo={0.95} style={[styles.chip, active && styles.chipOn]} onPress={onPress}>
        {icon ? <CalendarDays color={active ? colors.white : colors.navy} size={14} strokeWidth={2} /> : null}
        <Text style={[styles.chipText, active && styles.chipTextOn]}>{label}</Text>
      </PressableScale>
    </FadeIn>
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
  splitEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  page: { flex: 1, backgroundColor: colors.page },
  lensRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  lens: {
    flex: 1,
    minHeight: 96,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 10,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: 'transparent',
    ...shadowSoft,
  },
  lensWell: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lensValue: {
    fontFamily: font.extrabold,
    fontSize: 22,
    lineHeight: 26,
    fontVariant: ['tabular-nums'],
  },
  lensLabel: { color: colors.muted, fontFamily: font.semibold, fontSize: 11, lineHeight: 14 },
  list: { flex: 1 },
  content: { paddingBottom: 140 + FAB_CLEARANCE },
  filtersBlock: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingTop: 12,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  blockHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  blockTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 13 },
  rangeText: { marginLeft: 'auto', color: colors.muted, fontFamily: font.semibold, fontSize: 12 },
  chipScroll: { marginHorizontal: -12, marginBottom: 12 },
  chips: { gap: 8, paddingHorizontal: 12 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { color: colors.body, fontFamily: font.semibold, fontSize: 13 },
  chipTextOn: { color: colors.white, fontFamily: font.bold },
  selects: { flexDirection: 'row', gap: 10, marginBottom: 4 },
  selectsPhone: { flexDirection: 'column' },
  select: { flex: 1, minWidth: 0 },
  resultRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, marginBottom: 12 },
  resultText: { color: colors.muted, fontFamily: font.semibold, fontSize: 12 },
  clear: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.navySoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  clearText: { color: colors.navy, fontFamily: font.bold, fontSize: 12 },
  columnRow: { gap: 12 },
  listCell: { flex: 1, minWidth: 0 },
  listCellGap: { marginBottom: 12 },
  listGap: { height: 12 },
  footerLoad: { paddingVertical: 16, alignItems: 'center' },
})
