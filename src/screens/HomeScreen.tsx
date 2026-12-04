import { useCallback, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { FileText } from 'lucide-react-native'
import { prefetchEvaluation } from '../api/evaluationCache'
import { errorText } from '../api/client'
import { toggleEvaluationConfirmation, toggleEvaluationStar } from '../api/evaluationMutations'
import { upper, type Evaluation } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { can, PERMS } from '../auth/permissions'
import { HomeEvaluationCard } from '../components/HomeEvaluationCard'
import { EvaluationStatCards, type EvaluationStatKey } from '../components/EvaluationStatCards'
import { HomeHeader, HomeHeaderSpacer, type HomeStatTarget, type HomeSummary } from '../components/HomeHeader'
import { PullRefreshControl, PullRefreshIndicator } from '../components/PullRefreshIndicator'
import { PressableScale, Skeleton } from '../components/motion'
import { AlertBox, EmptyState, PrimaryButton, useStatusBar } from '../components/ui'
import { EvaluationSavedNotice } from '../components/EvaluationSavedNotice'
import { cellWidth, useLayout } from '../layout'
import { ensureOverview, OVERVIEW_KEY, peekEntry, reloadOverview } from '../modules/entry'
import type { HomeStack } from '../navigation/types'
import { useModuleDockPadding } from '../navigation/moduleDock'
import { colors, font, radius } from '../theme'

type Overview = {
  recent: Evaluation[]
  last_draft: Evaluation | null
  summary: HomeSummary & { saved?: number; forms_active?: number; starred?: number }
}

function isOverview(overview: Overview | null | undefined): overview is Overview {
  return Array.isArray(overview?.recent) && Boolean(overview?.summary)
}

function toSummary(overview: Overview): HomeSummary {
  return {
    today: overview.summary.today,
    drafts: overview.summary.drafts,
    starred: overview.summary.starred ?? 0,
  }
}

export function HomeScreen() {
  const layout = useLayout()
  const { leaveModule, modules, selectedModule, user } = useAuth()
  const moduleName = modules.find((item) => item.id === selectedModule)?.name ?? 'Formulários'
  const canManage = can(user, PERMS.evaluationsManage)
  const paddingBottom = useModuleDockPadding()
  const navigation = useNavigation<NativeStackNavigationProp<HomeStack>>()
  const cardWidth = cellWidth(layout.innerWidth, layout.listColumns, layout.listGap)
  const multiCol = layout.listColumns > 1
  const cached = peekEntry<Overview>(OVERVIEW_KEY)
  const cachedOverview = isOverview(cached) ? cached : null
  const [recent, setRecent] = useState<Evaluation[]>(cachedOverview?.recent ?? [])
  const [lastDraft, setLastDraft] = useState<Evaluation | null>(cachedOverview?.last_draft ?? null)
  const [summary, setSummary] = useState<HomeSummary | null>(cachedOverview ? toSummary(cachedOverview) : null)
  const [loading, setLoading] = useState(!cachedOverview)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const loaded = useRef(Boolean(cachedOverview))
  const shortcutSequence = useRef(0)
  useStatusBar('light')

  const load = useCallback(async (mode: 'focus' | 'refresh' = 'focus') => {
    if (mode === 'refresh') setRefreshing(true)
    else if (!loaded.current) setLoading(true)
    try {
      const overview = mode === 'refresh' ? await reloadOverview<Overview>() : await ensureOverview<Overview>()
      if (!isOverview(overview)) throw new Error('A API retornou um resumo inválido para a tela inicial.')
      setRecent(overview.recent)
      setLastDraft(overview.last_draft ?? null)
      setSummary(toSummary(overview))
      setError('')
      loaded.current = true
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [setLastDraft, setRecent])

  useFocusEffect(
    useCallback(() => {
      void load('focus')
    }, [load]),
  )

  function openList(period: 'today' | 'all' = 'all', lens: 'all' | 'starred' = 'all') {
    navigation.getParent()?.navigate('Avaliacoes', {
      screen: 'EvaluationsList',
      params: { lens, entry: { period, key: ++shortcutSequence.current } },
    })
  }

  function openStat(target: HomeStatTarget) {
    if (target === 'Avaliacoes') {
      openList('today')
      return
    }
    if (target === 'Estrelas') {
      openList('all', 'starred')
      return
    }
    navigation.getParent()?.navigate('Salvos', { screen: 'EvaluationsList', params: { slice: 'draft' } })
  }

  function openEvaluation(id: number) {
    prefetchEvaluation(id)
    navigation.navigate('EvaluationEditor', { id })
  }

  async function toggleStar(item: Evaluation) {
    const next = !item.starred
    setRecent((current) => current.map((row) => (row.id === item.id ? { ...row, starred: next } : row)))
    setSummary((current) => (current ? { ...current, starred: Math.max(0, (current.starred ?? 0) + (next ? 1 : -1)) } : current))
    try {
      const updated = await toggleEvaluationStar(item.id)
      setRecent((current) => current.map((row) => (row.id === item.id ? { ...row, ...updated } : row)))
    } catch (caught) {
      setRecent((current) => current.map((row) => (row.id === item.id ? { ...row, starred: item.starred } : row)))
      setSummary((current) => (current ? { ...current, starred: Math.max(0, (current.starred ?? 0) + (next ? -1 : 1)) } : current))
      setError(errorText(caught))
    }
  }

  async function toggleConfirm(item: Evaluation) {
    if (item.status === 'draft') return
    const next = !item.confirmed
    setRecent((current) => current.map((row) => (row.id === item.id ? { ...row, confirmed: next } : row)))
    try {
      const updated = await toggleEvaluationConfirmation(item.id)
      setRecent((current) => current.map((row) => (row.id === item.id ? { ...row, ...updated } : row)))
    } catch (caught) {
      setRecent((current) => current.map((row) => (row.id === item.id ? { ...row, confirmed: item.confirmed } : row)))
      setError(errorText(caught))
    }
  }

  return (
    <View style={styles.page}>
      <EvaluationSavedNotice />
      <HomeHeader detail={moduleName} onSwitchModule={() => void leaveModule()} />

      <HomeHeaderSpacer>
        <View style={styles.scrollFrame}>
          <ScrollView
            contentContainerStyle={[styles.scroll, { paddingBottom }]}
            showsVerticalScrollIndicator={false}
            style={styles.scroller}
            refreshControl={<PullRefreshControl refreshing={refreshing} onRefresh={() => void load('refresh')} />}
          >
          {error ? (
            <View style={styles.alert}>
              <AlertBox tone="error" message={error} />
              <Pressable
                accessibilityLabel="Tentar carregar novamente"
                accessibilityRole="button"
                style={({ pressed }) => [styles.retry, pressed && styles.retryPressed]}
                onPress={() => void load('refresh')}
              >
                <Text style={styles.retryText}>Tentar de novo</Text>
              </Pressable>
            </View>
          ) : null}

          {canManage && lastDraft ? (
            <View style={styles.resumeCard}>
              <Text style={styles.resumeEyebrow}>Rascunho em andamento</Text>
              <Text accessibilityRole="header" style={styles.resumeTitle}>{upper(lastDraft.form?.name) || 'Avaliação em rascunho'}</Text>
              {lastDraft.sector?.name ? <Text style={styles.resumeDetail}>{lastDraft.sector.name}</Text> : null}
              <PrimaryButton style={styles.resumeAction} title="Continuar rascunho" tone="inverse" onPress={() => openEvaluation(lastDraft.id)} />
            </View>
          ) : null}

          <EvaluationStatCards
            counts={{ today: summary?.today, drafts: summary?.drafts, starred: summary?.starred ?? (summary ? 0 : null) }}
            onSelect={(key: EvaluationStatKey) => openStat(key === 'today' ? 'Avaliacoes' : key === 'drafts' ? 'Rascunhos' : 'Estrelas')}
          />

          <View style={styles.sectionHead}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Atividade recente
            </Text>
            <Pressable
              accessibilityLabel="Ver todas as avaliações"
              accessibilityRole="button"
              hitSlop={8}
              style={({ pressed }) => [styles.linkHit, pressed && styles.linkPressed]}
              onPress={() => openList()}
            >
              <Text style={styles.sectionLink}>Ver avaliações</Text>
            </Pressable>
          </View>

          {loading ? (
            <View
              accessibilityLabel="Carregando avaliações recentes"
              accessibilityRole="progressbar"
              accessibilityState={{ busy: true }}
              style={[styles.stack, multiCol && styles.stackGrid]}
            >
              {[0, 1, 2, ...(multiCol ? [3] : [])].map((index) => (
                <View key={index} importantForAccessibility="no" style={[styles.skeletonCard, multiCol && { width: cardWidth }]}>
                  <Skeleton height={40} radius={12} width={40} />
                  <View style={styles.skeletonCopy}>
                    <Skeleton height={13} width="58%" />
                    <Skeleton height={11} style={styles.skeletonGap} width="78%" />
                    <Skeleton height={10} style={styles.skeletonGap} width="64%" />
                  </View>
                </View>
              ))}
            </View>
          ) : recent.length === 0 && !error ? (
            <View style={styles.empty}>
              <EmptyState icon={FileText} message="Nenhuma avaliação ainda" hint={canManage ? 'Toque em Nova avaliação para registrar a primeira.' : undefined} />
            </View>
          ) : (
            <View style={[styles.stack, multiCol && styles.stackGrid]}>
              {recent.map((item) => (
                <View key={item.id} style={multiCol ? { width: cardWidth } : undefined}>
                  <HomeEvaluationCard
                    enter={false}
                    item={item}
                    swipeEnabled={canManage}
                    onConfirm={canManage ? () => void toggleConfirm(item) : undefined}
                    onPress={() => openEvaluation(item.id)}
                    onStar={canManage ? () => void toggleStar(item) : undefined}
                  />
                </View>
              ))}
            </View>
          )}
          </ScrollView>
          <PullRefreshIndicator safeArea={false} top={8} visible={refreshing} />
        </View>
      </HomeHeaderSpacer>

    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.navy },
  scrollFrame: { flex: 1, position: 'relative' },
  scroller: { flex: 1 },
  scroll: { flexGrow: 1 },
  alert: { marginBottom: 12, gap: 8 },
  retry: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  retryPressed: { opacity: 0.7 },
  retryText: { color: colors.navy, fontFamily: font.semibold, fontSize: 14 },

  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    minHeight: 44,
  },
  sectionTitle: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 17,
    letterSpacing: -0.3,
    lineHeight: 22,
    flex: 1,
    marginRight: 12,
  },
  linkHit: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 0,
  },
  linkPressed: { opacity: 0.7 },
  sectionLink: {
    color: colors.navy,
    fontFamily: font.semibold,
    fontSize: 13,
    lineHeight: 20,
  },

  resumeCard: { backgroundColor: colors.navyDeep, borderRadius: radius.lg, padding: 16, gap: 4, marginBottom: 12 },
  resumeEyebrow: { color: colors.brandGlow, fontFamily: font.semibold, fontSize: 13, lineHeight: 17 },
  resumeTitle: { color: colors.white, fontFamily: font.extrabold, fontSize: 17, lineHeight: 22 },
  resumeDetail: { color: colors.onDarkMuted, fontFamily: font.medium, fontSize: 13, lineHeight: 17 },
  resumeAction: { alignSelf: 'flex-start', marginTop: 6 },
  stack: { gap: 12 },
  stackGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  empty: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  skeletonCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 76,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  skeletonCopy: { flex: 1 },
  skeletonGap: { marginTop: 8 },
})
