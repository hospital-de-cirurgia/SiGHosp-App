import { useCallback, useRef, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { ChevronRight, Layers, LayoutDashboard } from 'lucide-react-native'
import type { DashboardSummary } from '../api/dashboards'
import { errorText } from '../api/client'
import { plural } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { AppChrome, AppChromeBody } from '../components/AppChrome'
import { DashboardHeader } from '../components/DashboardHeader'
import { GeralSkeleton } from '../components/DashboardLoading'
import { PressableScale, Skeleton } from '../components/motion'
import { AlertBox, EmptyState, useStatusBar } from '../components/ui'
import { cellWidth, contentFrame, useLayout } from '../layout'
import { DASHBOARDS_KEY, ensureDashboards, peekEntry, reloadDashboards } from '../modules/entry'
import type { DashboardsStack } from '../navigation/types'
import { colors, font, radius, shadowSoft } from '../theme'

type Nav = NativeStackNavigationProp<DashboardsStack, 'DashboardsHome'>

export function DashboardsHomeScreen() {
  const insets = useSafeAreaInsets()
  const navigation = useNavigation<Nav>()
  const layout = useLayout()
  const { leaveModule, modules, selectedModule } = useAuth()
  const moduleName = modules.find((item) => item.id === selectedModule)?.name ?? 'Dashboards'
  const cols = layout.isTablet ? 2 : 1
  const cardWidth = cellWidth(layout.innerWidth, cols, 12)
  const cachedList = peekEntry<DashboardSummary[]>(DASHBOARDS_KEY)
  const [dashboards, setDashboards] = useState<DashboardSummary[]>(cachedList ?? [])
  const [phase, setPhase] = useState<'enter' | 'ready'>(cachedList && cachedList.length !== 1 ? 'ready' : 'enter')
  const [loading, setLoading] = useState(!cachedList)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const loaded = useRef(Boolean(cachedList && cachedList.length !== 1))
  useStatusBar(phase === 'enter' ? 'light' : 'dark')

  const load = useCallback(async (mode: 'focus' | 'refresh' = 'focus') => {
    if (mode === 'refresh') setRefreshing(true)
    else if (!loaded.current) setLoading(true)
    try {
      const list = mode === 'refresh' ? await reloadDashboards() : await ensureDashboards()
      if (!loaded.current && list.length === 1) {
        navigation.replace('Dashboard', { id: list[0].id, name: list[0].name, direct: true })
        return
      }
      setDashboards(list)
      setError('')
      loaded.current = true
      setPhase('ready')
    } catch (caught) {
      setError(errorText(caught))
      setPhase('ready')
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

  if (phase === 'enter') {
    return <DashboardArrival onSwitchModule={() => void leaveModule()} />
  }

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.navy} colors={[colors.navy]} onRefresh={() => void load('refresh')} />}
      showsVerticalScrollIndicator={false}
    >
      <AppChrome
        status={loading ? '' : plural(dashboards.length, 'painel disponível', 'painéis disponíveis')}
        title={moduleName}
        right={
          <PressableScale
            accessibilityHint="Volta para a lista de módulos"
            accessibilityLabel="Trocar módulo"
            accessibilityRole="button"
            hitSlop={4}
            style={styles.switchBtn}
            onPress={() => void leaveModule()}
          >
            <Layers color={colors.navy} size={18} strokeWidth={2.2} />
          </PressableScale>
        }
      />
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
          <View style={styles.grid}>
            {[0, 1].map((index) => (
              <View key={index} style={[styles.card, { width: cardWidth }]}>
                <Skeleton height={40} radius={12} width={40} />
                <View style={styles.cardCopy}>
                  <Skeleton height={16} width="80%" />
                  <Skeleton height={12} style={styles.skelGap} width="40%" />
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
                  accessibilityLabel={`${dashboard.name}, ${plural(dashboard.tabs.length, 'aba', 'abas')}`}
                  accessibilityRole="button"
                  scaleTo={0.98}
                  style={[styles.card, { width: cardWidth }]}
                  onPress={() => navigation.navigate('Dashboard', { id: dashboard.id, name: dashboard.name })}
                >
                  <View style={styles.avatar}>
                    <LayoutDashboard color={colors.navy} size={20} strokeWidth={2} />
                  </View>
                  <View style={styles.cardCopy}>
                    <Text numberOfLines={2} style={styles.cardTitle}>
                      {dashboard.name}
                    </Text>
                    <Text numberOfLines={1} style={styles.cardMeta}>
                      {(dashboard.tabs ?? []).map((tab) => tab.name).join(' · ') || 'Sem abas'}
                    </Text>
                  </View>
                  <ChevronRight color={colors.faint} size={18} strokeWidth={2.2} />
                </PressableScale>
            ))}
          </View>
        )}
      </AppChromeBody>
    </ScrollView>
  )
}

function DashboardArrival({ onSwitchModule }: { onSwitchModule: () => void }) {
  const layout = useLayout()
  return (
    <View style={styles.page}>
      <DashboardHeader busy={false} showBack={false} subtitle="" tabKey="" tabs={[]} onRefresh={() => undefined} onSwitchModule={onSwitchModule} onTab={() => undefined} />
      <ScrollView contentContainerStyle={styles.arrival} showsVerticalScrollIndicator={false}>
        <View style={contentFrame(layout)}>
          <GeralSkeleton />
        </View>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  arrival: { paddingTop: 16, paddingBottom: 48 },
  switchBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  alert: { gap: 8, marginBottom: 12 },
  retry: { alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 2 },
  retryText: { color: colors.navy, fontFamily: font.bold, fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 4 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 76,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    ...shadowSoft,
  },
  avatar: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.navySoft },
  cardCopy: { flex: 1, minWidth: 0 },
  cardTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  cardMeta: { color: colors.muted, fontFamily: font.medium, fontSize: 12, marginTop: 3 },
  skelGap: { marginTop: 8 },
})
