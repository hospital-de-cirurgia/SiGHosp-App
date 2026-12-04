import { useCallback, useEffect, useRef, useState } from 'react'
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { LoadingDots } from '../components/LoadingDots'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { ArrowDownWideNarrow, Building2, ChevronDown, ChevronUp, FileText, Search, SlidersHorizontal } from 'lucide-react-native'
import { api, errorText } from '../api/client'
import { plural, type FormModel, type PageMeta, type Sector } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { can, PERMS } from '../auth/permissions'
import { MODULE_SHEET_RADIUS, ModuleHeader, ModuleSheet } from '../components/HomeHeader'
import { FormCard, FormCardSkeleton } from '../components/FormCard'
import { PullRefreshControl, PullRefreshIndicator } from '../components/PullRefreshIndicator'
import { FadeIn, SlidingSegment } from '../components/motion'
import { AlertBox, Choice, EmptyState, Field, PrimaryButton, useStatusBar } from '../components/ui'
import { contentFrame, useLayout } from '../layout'
import type { FormsStack } from '../navigation/types'
import { useModuleDockPadding } from '../navigation/moduleDock'
import { colors, font } from '../theme'

type Filter = 'all' | 'active' | 'inactive'
const FILTERS: Filter[] = ['all', 'active', 'inactive']
const FILTER_LABEL: Record<Filter, string> = { all: 'Todos', active: 'Ativos', inactive: 'Inativos' }
const ALL_SECTORS = { value: '', label: 'Todos os setores' }
const SORT_OPTIONS = [
  { value: 'recent', label: 'Mais novos' },
  { value: 'name', label: 'Nome (A–Z)' },
  { value: 'updated', label: 'Última atualização' },
]
const PER_PAGE = 20

type FormsPage = { data: FormModel[]; meta?: PageMeta }

