import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Layers, Plus } from 'lucide-react-native'
import { contentFrame, useLayout } from '../layout'
import { PressableScale } from './motion'
import { BrandBackdrop } from './BrandBackdrop'
import { colors, font, radius } from '../theme'

const TOUCH = 48
export const MODULE_SHEET_RADIUS = radius.xl

export type HomeSummary = { today: number; drafts: number; starred?: number }

export type HomeStatTarget = 'Avaliacoes' | 'Rascunhos' | 'Estrelas'

export type ModuleAction = {
  label: string
  accessibilityLabel: string
  onPress: () => void
}

/** Cabeçalho das raízes do módulo: título, uma linha de contexto e as ações. */
export function ModuleHeader({
  title,
  detail,
  onSwitchModule,
  action,
  bare = false,
  onHeight,
}: {
  title: string
  detail?: string
  onSwitchModule: () => void
  action?: ModuleAction
  /** Sem fundo próprio: a faixa navy vem de quem envolve (painel dividido). */
  bare?: boolean
  onHeight?: (height: number) => void
}) {
  const insets = useSafeAreaInsets()
  const layout = useLayout()
  const hasAction = Boolean(action)
  return (
    <View
      onLayout={onHeight ? (event) => onHeight(event.nativeEvent.layout.height) : undefined}
      style={[styles.hero, bare && styles.heroBare, { paddingTop: insets.top + (layout.isTablet ? 22 : 16) }]}
    >
      {bare ? null : <BrandBackdrop />}
      <View style={contentFrame(layout)}>
        <View style={[styles.topRow, hasAction && styles.topRowWithAction]}>
          <View style={styles.headingBlock}>
            <Text accessibilityRole="header" numberOfLines={2} style={[styles.title, layout.isTablet && styles.titleTablet]}>
              {title}
            </Text>
            {detail ? (
              <Text accessibilityLiveRegion="polite" numberOfLines={2} style={styles.subtitle}>
                {detail}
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
                {title === 'Formulários' ? <Plus accessible={false} color={colors.navy} size={18} strokeWidth={2.2} /> : null}
                <Text numberOfLines={1} style={styles.actionText}>{title === 'Formulários' ? 'Novo' : action.label}</Text>
              </PressableScale>
            ) : null}
            <PressableScale
              accessibilityHint="Volta para a lista de módulos"
              accessibilityLabel="Trocar módulo"
              accessibilityRole="button"
              hitSlop={6}
              style={styles.moduleSwitch}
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
export function ModuleSheet({ children, fill, inList = false }: { children: ReactNode; fill?: boolean; inList?: boolean }) {
  const layout = useLayout()
  return (
    <View style={[styles.sheet, inList && styles.sheetInList, fill && styles.sheetFill]}>
      <View style={[styles.sheetInner, fill && styles.sheetInnerFill, contentFrame(layout)]}>{children}</View>
    </View>
  )
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.navyDeep,
    paddingBottom: 38,
    overflow: 'hidden',
  },
  heroBare: { backgroundColor: 'transparent' },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  topRowWithAction: { alignItems: 'flex-start' },
  headingBlock: { flex: 1, minWidth: 0, paddingTop: 2, paddingRight: 4 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  moduleSwitch: {
    width: TOUCH,
    height: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.navy,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: TOUCH,
    maxWidth: 112,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
  },
  actionText: { flexShrink: 1, color: colors.navy, fontFamily: font.semibold, fontSize: 15, lineHeight: 20, textAlign: 'center' },
  title: {
    color: colors.white,
    fontFamily: font.extrabold,
    fontSize: 30,
    letterSpacing: -0.7,
    lineHeight: 36,
  },
  titleTablet: {
    fontSize: 34,
    lineHeight: 40,
  },
  subtitle: {
    color: colors.onDarkMuted,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 21,
    marginTop: 6,
  },
  sheet: {
    marginTop: -20,
    backgroundColor: colors.page,
    borderTopLeftRadius: MODULE_SHEET_RADIUS,
    borderTopRightRadius: MODULE_SHEET_RADIUS,
    paddingTop: 18,
    overflow: 'hidden',
  },
  sheetFill: { flex: 1, minHeight: 0 },
  sheetInList: { marginTop: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0, paddingTop: 18 },
  sheetInner: {
    flexGrow: 1,
  },
  sheetInnerFill: { flex: 1, minHeight: 0 },
})
