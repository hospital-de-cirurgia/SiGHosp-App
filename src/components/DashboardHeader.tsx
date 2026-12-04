import { StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChevronLeft, Layers } from 'lucide-react-native'
import type { DashboardTabRef } from '../api/dashboards'
import { DashboardTabs } from './DashboardTabs'
import { BrandBackdrop } from './BrandBackdrop'
import { PressableScale } from './motion'
import { useStatusBar } from './ui'
import { contentFrame, useLayout } from '../layout'
import { colors, font } from '../theme'

const BTN = 48

type Props = {
  /** Nome do painel. As abas é que mudam; o título fica estável. */
  title?: string
  subtitle: string
  busy: boolean
  tabs: DashboardTabRef[]
  tabKey: string
  /** Voltar só quando há uma tela anterior. No painel aberto direto, a esquerda fica só com o logo. */
  showBack?: boolean
  onBack?: () => void
  onSwitchModule: () => void
  onTab: (key: string) => void
}

export function DashboardHeader({ title, subtitle, busy, tabs, tabKey, showBack = true, onBack, onSwitchModule, onTab }: Props) {
  const insets = useSafeAreaInsets()
  const layout = useLayout()
  const hasBack = showBack && Boolean(onBack)
  useStatusBar('light')

  return (
    <View style={[styles.root, { paddingTop: insets.top + (layout.isTablet ? 22 : 16) }]}>
      <BrandBackdrop />
      <View style={contentFrame(layout)}>
        <View style={styles.toolbar}>
          <View style={styles.copy}>
            <Text accessibilityRole="header" adjustsFontSizeToFit minimumFontScale={0.75} numberOfLines={2} style={[styles.title, layout.isTablet && styles.titleTablet]}>
              {title || 'Indicadores'}
            </Text>
            <Text accessibilityLiveRegion="polite" numberOfLines={2} style={styles.subtitle}>
              {busy ? 'Atualizando indicadores…' : subtitle || 'Visão dos indicadores'}
            </Text>
          </View>
          <View style={styles.actions}>
            {hasBack ? (
              <PressableScale accessibilityLabel="Voltar" accessibilityRole="button" hitSlop={6} style={styles.actionBtn} onPress={onBack}>
                <ChevronLeft color={colors.white} size={22} strokeWidth={2.25} />
              </PressableScale>
            ) : null}
            <PressableScale
              accessibilityHint="Volta para a lista de módulos"
              accessibilityLabel="Trocar módulo"
              accessibilityRole="button"
              hitSlop={8}
              style={styles.actionBtn}
              onPress={onSwitchModule}
            >
              <Layers color={colors.white} size={18} strokeWidth={2.2} />
            </PressableScale>
          </View>
        </View>

        {tabs.length > 0 ? <DashboardTabs tabs={tabs} value={tabKey} onChange={onTab} /> : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    paddingBottom: 38,
    overflow: 'hidden',
    backgroundColor: colors.navyDeep,
    borderBottomWidth: 1,
    borderBottomColor: colors.navy,
  },
  toolbar: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  copy: { flex: 1, minWidth: 0, paddingTop: 2, paddingRight: 4 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actionBtn: {
    width: BTN,
    height: BTN,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.darkLift,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.darkLiftStrong,
  },
  title: { color: colors.white, fontFamily: font.extrabold, fontSize: 30, lineHeight: 36, letterSpacing: -0.7 },
  titleTablet: { fontSize: 34, lineHeight: 40 },
  subtitle: { color: colors.onDarkMuted, fontFamily: font.medium, fontSize: 15, lineHeight: 21, marginTop: 6 },
})
