import { useCallback, useEffect, useRef, useState } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { UpdatingStatus } from '../components/LoadingDots'
import { useFocusEffect, useNavigation, useScrollToTop } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { FormulariosIcon, OrdenarIcon, SetorIcon, SituacaoIcon } from '../components/SighospIcons'
import { api, errorText } from '../api/client'
import { plural, type FormModel, type PageMeta, type Sector } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { can, PERMS } from '../auth/permissions'
import { MODULE_SHEET_RADIUS, ModuleHeader } from '../components/HomeHeader'
import { findLayout, ListFindShell } from '../components/ListFindRail'
import { FormCard, FormCardSkeleton } from '../components/FormCard'
import { PullRefreshControl, PullRefreshIndicator } from '../components/PullRefreshIndicator'
import { choiceFilter, ListFilters, ListResultBar } from '../components/ListFilters'
import { AlertBox, EmptyState, PrimaryButton, useStatusBar } from '../components/ui'
import { useLayout } from '../layout'
import type { FormsStack } from '../navigation/types'
import { useReportCreateLead } from '../navigation/createLead'
import { useModuleDockPadding } from '../navigation/moduleDock'
import { colors } from '../theme'

const DEFAULTS = { filter: 'all', sector: '', sort: 'recent' }
const STATUS_OPTIONS = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'Ativos' },
  { value: 'inactive', label: 'Inativos' },
]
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
  const { user } = useAuth()
  const canManageForms = can(user, PERMS.formsManage)
  const paddingBottom = useModuleDockPadding()
  const { multiCol, frame } = findLayout(layout)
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
  const [filters, setFilters] = useState(DEFAULTS)
  const { filter, sector, sort } = filters
  const [sectors, setSectors] = useState<Sector[]>([])
  const [counts, setCounts] = useState<{ active: number; total: number } | null>(null)
  const [countsFailed, setCountsFailed] = useState(false)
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
      setCountsFailed(false)
    } catch {
      setCountsFailed(true)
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

  function clearFilters() {
    setQuery('')
    setTerm('')
    setFilters(DEFAULTS)
  }

  const updating = loading || query.trim() !== term
  const initialLoading = loading && !hasLoaded && !term && filter === 'all' && !sector && sort === 'recent'
  const hasFilters = Boolean(term || sector || filter !== 'all' || sort !== 'recent')
  useReportCreateLead(canManageForms && !hasFilters && !updating && !error && rows.length === 0)
  const sectorOptions = [ALL_SECTORS, ...sectors.map(({ id, name }) => ({ value: String(id), label: name }))]
  const formCount = meta?.total ?? rows.length
  const totalLabel = filter === 'active'
    ? plural(formCount, 'formulário ativo', 'formulários ativos')
    : filter === 'inactive'
      ? plural(formCount, 'formulário inativo', 'formulários inativos')
      : plural(formCount, 'formulário', 'formulários')
  const summary = counts
    ? `${plural(counts.active, 'ativo', 'ativos')} de ${counts.total} no catálogo`
    : countsFailed
      ? 'Não foi possível carregar o resumo do catálogo'
      : 'Carregando o catálogo…'
  const columns = multiCol ? 2 : 1
  const createForm = () => navigation.navigate('FormEditor', {})
  const listRef = useRef<FlatList<FormModel>>(null)
  useScrollToTop(listRef)
  const rail = (
    <ListFilters
      search={query}
      placeholder="Nome ou setor"
      searchLabel="Buscar formulários por nome ou setor"
      maxLength={100}
      onSearch={setQuery}
      onSubmit={setTerm}
      value={filters}
      defaults={DEFAULTS}
      onApply={setFilters}
      fields={(current, change) => [
        choiceFilter('Situação', SituacaoIcon, STATUS_OPTIONS, current.filter, (filter) => change({ ...current, filter })),
        choiceFilter('Setor', SetorIcon, sectorOptions, current.sector, (sector) => change({ ...current, sector })),
        choiceFilter('Ordenar por', OrdenarIcon, SORT_OPTIONS, current.sort, (sort) => change({ ...current, sort })),
      ]}
    />
  )

  return (
    <View style={styles.page}>
      <ModuleHeader
        action={
          canManageForms
            ? { label: 'Novo formulário', compactLabel: 'Novo', accessibilityLabel: 'Novo formulário', icon: 'create-form', onPress: createForm }
            : undefined
        }
        detail={summary}
        detailTone={!counts && countsFailed ? 'danger' : 'default'}
        title="Formulários"
      />
      <View style={styles.listFrame}>
        <ListFindShell rail={rail}>
        <ListResultBar
          label={!updating && (!error || rows.length > 0) ? totalLabel : undefined}
          status={updating && !initialLoading ? <UpdatingStatus label="Atualizando formulários" /> : null}
          onClear={hasFilters ? clearFilters : undefined}
        />
        {error && !updating ? (
          <View style={[frame, styles.feedback]}>
            <AlertBox tone="error" message={error} />
            <PrimaryButton size="sm" title="Tentar novamente" tone="soft" onPress={() => void onRefresh()} />
          </View>
        ) : null}
        <FlatList
          ref={listRef}
          key={`forms-${columns}`}
          style={styles.list}
          contentContainerStyle={{ paddingBottom, paddingTop: 8, flexGrow: 1 }}
          data={updating ? [] : rows}
          keyExtractor={(item) => String(item.id)}
          numColumns={columns}
          columnWrapperStyle={multiCol ? [styles.columnRow, frame] : undefined}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={9}
          removeClippedSubviews={false}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.35}
          refreshControl={<PullRefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
          ListHeaderComponent={
            updating ? (
              <View
                accessible
                accessibilityLabel="Carregando formulários"
                accessibilityRole="progressbar"
                style={[frame, styles.skeletonList, multiCol && styles.skeletonGrid]}
              >
                {Array.from({ length: multiCol ? 6 : 4 }, (_, index) => (
                  <View key={index} style={multiCol ? styles.skeletonCell : undefined}>
                    <FormCardSkeleton />
                  </View>
                ))}
              </View>
            ) : undefined
          }
          renderItem={({ item }) => (
            <View style={[multiCol ? styles.listCell : frame, styles.listCellGap]}>
              <FormCard
                canManage={canManageForms}
                item={item}
                onOpen={() => navigation.navigate('FormEditor', { id: item.id })}
              />
            </View>
          )}
          ListFooterComponent={
            !updating && loadingMore ? (
              <View style={[frame, styles.footerLoad]}>
                <UpdatingStatus align="center" label="Carregando mais formulários" />
              </View>
            ) : !updating && pageError ? (
              <View style={[frame, styles.feedback]}>
                <AlertBox tone="error" message={pageError} />
                <PrimaryButton size="sm" title="Tentar novamente" tone="soft" onPress={() => void fetchPage(pageRef.current + 1, 'append')} />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            updating || refreshing || error ? undefined : (
              <View style={[frame, styles.emptyFill]}>
                <EmptyState
                  icon={FormulariosIcon}
                  message={term ? `Nenhum formulário para “${term}”` : hasFilters ? 'Nenhum formulário com esses filtros' : 'Nenhum formulário disponível'}
                  hint={hasFilters ? 'Altere os filtros para ampliar a busca.' : undefined}
                  action={
                    hasFilters
                      ? { title: 'Limpar filtros', tone: 'soft', onPress: clearFilters }
                      : canManageForms
                        ? { title: 'Criar formulário', onPress: createForm }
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

const styles = StyleSheet.create({
  page: { flex: 1, position: 'relative', backgroundColor: colors.page },
  listFrame: { flex: 1, position: 'relative', marginTop: -20, backgroundColor: colors.page, borderTopLeftRadius: MODULE_SHEET_RADIUS, borderTopRightRadius: MODULE_SHEET_RADIUS, overflow: 'hidden' },
  list: { flex: 1 },
  emptyFill: { flexGrow: 1 },
  feedback: { gap: 10, marginBottom: 12 },
  columnRow: { gap: 12 },
  listCell: { flex: 1, minWidth: 0, alignSelf: 'stretch' },
  listCellGap: { marginBottom: 12 },
  skeletonList: { gap: 12, marginTop: 8 },
  skeletonGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  skeletonCell: { width: '48.8%' },
  footerLoad: { paddingVertical: 18, alignItems: 'center' },
})
