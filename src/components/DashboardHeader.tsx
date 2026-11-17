import { ActivityIndicator, Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg'
import { ChevronLeft, Layers, RefreshCw } from 'lucide-react-native'
import type { DashboardTabRef } from '../api/dashboards'
import { DashboardTabs } from './DashboardTabs'
import { PressableScale } from './motion'
import { useStatusBar } from './ui'
import { useLayout } from '../layout'
import { colors, font } from '../theme'

const LOGO = require('../../assets/logo-cirurgia.png')
const LOGO_RATIO = 814 / 172
const LOGO_HEIGHT = 42
const LOGO_HEIGHT_TABLET = 52
const BTN = 44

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
  onRefresh: () => void
  onTab: (key: string) => void
}

export function DashboardHeader({ title, subtitle, busy, tabs, tabKey, showBack = true, onBack, onSwitchModule, onRefresh, onTab }: Props) {
  const insets = useSafeAreaInsets()
  const layout = useLayout()
  const { width } = useWindowDimensions()
  const hasBack = showBack && Boolean(onBack)
  const logoCap = layout.isTablet ? LOGO_HEIGHT_TABLET : LOGO_HEIGHT
  const frame = Math.min(width, layout.isTablet ? 980 : 720) - 40
  const sideWidth = BTN * 2 + 8
  const logoGap = layout.isTablet ? 16 : 20
  const logoHeight = Math.min(logoCap, Math.max(24, (frame - sideWidth * 2 - logoGap * 2) / LOGO_RATIO))
  useStatusBar('light')

  return (
    <View style={[styles.root, { paddingTop: insets.top + (layout.isTablet ? 28 : 22) }]}>
      <Backdrop />
      <View style={[styles.inner, layout.isTablet && styles.innerTablet]}>
        <View style={styles.toolbar}>
          <View style={[styles.side, { width: sideWidth }]}>
            {hasBack ? (
              <PressableScale accessibilityLabel="Voltar" accessibilityRole="button" hitSlop={6} style={styles.glassBtn} onPress={onBack}>
                <ChevronLeft color={colors.white} size={22} strokeWidth={2.25} />
              </PressableScale>
            ) : null}
          </View>

          <View style={[styles.logoSlot, { paddingHorizontal: logoGap }]}>
            <Image
              accessibilityIgnoresInvertColors
              accessibilityLabel="Hospital Cirurgia"
              resizeMode="contain"
              source={LOGO}
              style={{ height: logoHeight, width: logoHeight * LOGO_RATIO }}
              tintColor={colors.white}
            />
          </View>

          <View style={[styles.side, styles.sideEnd, { width: sideWidth }]}>
            <PressableScale
              accessibilityHint="Volta para a lista de módulos"
              accessibilityLabel="Trocar módulo"
              accessibilityRole="button"
              hitSlop={8}
              style={styles.glassBtn}
              onPress={onSwitchModule}
            >
              <Layers color={colors.white} size={18} strokeWidth={2.2} />
            </PressableScale>
            <PressableScale
              accessibilityLabel="Atualizar dados"
              accessibilityRole="button"
              accessibilityState={{ busy }}
              disabled={busy}
              hitSlop={8}
              style={styles.glassBtn}
              onPress={onRefresh}
            >
              {busy ? <ActivityIndicator color={colors.white} size="small" /> : <RefreshCw color={colors.white} size={17} strokeWidth={2.25} />}
            </PressableScale>
          </View>
        </View>

        <View style={styles.copy}>
          <Text accessibilityRole="header" numberOfLines={2} style={styles.title}>
            {title || 'Indicadores'}
          </Text>
          <Text numberOfLines={1} style={styles.subtitle}>
            {subtitle || ' '}
          </Text>
        </View>

        {tabs.length > 0 ? <DashboardTabs tabs={tabs} value={tabKey} onChange={onTab} /> : null}
      </View>
    </View>
  )
}

function Backdrop() {
  return (
    <Svg pointerEvents="none" preserveAspectRatio="none" style={StyleSheet.absoluteFill} viewBox="0 0 400 300">
      <Defs>
        <LinearGradient id="dashBase" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={colors.navyDeep} />
          <Stop offset="1" stopColor={colors.navy} />
        </LinearGradient>
        <RadialGradient id="dashGlow" cx="0.92" cy="0.05" r="0.6">
          <Stop offset="0" stopColor={colors.brandGlow} stopOpacity="0.32" />
          <Stop offset="1" stopColor={colors.brandGlow} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect fill="url(#dashBase)" height="300" width="400" />
      <Rect fill="url(#dashGlow)" height="300" width="400" />
    </Svg>
  )
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: 'hidden',
    backgroundColor: colors.navyDeep,
  },
  inner: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  innerTablet: { maxWidth: 980 },
  toolbar: { flexDirection: 'row', alignItems: 'center' },
  side: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sideEnd: { justifyContent: 'flex-end' },
  logoSlot: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center' },
  copy: { marginTop: 14 },
  glassBtn: {
    width: BTN,
    height: BTN,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.darkLift,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  title: { color: colors.white, fontFamily: font.extrabold, fontSize: 22, lineHeight: 26, letterSpacing: -0.4 },
  subtitle: { color: colors.onDarkMuted, fontFamily: font.medium, fontSize: 13, lineHeight: 18, marginTop: 2 },
})
