import { useCallback, useRef, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { ChevronRight, LayoutDashboard } from 'lucide-react-native'
import { dashboardDisplayName, type DashboardSummary } from '../api/dashboards'
import { errorText } from '../api/client'
import { plural } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { ModuleSheet } from '../components/HomeHeader'
import { DashboardHeader } from '../components/DashboardHeader'
import { DashboardCardIcon } from '../components/DashboardCardIcon'
import { PullRefreshControl } from '../components/PullRefreshIndicator'
import { PressableScale, Skeleton } from '../components/motion'
import { AlertBox, EmptyState, PrimaryButton, useStatusBar } from '../components/ui'
import { cellWidth, useLayout } from '../layout'
import { DASHBOARDS_KEY, ensureDashboards, peekEntry, prefetchDashboard, reloadDashboards } from '../modules/entry'
import type { DashboardsStack } from '../navigation/types'
import { colors, dashboardCardSurface, font, radius, typography } from '../theme'

type Nav = NativeStackNavigationProp<DashboardsStack, 'DashboardsHome'>
const GRID_GAP = 16

function dashboardDescription(dashboard: DashboardSummary): string {
  const name = dashboard.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleUpperCase('pt-BR')
  if (name.includes('NSP') || name.includes('NUCLEO DE SEGURANCA DO PACIENTE')) {
    return 'Acompanhe ações e indicadores para fortalecer a segurança do paciente e reduzir riscos no cuidado.'
  }
  if (name.includes('SCIH')) {
    return 'Monitore práticas e indicadores de prevenção e controle das infecções relacionadas à assistência à saúde.'
  }
  return dashboard.description || 'Acompanhe indicadores e auditorias para apoiar a qualidade do cuidado.'
}

export function DashboardsHomeScreen() {
  const insets = useSafeAreaInsets()
  const navigation = useNavigation<Nav>()
  const layout = useLayout()
  const { leaveModule } = useAuth()
  const cardWidth = cellWidth(layout.innerWidth, layout.listColumns, GRID_GAP)
  const cachedList = peekEntry<DashboardSummary[]>(DASHBOARDS_KEY)
  const [dashboards, setDashboards] = useState<DashboardSummary[]>(cachedList ?? [])
  const [loading, setLoading] = useState(!cachedList)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const loaded = useRef(Boolean(cachedList))
  useStatusBar('light')

  const load = useCallback(async (mode: 'focus' | 'refresh' = 'focus') => {
    if (mode === 'refresh') setRefreshing(true)
    else if (!loaded.current) setLoading(true)
    try {
      const list = mode === 'refresh' ? await reloadDashboards() : await ensureDashboards()
      setDashboards(list)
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

  return (
    <View style={styles.page}>
      <DashboardHeader
        subtitle={loading ? 'Carregando painéis…' : plural(dashboards.length, 'painel disponível', 'painéis disponíveis')}
        title="Dashboards"
        busy={refreshing}
        backHint="Volta para a lista de módulos"
        backLabel="Voltar para Módulos"
        showBack
        tabs={[]}
        tabKey=""
        onBack={() => void leaveModule()}
        onTab={() => undefined}
      />
      <ModuleSheet fill>
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}
          refreshControl={<PullRefreshControl refreshing={refreshing} onRefresh={() => void load('refresh')} />}
          showsVerticalScrollIndicator={false}
        >
        {error ? (
          <View style={styles.alert}>
            <AlertBox tone="error" message={error} />
            <PrimaryButton title="Tentar novamente" tone="soft" onPress={() => void load('focus')} />
          </View>
        ) : null}

        {loading ? (
          <View accessible accessibilityLabel="Carregando dashboards" accessibilityRole="progressbar" style={styles.grid}>
            {[0, 1, 2, 3].map((index) => (
              <View key={index} importantForAccessibility="no" style={[styles.card, { width: cardWidth }]}>
                <View style={styles.cardTop}>
                  <Skeleton height={44} radius={14} width={44} />
                  <Skeleton height={22} radius={11} width={64} />
                </View>
                <View style={styles.cardCopy}>
                  <Skeleton height={16} width="72%" />
                  <Skeleton height={12} style={styles.skeletonGap} width="90%" />
                  <Skeleton height={12} style={styles.skeletonGap} width="64%" />
                </View>
                <View style={styles.cardFooter}>
                  <Skeleton height={14} width={110} />
                  <Skeleton height={28} radius={14} width={28} />
                </View>
              </View>
            ))}
          </View>
        ) : dashboards.length === 0 && !error ? (
          <View style={styles.emptyFill}>
            <EmptyState
              icon={LayoutDashboard}
              message="Nenhum dashboard liberado"
              hint="Peça ao administrador acesso aos dashboards dos formulários que você acompanha."
            />
          </View>
        ) : (
          <View style={styles.grid}>
            {dashboards.map((dashboard) => (
                <PressableScale
                  key={dashboard.id}
                  accessibilityLabel={`Abrir ${dashboardDisplayName(dashboard.name)}, ${plural(dashboard.tabs.length, 'aba', 'abas')}`}
                  accessibilityRole="button"
                  accessibilityHint="Abre os indicadores deste painel"
                  scaleTo={0.98}
                  style={[styles.card, { width: cardWidth }]}
                  onPress={() => {
                    prefetchDashboard(dashboard)
                    navigation.navigate('Dashboard', { id: dashboard.id, name: dashboardDisplayName(dashboard.name) })
                  }}
                >
                  <View style={styles.cardTop}>
                    <View style={styles.avatar}>
                      <DashboardCardIcon dashboardName={dashboard.name} />
                    </View>
                    <View style={styles.countPill}>
                      <Text style={styles.cardCount}>{plural(dashboard.tabs.length, 'aba', 'abas')}</Text>
                    </View>
                  </View>
                  <View style={styles.cardCopy}>
                    <Text numberOfLines={2} style={styles.cardTitle}>
                      {dashboardDisplayName(dashboard.name)}
                    </Text>
                    <Text numberOfLines={2} style={styles.cardMeta}>{dashboardDescription(dashboard)}</Text>
                  </View>
                  <View style={styles.cardFooter}>
                    <Text style={styles.openText}>Ver indicadores</Text>
                    <View style={styles.openIcon}><ChevronRight color={colors.onAccent} size={16} strokeWidth={2.3} /></View>
                  </View>
                </PressableScale>
            ))}
          </View>
        )}
        </ScrollView>
      </ModuleSheet>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  scrollContent: { flexGrow: 1 },
  alert: { gap: 8, marginBottom: 12 },
  emptyFill: { flexGrow: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP, marginTop: 4 },
  skeletonGap: { marginTop: 8 },
  card: {
    ...dashboardCardSurface,
    gap: 12,
    padding: 16,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  countPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: colors.white, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  cardCount: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.micro.fontSize },
  avatar: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  cardCopy: { minHeight: 72 },
  cardTitle: { color: colors.ink, fontFamily: font.semibold, ...typography.itemTitle },
  cardMeta: { color: colors.muted, fontFamily: font.regular, ...typography.meta, marginTop: 4 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 12 },
  openText: { color: colors.navy, fontFamily: font.semibold, fontSize: typography.label.fontSize },
  openIcon: { width: 28, height: 28, borderRadius: radius.pill, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
})
