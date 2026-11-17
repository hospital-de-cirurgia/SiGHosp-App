import { useCallback, useRef, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { CalendarDays, ChevronRight, FilePenLine, FileText, Star } from 'lucide-react-native'
import { prefetchEvaluation } from '../api/evaluationCache'
import { api, errorText } from '../api/client'
import { type Evaluation } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { can, PERMS } from '../auth/permissions'
import { HomeEvaluationCard } from '../components/HomeEvaluationCard'
import { HomeHeader, HomeHeaderSpacer, type HomeStatTarget, type HomeSummary } from '../components/HomeHeader'
import { PressableScale, Skeleton } from '../components/motion'
import { AlertBox, EmptyState, useStatusBar } from '../components/ui'
import { cellWidth, useLayout } from '../layout'
import { ensureOverview, OVERVIEW_KEY, peekEntry, reloadOverview } from '../modules/entry'
import type { HomeStack } from '../navigation/types'
import { FAB_CLEARANCE } from '../components/FloatingAction'
import { colors, font, radius, shadowSoft } from '../theme'

type Overview = {
  recent: Evaluation[]
  last_draft: Evaluation | null
  summary: HomeSummary & { saved?: number; forms_active?: number; starred?: number }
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
  const navigation = useNavigation<NativeStackNavigationProp<HomeStack>>()
  const cardWidth = cellWidth(layout.innerWidth, layout.listColumns, layout.listGap)
  const multiCol = layout.listColumns > 1
  const cachedOverview = peekEntry<Overview>(OVERVIEW_KEY)
  const [recent, setRecent] = useState<Evaluation[]>(cachedOverview?.recent ?? [])
  const [summary, setSummary] = useState<HomeSummary | null>(cachedOverview ? toSummary(cachedOverview) : null)
  const [loading, setLoading] = useState(!cachedOverview)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const loaded = useRef(Boolean(cachedOverview))
  useStatusBar('light')

  const load = useCallback(async (mode: 'focus' | 'refresh' = 'focus') => {
    if (mode === 'refresh') setRefreshing(true)
    else if (!loaded.current) setLoading(true)
    try {
      const overview = mode === 'refresh' ? await reloadOverview<Overview>() : await ensureOverview<Overview>()
      setRecent(overview.recent)
      setSummary(toSummary(overview))
      setError('')
      loaded.current = true
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      void load('focus')
    }, [load]),
  )

  function openList() {
    navigation.getParent()?.navigate('Avaliacoes')
  }

  function openStat(target: HomeStatTarget) {
    if (target === 'Avaliacoes') {
      navigation.getParent()?.navigate('Avaliacoes')
      return
    }
    if (target === 'Estrelas') {
      navigation.getParent()?.navigate('Avaliacoes', { screen: 'EvaluationsList', params: { lens: 'starred' } })
      return
    }
    navigation.getParent()?.navigate('Salvos', { screen: 'EvaluationsList', params: { slice: 'draft' } })
  }

  async function toggleStar(item: Evaluation) {
    const next = !item.starred
    setRecent((current) => current.map((row) => (row.id === item.id ? { ...row, starred: next } : row)))
    setSummary((current) => (current ? { ...current, starred: Math.max(0, (current.starred ?? 0) + (next ? 1 : -1)) } : current))
    try {
      const body = await api<{ data: Evaluation }>(`/api/v1/formularios/evaluations/${item.id}/star`, { method: 'POST' })
      setRecent((current) => current.map((row) => (row.id === item.id ? { ...row, ...body.data } : row)))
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
      const body = await api<{ data: Evaluation }>(`/api/v1/formularios/evaluations/${item.id}/confirm`, { method: 'POST' })
      setRecent((current) => current.map((row) => (row.id === item.id ? { ...row, ...body.data } : row)))
    } catch (caught) {
      setRecent((current) => current.map((row) => (row.id === item.id ? { ...row, confirmed: item.confirmed } : row)))
      setError(errorText(caught))
    }
  }

  return (
    <View style={styles.page}>
      <HomeHeader detail={moduleName} onSwitchModule={() => void leaveModule()} />

      <HomeHeaderSpacer>
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          style={styles.scroller}
          refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.navy} colors={[colors.navy]} onRefresh={() => void load('refresh')} />}
        >
          {error ? (
            <View style={styles.alert}>
              <AlertBox tone="error" message={error} />
              <Pressable
                accessibilityLabel="Tentar carregar novamente"
                accessibilityRole="button"
                style={({ pressed }) => [styles.retry, pressed && styles.retryPressed]}
                onPress={() => void load('focus')}
              >
                <Text style={styles.retryText}>Tentar de novo</Text>
              </Pressable>
            </View>
          ) : null}

          <View style={styles.shortcuts}>
            <HomeShortcut icon={CalendarDays} label="Hoje" value={summary?.today} onPress={() => openStat('Avaliacoes')} />
            <HomeShortcut icon={FilePenLine} label="Rascunhos" value={summary?.drafts} onPress={() => openStat('Rascunhos')} />
            <HomeShortcut icon={Star} label="Estrelas" value={summary?.starred ?? (summary ? 0 : undefined)} onPress={() => openStat('Estrelas')} />
          </View>

          <View style={styles.sectionHead}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Atividade recente
            </Text>
            <Pressable
              accessibilityLabel="Ver todas as avaliações"
              accessibilityRole="button"
              hitSlop={8}
              style={({ pressed }) => [styles.linkHit, pressed && styles.linkPressed]}
              onPress={openList}
            >
              <Text style={styles.sectionLink}>Ver todas</Text>
              <ChevronRight color={colors.navy} size={15} strokeWidth={2.4} />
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
              <EmptyState icon={FileText} message="Nenhuma avaliação ainda" hint="Toque em Avaliar para registrar a primeira." />
            </View>
          ) : (
            <View style={[styles.stack, multiCol && styles.stackGrid]}>
              {recent.map((item, index) => (
                <View key={item.id} style={multiCol ? { width: cardWidth } : undefined}>
                  <HomeEvaluationCard
                    enter={false}
                    item={item}
                    swipeEnabled={canManage}
                    onConfirm={canManage ? () => void toggleConfirm(item) : undefined}
                    onPress={() => {
                      prefetchEvaluation(item.id)
                      navigation.navigate('EvaluationEditor', { id: item.id })
                    }}
                    onStar={canManage ? () => void toggleStar(item) : undefined}
                  />
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      </HomeHeaderSpacer>

    </View>
  )
}

function HomeShortcut({ icon: Glyph, label, value, onPress }: { icon: typeof CalendarDays; label: string; value?: number; onPress: () => void }) {
  const stacked = !useLayout().isTablet
  const shown = value == null ? '–' : String(value)
  return (
    <View style={styles.shortcutSlot}>
      <PressableScale
        accessibilityHint={`Abre ${label}`}
        accessibilityLabel={value == null ? `${label}, carregando` : `${label}: ${shown}`}
        accessibilityRole="button"
        scaleTo={0.98}
        style={[styles.shortcut, stacked && styles.shortcutStacked]}
        onPress={onPress}
      >
        <View style={styles.shortcutIcon}>
          <Glyph color={colors.navy} size={18} strokeWidth={2.15} />
        </View>
        <View style={[styles.shortcutCopy, stacked && styles.shortcutCopyStacked]}>
          <Text numberOfLines={1} style={[styles.shortcutValue, stacked && styles.shortcutValueStacked]}>
            {shown}
          </Text>
          <Text numberOfLines={1} style={[styles.shortcutLabel, stacked && styles.shortcutLabelStacked]}>
            {label}
          </Text>
        </View>
      </PressableScale>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.navy },
  scroller: { flex: 1 },
  scroll: { flexGrow: 1, paddingBottom: 140 + FAB_CLEARANCE },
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

  shortcuts: { flexDirection: 'row', alignItems: 'stretch', gap: 10, marginBottom: 18 },
  shortcutSlot: { flex: 1, minWidth: 0 },
  shortcut: {
    width: '100%',
    minHeight: 76,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    ...shadowSoft,
  },
  shortcutStacked: {
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 6,
    minHeight: 108,
  },
  shortcutIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.navySoft },
  shortcutCopy: { flex: 1, minWidth: 0 },
  shortcutCopyStacked: { flex: 0, alignItems: 'center' },
  shortcutValue: { color: colors.ink, fontFamily: font.extrabold, fontSize: 20, lineHeight: 24, fontVariant: ['tabular-nums'], letterSpacing: -0.3 },
  shortcutValueStacked: { fontSize: 18, lineHeight: 22, textAlign: 'center' },
  shortcutLabel: { color: colors.muted, fontFamily: font.medium, fontSize: 12, lineHeight: 16, marginTop: 1 },
  shortcutLabelStacked: { textAlign: 'center', marginTop: 0 },
  stack: { gap: 12 },
  stackGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  empty: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    overflow: 'hidden',
    ...shadowSoft,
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
    ...shadowSoft,
  },
  skeletonCopy: { flex: 1 },
  skeletonGap: { marginTop: 8 },
})
