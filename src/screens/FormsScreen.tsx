import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { FileText, Search } from 'lucide-react-native'
import { api, errorText } from '../api/client'
import { plural, type FormModel, type PageMeta } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { can, PERMS } from '../auth/permissions'
import { ModuleHeader, ModuleSheet } from '../components/HomeHeader'
import { FormCard, FormCardSkeleton } from '../components/FormCard'
import { FadeIn, SlidingSegment } from '../components/motion'
import { AlertBox, EmptyState, Field, useStatusBar } from '../components/ui'
import { contentFrame, useLayout } from '../layout'
import type { FormsStack } from '../navigation/types'
import { FAB_CLEARANCE } from '../components/FloatingAction'
import { colors, font } from '../theme'

type Filter = 'all' | 'active' | 'inactive'
const FILTERS: Filter[] = ['all', 'active', 'inactive']
const FILTER_LABEL: Record<Filter, string> = { all: 'Todos', active: 'Ativos', inactive: 'Inativos' }
const PER_PAGE = 20

type FormsPage = { data: FormModel[]; meta?: PageMeta }

export function FormsScreen() {
  const layout = useLayout()
  const navigation = useNavigation<NativeStackNavigationProp<FormsStack>>()
  const { leaveModule, user } = useAuth()
  const canManageForms = can(user, PERMS.formsManage)
  const multiCol = layout.listColumns > 1
  const [rows, setRows] = useState<FormModel[]>([])
  const [meta, setMeta] = useState<PageMeta | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [term, setTerm] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [counts, setCounts] = useState<{ active: number; total: number } | null>(null)
  const pageRef = useRef(1)
  const loadingMoreRef = useRef(false)
  const shownKey = useRef<string | null>(null)
  const requestSeq = useRef(0)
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

    const key = `${filter}\0${term}`
    const sameQuery = shownKey.current === key
    const seq = ++requestSeq.current
    if (mode === 'append') {
      loadingMoreRef.current = true
      setLoadingMore(true)
    } else if (mode === 'refresh') {
      setRefreshing(true)
    } else if (!sameQuery) {
      setLoading(true)
    }

    try {
      const body = await api<FormsPage>(`/api/v1/formularios/forms?${params.toString()}`)
      if (seq !== requestSeq.current) return
      if (mode === 'append' && shownKey.current !== key) return
      pageRef.current = page
      setMeta(body.meta ?? null)
      setRows((current) => {
        if (mode !== 'append') return body.data
        const seen = new Set(current.map((row) => row.id))
        return [...current, ...body.data.filter((row) => !seen.has(row.id))]
      })
      setError('')
      if (mode !== 'append') shownKey.current = key
    } catch (caught) {
      if (seq !== requestSeq.current) return
      if (mode !== 'append' && !sameQuery && shownKey.current !== key) setRows([])
      setError(errorText(caught))
    } finally {
      if (seq === requestSeq.current) {
        setLoading(false)
        setRefreshing(false)
        setLoadingMore(false)
        loadingMoreRef.current = false
      }
    }
  }, [filter, term])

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
      pageRef.current = 1
      void fetchCounts()
      void fetchPage(1, 'replace')
    }, [fetchCounts, fetchPage]),
  )

  async function onRefresh() {
    void fetchCounts()
    await fetchPage(1, 'refresh')
  }

  function onEndReached() {
    if (loading || refreshing || loadingMoreRef.current || !meta?.has_more) return
    void fetchPage(pageRef.current + 1, 'append')
  }

  const totalLabel = meta ? plural(meta.total, 'modelo', 'modelos') : plural(rows.length, 'modelo', 'modelos')
  // FlatList + numColumns>1 com data=[] derruba a aba no Android/tablet.
  const grid = !loading && rows.length > 0 && multiCol
  const columns = grid ? layout.listColumns : 1

  return (
    <View style={styles.page}>
      <FlatList
        key={`forms-${columns}`}
        style={styles.list}
        contentContainerStyle={styles.content}
        data={loading ? [] : rows}
        keyExtractor={(item) => String(item.id)}
        numColumns={columns}
        columnWrapperStyle={grid ? [styles.columnRow, contentFrame(layout)] : undefined}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={9}
        // Header com SlidingSegment: clipping no Android come o toque do filtro.
        removeClippedSubviews={false}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.35}
        refreshControl={<RefreshControl colors={[colors.white]} refreshing={refreshing} tintColor={colors.white} onRefresh={() => void onRefresh()} />}
        ListHeaderComponent={
          <View>
            <ModuleHeader
              action={
                canManageForms
                  ? { label: 'Novo', accessibilityLabel: 'Novo formulário', onPress: () => navigation.navigate('FormEditor', {}) }
                  : undefined
              }
              detail={counts ? `${plural(counts.active, 'ativo', 'ativos')} de ${counts.total}` : ''}
              title="Formulários"
              onSwitchModule={() => void leaveModule()}
            />
            <ModuleSheet>
              <FadeIn>
                <View style={styles.toolbar}>
                  <Field icon={Search} placeholder="Buscar por nome ou setor" returnKeyType="search" value={query} onChangeText={setQuery} />
                  <SlidingSegment
                    compact
                    options={FILTERS}
                    value={filter}
                    onChange={setFilter}
                    render={(option, on) => <Text style={[styles.filterText, on && styles.filterTextOn]}>{FILTER_LABEL[option]}</Text>}
                  />
                  <View style={styles.resultRow}>
                    {loading ? (
                      <View style={styles.resultSkeleton}>
                        <View style={styles.resultDot} />
                        <Text style={styles.resultText}>Atualizando lista</Text>
                      </View>
                    ) : (
                      <Text style={styles.resultText}>{totalLabel}</Text>
                    )}
                  </View>
                </View>
              </FadeIn>

              {error ? <AlertBox tone="error" message={error} /> : null}
              {loading ? (
                <View style={styles.skeletonList}>
                  {Array.from({ length: 4 }, (_, index) => (
                    <FormCardSkeleton key={index} />
                  ))}
                </View>
              ) : null}
            </ModuleSheet>
          </View>
        }
        renderItem={({ item, index }) => (
          <View style={[grid ? styles.listCell : contentFrame(layout), styles.listCellGap]}>
            <FormCard
              enter={false}
              item={item}
              onPress={() => navigation.navigate('FormEditor', { id: item.id })}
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
          loading ? undefined : (
            <View style={contentFrame(layout)}>
              <EmptyState
                icon={FileText}
                message={query || filter !== 'all' ? 'Nada encontrado' : 'Nenhum formulário'}
                hint={query || filter !== 'all' ? 'Tente outro termo ou filtro.' : 'Crie o primeiro modelo pelo botão +.'}
              />
            </View>
          )
        }
      />
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  list: { flex: 1 },
  content: { paddingBottom: 140 + FAB_CLEARANCE },
  toolbar: { gap: 12, marginBottom: 4 },
  filterText: { color: colors.muted, fontFamily: font.semibold, fontSize: 13 },
  filterTextOn: { color: colors.navy, fontFamily: font.bold },
  resultRow: { minHeight: 18, justifyContent: 'center' },
  resultSkeleton: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  resultDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.navySoft,
  },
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