export function FormsScreen() {
  const layout = useLayout()
  const navigation = useNavigation<NativeStackNavigationProp<FormsStack>>()
  const { leaveModule, user } = useAuth()
  const canManageForms = can(user, PERMS.formsManage)
  const canEvaluate = can(user, PERMS.evaluationsManage)
  const paddingBottom = useModuleDockPadding()
  const multiCol = layout.listColumns > 1
  const [rows, setRows] = useState<FormModel[]>([])
  const [meta, setMeta] = useState<PageMeta | null>(null)
  const [loading, setLoading] = useState(true)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [pageError, setPageError] = useState('')
  const [query, setQuery] = useState('')
  const [term, setTerm] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [sector, setSector] = useState('')
  const [sort, setSort] = useState('recent')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [sectors, setSectors] = useState<Sector[]>([])
  const [counts, setCounts] = useState<{ active: number; total: number } | null>(null)
  const pageRef = useRef(1)
  const loadingMoreRef = useRef(false)
  const shownKey = useRef<string | null>(null)
  const requestSeq = useRef(0)
  const listKey = JSON.stringify([filter, sector, sort, term])
  useStatusBar('light')

  useEffect(() => {
    const timer = setTimeout(() => setTerm(query.trim()), 350)
    return () => clearTimeout(timer)
  }, [query])

  const fetchPage = useCallback(async (page: number, mode: 'replace' | 'append' | 'refresh') => {
    const params = new URLSearchParams()
    params.set('page', String(page))
    params.set('per_page', String(PER_PAGE))
    if (term) params.set('search', term)
    if (filter === 'active') params.set('active', '1')
    if (filter === 'inactive') params.set('active', '0')
    if (sector) params.set('sector_id', sector)
    if (sort !== 'recent') params.set('sort', sort)

    const sameQuery = shownKey.current === listKey
    const seq = ++requestSeq.current
    if (mode === 'append') {
      loadingMoreRef.current = true
      setLoadingMore(true)
      setPageError('')
    } else if (mode === 'refresh') {
      setRefreshing(true)
    } else if (!sameQuery) {
      setLoading(true)
    }

    try {
      const body = await api<FormsPage>(`/api/v1/formularios/forms?${params.toString()}`)
      if (seq !== requestSeq.current) return
      if (mode === 'append' && shownKey.current !== listKey) return
      pageRef.current = page
      setMeta(body.meta ?? null)
      setRows((current) => {
        if (mode !== 'append') return body.data
        const seen = new Set(current.map((row) => row.id))
        return [...current, ...body.data.filter((row) => !seen.has(row.id))]
      })
      setError('')
      setPageError('')
      if (mode !== 'append') {
        shownKey.current = listKey
        setHasLoaded(true)
      }
    } catch (caught) {
      if (seq !== requestSeq.current) return
      if (mode === 'append') {
        setPageError(errorText(caught))
        return
      }
      if (!sameQuery) {
        setRows([])
        setMeta(null)
        shownKey.current = null
      }
      setError(errorText(caught))
    } finally {
      if (seq === requestSeq.current) {
        setLoading(false)
        setRefreshing(false)
        setLoadingMore(false)
        loadingMoreRef.current = false
      }
    }
  }, [filter, listKey, sector, sort, term])

  const fetchCounts = useCallback(async () => {
    try {
      const body = await api<{ data: { active: number; total: number } }>('/api/v1/formularios/forms/summary')
      setCounts(body.data)
    } catch {
      /* mantém o último valor conhecido */
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      void fetchCounts()
      let active = true
      void api<{ data: Sector[] }>('/api/v1/formularios/sectors')
        .then((body) => { if (active) setSectors(body.data) })
        .catch(() => {})
      return () => { active = false }
    }, [fetchCounts]),
  )

  useFocusEffect(
    useCallback(() => {
      void fetchPage(1, 'replace')
    }, [fetchPage]),
  )

  async function onRefresh() {
    void fetchCounts()
    await fetchPage(1, 'refresh')
  }

  function onEndReached() {
    if (updating || refreshing || loadingMoreRef.current || pageError || shownKey.current !== listKey || !meta?.has_more) return
    void fetchPage(pageRef.current + 1, 'append')
  }

  function clearSearch() {
    setQuery('')
    setTerm('')
  }

  function clearFilters() {
    clearSearch()
    setFilter('all')
    setSector('')
    setSort('recent')
  }

  const updating = loading || query.trim() !== term
  const initialLoading = loading && !hasLoaded && !term && filter === 'all' && !sector && sort === 'recent'
  const filterCount = Number(Boolean(sector)) + Number(sort !== 'recent')
  const hasFilters = Boolean(term || sector || filter !== 'all' || sort !== 'recent')
  const sectorOptions = [ALL_SECTORS, ...sectors.map(({ id, name }) => ({ value: String(id), label: name }))]
  const activeSector = sectorOptions.find((option) => option.value === sector)?.label
  const formCount = meta?.total ?? rows.length
  const totalLabel = filter === 'active'
    ? plural(formCount, 'formulário ativo', 'formulários ativos')
    : filter === 'inactive'
      ? plural(formCount, 'formulário inativo', 'formulários inativos')
      : plural(formCount, 'formulário', 'formulários')
  const columns = multiCol ? layout.listColumns : 1
  const createForm = () => navigation.navigate('FormEditor', {})

  return (
    <View style={styles.page}>
      <ModuleHeader
        action={
          canManageForms
            ? { label: 'Novo formulário', accessibilityLabel: 'Novo formulário', onPress: createForm }
            : undefined
        }
        detail={counts ? `${plural(counts.active, 'ativo', 'ativos')} de ${counts.total}` : undefined}
        title="Formulários"
        onSwitchModule={() => void leaveModule()}
      />
      <View style={styles.listFrame}>
        <FlatList
          key={`forms-${columns}`}
          style={styles.list}
          contentContainerStyle={{ paddingBottom }}
          data={updating ? [] : rows}
          keyExtractor={(item) => String(item.id)}
          numColumns={columns}
          columnWrapperStyle={multiCol ? [styles.columnRow, contentFrame(layout)] : undefined}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={9}
          // Header com SlidingSegment: clipping no Android come o toque do filtro.
          removeClippedSubviews={false}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.35}
          refreshControl={<PullRefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
          ListHeaderComponent={
            <ModuleSheet inList>
              <FadeIn>
                <View style={styles.toolbar}>
                  <Field accessibilityLabel="Buscar formulários por nome ou setor" icon={Search} maxLength={100} placeholder="Buscar por nome ou setor" returnKeyType="search" value={query} onChangeText={setQuery} onClear={clearSearch} onSubmitEditing={() => setTerm(query.trim())} />
                  <View style={styles.statusFilter}>
                    <Text style={styles.filterLabel}>Situação</Text>
                    <SlidingSegment
                      compact
                      options={FILTERS}
                      value={filter}
                      onChange={setFilter}
                      render={(option, on) => <Text style={[styles.filterText, on && styles.filterTextOn]}>{FILTER_LABEL[option]}</Text>}
                    />
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: filtersOpen }}
                    accessibilityLabel={`Filtros e ordenação${filterCount ? `, ${filterCount} ajustes aplicados` : ''}`}
                    onPress={() => setFiltersOpen((open) => !open)}
                    style={({ pressed }) => [styles.filterToggle, pressed && styles.filterTogglePressed]}
                  >
                    <SlidersHorizontal color={colors.navy} size={16} />
                    <Text style={styles.filterToggleText}>Filtros{filterCount ? ` (${filterCount})` : ''}</Text>
                    <Text style={styles.filterToggleHint}>Setor e ordenação</Text>
                    {filtersOpen ? <ChevronUp color={colors.muted} size={16} /> : <ChevronDown color={colors.muted} size={16} />}
                  </Pressable>
                  {filtersOpen ? <View style={styles.filters}>
                    <View style={styles.filterChoice}>
                      <Choice icon={Building2} label="Setor" options={sectorOptions} placeholder={ALL_SECTORS.label} title="Filtrar por setor" value={sector} variant="chip" onChange={setSector} />
                    </View>
                    <View style={styles.filterChoice}>
                      <Choice icon={ArrowDownWideNarrow} label="Ordenar" options={SORT_OPTIONS} title="Ordenar formulários" value={sort} variant="chip" onChange={setSort} />
                    </View>
                  </View> : null}
                  <View style={styles.resultRow}>
                    {updating && !initialLoading ? (
                      <LoadingDots label="Atualizando lista de formulários" />
                    ) : !updating && (!error || rows.length > 0) ? (
                      <Text accessibilityLiveRegion="polite" style={styles.resultText}>
                        {activeSector && sector ? `${totalLabel} · ${activeSector}` : totalLabel}
                      </Text>
                    ) : null}
                    {hasFilters && !updating ? (
                      <PrimaryButton size="sm" title="Limpar filtros" tone="ghost" onPress={clearFilters} />
                    ) : null}
                  </View>
                </View>
              </FadeIn>

              {error && !updating ? (
                <View style={styles.feedback}>
                  <AlertBox tone="error" message={error} />
                  <PrimaryButton size="sm" title="Tentar novamente" tone="soft" onPress={() => void onRefresh()} />
                </View>
              ) : null}
              {updating ? (
                <View accessible accessibilityLabel="Carregando formulários" accessibilityRole="progressbar" style={styles.skeletonList}>
                  {Array.from({ length: 4 }, (_, index) => (
                    <FormCardSkeleton key={index} />
                  ))}
                </View>
              ) : null}
            </ModuleSheet>
          }
          renderItem={({ item }) => (
            <View style={[multiCol ? styles.listCell : contentFrame(layout), styles.listCellGap]}>
              <FormCard
                canManage={canManageForms}
                item={item}
                onOpen={() => navigation.navigate('FormEditor', { id: item.id })}
              />
            </View>
          )}
          ListFooterComponent={
            !updating && loadingMore ? (
              <View style={styles.footerLoad}>
                <LoadingDots label="Carregando mais formulários" size="regular" />
              </View>
            ) : !updating && pageError ? (
              <View style={[contentFrame(layout), styles.feedback]}>
                <AlertBox tone="error" message={pageError} />
                <PrimaryButton size="sm" title="Tentar novamente" tone="soft" onPress={() => void fetchPage(pageRef.current + 1, 'append')} />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            updating || refreshing || error ? undefined : (
              <View style={[contentFrame(layout), styles.feedback]}>
                <EmptyState
                  icon={FileText}
                  message={term ? `Nenhum formulário para “${term}”` : hasFilters ? 'Nenhum formulário com esses filtros' : 'Nenhum formulário disponível'}
                  hint={hasFilters ? 'Altere os filtros para ampliar a busca.' : undefined}
                />
                {hasFilters ? (
                  <PrimaryButton title="Limpar filtros" tone="soft" onPress={clearFilters} />
                ) : canManageForms ? (
                  <PrimaryButton title="Criar formulário" onPress={createForm} />
                ) : null}
              </View>
            )
          }
        />
        <PullRefreshIndicator safeArea={false} visible={refreshing} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, position: 'relative', backgroundColor: colors.page },
  listFrame: { flex: 1, position: 'relative', marginTop: -20, backgroundColor: colors.page, borderTopLeftRadius: MODULE_SHEET_RADIUS, borderTopRightRadius: MODULE_SHEET_RADIUS, overflow: 'hidden' },
  list: { flex: 1 },
  toolbar: { gap: 12, marginBottom: 8 },
  filterToggle: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 10, backgroundColor: colors.navyMist },
  filterTogglePressed: { backgroundColor: colors.navySoft },
  filterToggleText: { color: colors.navy, fontFamily: font.semibold, fontSize: 13 },
  filterToggleHint: { flexGrow: 1, flexShrink: 1, color: colors.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  statusFilter: { gap: 6 },
  filterLabel: { color: colors.muted, fontFamily: font.semibold, fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  filterChoice: { flexGrow: 1, flexBasis: 145, minWidth: 0 },
  feedback: { gap: 10, marginBottom: 12 },
  filterText: { color: colors.muted, fontFamily: font.semibold, fontSize: 14, lineHeight: 20 },
  filterTextOn: { color: colors.navy, fontFamily: font.bold },
  resultRow: { minHeight: 32, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  resultText: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.1,
  },
  columnRow: { gap: 12 },
  listCell: { flex: 1, minWidth: 0 },
  listCellGap: { marginBottom: 12 },
  skeletonList: { gap: 12, marginTop: 10 },
  footerLoad: { paddingVertical: 18, alignItems: 'center' },
})
