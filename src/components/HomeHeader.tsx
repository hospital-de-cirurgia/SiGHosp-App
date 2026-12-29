import { useEffect, useState, type ReactNode } from 'react'
import { Animated, Easing, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { FilePlus2, Plus } from 'lucide-react-native'
import { ModulosIcon } from './SighospIcons'
import { contentFrame, useLayout } from '../layout'
import { PressableScale, useReduceMotion } from './motion'
import { BrandBackdrop } from './BrandBackdrop'
import { PrimaryButton } from './ui'
import { InboxBell } from './Inbox'
import { useCreateLead } from '../navigation/createLead'
import { colors, font, motion, radius, typography } from '../theme'

const TOUCH = 48
const easeOut = Easing.bezier(0.22, 1, 0.36, 1)
export const MODULE_SHEET_RADIUS = radius.xl

export type HomeSummary = { today: number; drafts: number; starred?: number }

export type HomeStatTarget = 'Avaliacoes' | 'Rascunhos' | 'Estrelas'

export type HeaderDetailTone = 'default' | 'danger'

export type ModuleAction = {
  label: string
  compactLabel?: string
  accessibilityLabel: string
  onPress: () => void
  icon?: 'create-form'
}

function HeaderDetail({ text, tone }: { text: string; tone: HeaderDetailTone }) {
  const reduce = useReduceMotion()
  const [shown, setShown] = useState({ text, tone })
  const [opacity] = useState(() => new Animated.Value(1))
  const display = reduce ? { text, tone } : shown

  useEffect(() => {
    if (reduce || (text === shown.text && tone === shown.tone)) {
      opacity.stopAnimation()
      opacity.setValue(1)
      return
    }
    opacity.stopAnimation()
    let cancelled = false
    let settled = false
    const fadeOut = Animated.timing(opacity, {
      toValue: 0,
      duration: motion.fast,
      easing: easeOut,
      useNativeDriver: motion.native,
    })
    const settle = () => {
      if (cancelled || settled) return
      settled = true
      setShown({ text, tone })
      Animated.timing(opacity, {
        toValue: 1,
        duration: motion.fast,
        easing: easeOut,
        useNativeDriver: motion.native,
      }).start(({ finished }) => {
        if (!finished) opacity.setValue(1)
      })
    }
    fadeOut.start(({ finished }) => {
      if (cancelled) return
      if (!finished) {
        opacity.setValue(1)
        return
      }
      settle()
    })
    const fallback = setTimeout(settle, motion.fast * 2 + 80)
    return () => {
      cancelled = true
      fadeOut.stop()
      clearTimeout(fallback)
      opacity.stopAnimation()
      opacity.setValue(1)
    }
  }, [opacity, reduce, shown, text, tone])

  return (
    <Animated.Text
      accessibilityLiveRegion="polite"
      numberOfLines={2}
      style={[styles.subtitle, { opacity: reduce ? 1 : opacity, color: display.tone === 'danger' ? colors.dangerOnDark : colors.onDarkMuted }]}
    >
      {display.text}
    </Animated.Text>
  )
}

/** Saída única do módulo: grade e o nome Módulos, alvo 48. */
export function ModuleSwitch({ onPress }: { onPress: () => void }) {
  const layout = useLayout()
  return (
    <>
    {layout.innerWidth / layout.fontScale >= 330 && <InboxBell />}
    <PressableScale
      accessibilityHint="Volta para a lista de módulos"
      accessibilityLabel="Módulos"
      accessibilityRole="button"
      hitSlop={6}
      style={styles.moduleSwitch}
      onPress={onPress}
    >
      <ModulosIcon color={colors.onDark} size={18} strokeWidth={2.15} />
      <Text numberOfLines={1} style={styles.moduleSwitchText}>Módulos</Text>
    </PressableScale>
    </>
  )
}

/** Cabeçalho das raízes do módulo: título, uma linha de contexto e as ações. */
export function ModuleHeader({
  title,
  detail,
  detailTone = 'default',
  onSwitchModule,
  action,
  bare = false,
  onHeight,
}: {
  title: string
  detail: string
  detailTone?: HeaderDetailTone
  onSwitchModule: () => void
  action?: ModuleAction
  /** Sem fundo próprio: a faixa navy vem de quem envolve (painel dividido). */
  bare?: boolean
  onHeight?: (height: number) => void
}) {
  const insets = useSafeAreaInsets()
  const layout = useLayout()
  const hasAction = Boolean(action)
  const expandedAction = Boolean(action) && layout.innerWidth >= 500 * layout.fontScale
  const ActionIcon = layout.isTablet ? FilePlus2 : Plus
  const actionLabel = action ? (expandedAction ? action.label : (action.compactLabel ?? action.label)) : ''
  const createLead = useCreateLead()
  const actionSecondary = Boolean(action) && createLead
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
            <HeaderDetail text={detail} tone={detailTone} />
          </View>
          <View style={styles.actions}>
            {action ? (
              <PrimaryButton
                icon={action.icon === 'create-form' ? ActionIcon : undefined}
                label={action.accessibilityLabel}
                title={actionLabel}
                tone={actionSecondary ? 'support' : 'solid'}
                onPress={action.onPress}
              />
            ) : null}
            <ModuleSwitch onPress={onSwitchModule} />
          </View>
        </View>
      </View>
    </View>
  )
}

export function HomeHeader({
  onSwitchModule,
  detail,
  detailTone,
}: {
  onSwitchModule: () => void
  detail: string
  detailTone?: HeaderDetailTone
  onOpenStat?: (target: HomeStatTarget) => void
  summary?: HomeSummary | null
}) {
  return <ModuleHeader detail={detail} detailTone={detailTone} title="Início" onSwitchModule={onSwitchModule} />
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
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  moduleSwitch: {
    minWidth: TOUCH,
    height: TOUCH,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radius.lg,
    backgroundColor: colors.darkLift,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.darkLiftStrong,
  },
  moduleSwitchText: {
    color: colors.onDark,
    fontFamily: font.semibold,
    fontSize: typography.label.fontSize,
  },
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
    ...typography.secondary,
    marginTop: 6,
    minHeight: typography.secondary.lineHeight,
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
