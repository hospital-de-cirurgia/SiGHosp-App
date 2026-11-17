import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg'
import { Layers, Plus, type LucideIcon } from 'lucide-react-native'
import { contentFrame, useLayout } from '../layout'
import { PressableScale } from './motion'
import { colors, font } from '../theme'

const TOUCH = 44
const SHEET_RADIUS = 28

export type HomeSummary = { today: number; drafts: number; starred?: number }

export type HomeStatTarget = 'Avaliacoes' | 'Rascunhos' | 'Estrelas'

export type ModuleAction = {
  label: string
  accessibilityLabel: string
  onPress: () => void
  icon?: LucideIcon
}

/** Cabeçalho das raízes do módulo: título, uma linha de contexto e as ações. */
export function ModuleHeader({
  title,
  detail,
  onSwitchModule,
  action,
}: {
  title: string
  detail?: string
  onSwitchModule: () => void
  action?: ModuleAction
}) {
  const insets = useSafeAreaInsets()
  const layout = useLayout()
  const ActionIcon = action?.icon ?? Plus

  return (
    <View style={[styles.hero, { paddingTop: insets.top + (layout.isTablet ? 22 : 16) }]}>
      <Backdrop />
      <View style={contentFrame(layout)}>
        <View style={styles.topRow}>
          <View style={styles.headingBlock}>
            <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, layout.isTablet && styles.titleTablet]}>
              {title}
            </Text>
            {detail !== undefined ? (
              <Text accessibilityLiveRegion="polite" numberOfLines={1} style={styles.subtitle}>
                {detail || ' '}
              </Text>
            ) : null}
          </View>
          <View style={styles.actions}>
            {action ? (
              <PressableScale
                accessibilityLabel={action.accessibilityLabel}
                accessibilityRole="button"
                hitSlop={6}
                scaleTo={0.96}
                style={styles.action}
                onPress={action.onPress}
              >
                <ActionIcon color={colors.navy} size={16} strokeWidth={2.4} />
                <Text style={styles.actionText}>{action.label}</Text>
              </PressableScale>
            ) : null}
            <PressableScale
              accessibilityHint="Volta para a lista de módulos"
              accessibilityLabel="Trocar módulo"
              accessibilityRole="button"
              hitSlop={6}
              style={styles.glassBtn}
              onPress={onSwitchModule}
            >
              <Layers color={colors.white} size={18} strokeWidth={2.2} />
            </PressableScale>
          </View>
        </View>
      </View>
    </View>
  )
}

export function HomeHeader({ onSwitchModule, detail }: { onSwitchModule: () => void; detail: string; onOpenStat?: (target: HomeStatTarget) => void; summary?: HomeSummary | null }) {
  return <ModuleHeader detail={detail} title="Visão geral" onSwitchModule={onSwitchModule} />
}

export function HomeHeaderSpacer({ children }: { children: ReactNode }) {
  return <ModuleSheet fill>{children}</ModuleSheet>
}

/** Curva clara que entra por baixo do header. `fill` ocupa o resto da tela (Início). */
export function ModuleSheet({ children, fill }: { children: ReactNode; fill?: boolean }) {
  const layout = useLayout()
  return (
    <View style={[styles.sheet, fill && styles.sheetFill]}>
      <View style={[styles.sheetInner, fill && styles.sheetInnerFill, contentFrame(layout)]}>{children}</View>
    </View>
  )
}

function Backdrop() {
  return (
    <Svg pointerEvents="none" preserveAspectRatio="none" style={StyleSheet.absoluteFill} viewBox="0 0 400 220">
      <Defs>
        <LinearGradient id="homeBase" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={colors.navyDeep} />
          <Stop offset="1" stopColor={colors.navy} />
        </LinearGradient>
        <RadialGradient id="homeGlow" cx="0.9" cy="0.08" r="0.58">
          <Stop offset="0" stopColor={colors.brandGlow} stopOpacity="0.3" />
          <Stop offset="1" stopColor={colors.brandGlow} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect fill="url(#homeBase)" height="220" width="400" />
      <Rect fill="url(#homeGlow)" height="220" width="400" />
    </Svg>
  )
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.navyDeep,
    paddingBottom: 34,
    overflow: 'hidden',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headingBlock: { flex: 1, minWidth: 0, paddingTop: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  glassBtn: {
    width: TOUCH,
    height: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.darkLift,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.white,
  },
  actionText: { color: colors.navy, fontFamily: font.bold, fontSize: 14 },
  title: {
    color: colors.white,
    fontFamily: font.extrabold,
    fontSize: 28,
    letterSpacing: -0.6,
    lineHeight: 32,
  },
  titleTablet: {
    fontSize: 32,
    lineHeight: 36,
  },
  subtitle: {
    color: colors.onDarkMuted,
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 18,
    marginTop: 4,
  },
  sheet: {
    marginTop: -20,
    backgroundColor: colors.page,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    paddingTop: 18,
    overflow: 'hidden',
  },
  sheetFill: { flex: 1, minHeight: 0 },
  sheetInner: {
    flexGrow: 1,
  },
  sheetInnerFill: { flex: 1, minHeight: 0 },
})
