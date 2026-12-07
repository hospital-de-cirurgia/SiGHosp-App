import { useCallback, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { ChevronRight, LayoutDashboard } from 'lucide-react-native'
import { dashboardDisplayName, type DashboardSummary } from '../api/dashboards'
import { errorText } from '../api/client'
import { plural } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { AppChromeBody } from '../components/AppChrome'
import { DashboardHeader } from '../components/DashboardHeader'
import { DashboardCardIcon } from '../components/DashboardCardIcon'
import { PullRefreshControl } from '../components/PullRefreshIndicator'
import { PressableScale, Skeleton } from '../components/motion'
import { AlertBox, EmptyState, useStatusBar } from '../components/ui'
import { cellWidth, useLayout } from '../layout'
import { DASHBOARDS_KEY, ensureDashboards, peekEntry, reloadDashboards } from '../modules/entry'
import type { DashboardsStack } from '../navigation/types'
import { colors, font, radius, shadowSoft } from '../theme'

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
  const loaded = useRef(Boolean(cachedList && cachedList.length !== 1))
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
  }, [navigation])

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
        busy={loading || refreshing}
        showBack={false}
        tabs={[]}
        tabKey=""
        onSwitchModule={() => void leaveModule()}
        onTab={() => undefined}
      />
      <View style={styles.sheet}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 40 }}
          refreshControl={<PullRefreshControl refreshing={refreshing} onRefresh={() => void load('refresh')} />}
          showsVerticalScrollIndicator={false}
        >
        <AppChromeBody>
        {error ? (
          <View style={styles.alert}>
            <AlertBox tone="error" message={error} />
            <Pressable accessibilityRole="button" style={styles.retry} onPress={() => void load('focus')}>
              <Text style={styles.retryText}>Tentar de novo</Text>
            </Pressable>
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
          <EmptyState
            icon={LayoutDashboard}
            message="Nenhum dashboard liberado"
            hint="Peça ao administrador acesso aos dashboards dos formulários que você acompanha."
          />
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
                  onPress={() => navigation.navigate('Dashboard', { id: dashboard.id, name: dashboardDisplayName(dashboard.name) })}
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
                    <View style={styles.openIcon}><ChevronRight color={colors.white} size={16} strokeWidth={2.5} /></View>
                  </View>
                </PressableScale>
            ))}
          </View>
        )}
        </AppChromeBody>
        </ScrollView>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  sheet: { flexGrow: 1, minHeight: '100%', marginTop: -20, paddingTop: 18, backgroundColor: colors.page, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  alert: { gap: 8, marginBottom: 12 },
  retry: { alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 2 },
  retryText: { color: colors.navy, fontFamily: font.bold, fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP, marginTop: 20 },
  skeletonGap: { marginTop: 8 },
  card: {
    ...shadowSoft,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    borderRadius: 20,
    gap: 12,
    padding: 16,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  countPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.navySoft },
  cardCount: { color: colors.navy, fontFamily: font.semibold, fontSize: 12 },
  avatar: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.navySoft },
  cardCopy: { minHeight: 78 },
  cardTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 19, lineHeight: 24 },
  cardMeta: { color: colors.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 18, marginTop: 5 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.lineSoft, paddingTop: 10 },
  openText: { color: colors.navy, fontFamily: font.bold, fontSize: 14 },
  openIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
})
