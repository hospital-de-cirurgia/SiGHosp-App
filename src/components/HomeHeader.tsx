import { useEffect, useState, type ReactNode } from 'react'
import { Animated, Easing, StyleSheet, Text, View, useAnimatedValue } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { FilePlus2, Plus } from 'lucide-react-native'
import { contentFrame, useLayout } from '../layout'
import { useReduceMotion } from './motion'
import { BrandBackdrop } from './BrandBackdrop'
import { BackButton, PrimaryButton } from './ui'
import { InboxBell } from './Inbox'
import { useCreateLead } from '../navigation/createLead'
import { colors, font, motion, radius, typography } from '../theme'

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
  const opacity = useAnimatedValue(1)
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

/** Cabeçalho das raízes do módulo: título, uma linha de contexto e as ações. */
export function ModuleHeader({
  title,
  detail,
  detailTone = 'default',
  onSwitchModule,
  action,
  bare = false,
  onHeight,
  bar,
}: {
  title: string
  detail: string
  detailTone?: HeaderDetailTone
  /** Sem valor na própria lista de módulos, que não tem para onde voltar. */
  onSwitchModule?: () => void
  /** Barra de marca e conta acima do título. */
  bar?: ReactNode
  action?: ModuleAction
  /** Sem fundo próprio: a faixa navy vem de quem envolve (painel dividido). */
  bare?: boolean
  onHeight?: (height: number) => void
}) {
  const insets = useSafeAreaInsets()
  const layout = useLayout()
  const hasAction = Boolean(action)
  const hasBack = Boolean(onSwitchModule)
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
        {bar}
        <View style={[styles.topRow, (hasAction || hasBack) && styles.topRowWithAction]}>
          {onSwitchModule ? (
            <BackButton
              accessibilityHint="Volta para a lista de módulos"
              accessibilityLabel="Voltar para Módulos"
              tone="onDark"
              well
              onPress={onSwitchModule}
            />
          ) : null}
          <View style={[styles.headingBlock, hasBack && styles.headingBlockWithBack]}>
            <Text
              accessibilityRole="header"
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              numberOfLines={1}
              style={[styles.title, layout.isTablet && styles.titleTablet]}
            >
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
            {onSwitchModule && layout.innerWidth / layout.fontScale >= 330 ? <InboxBell /> : null}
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
    paddingBottom: 34,
    overflow: 'hidden',
  },
  heroBare: { backgroundColor: 'transparent' },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  topRowWithAction: { alignItems: 'center' },
  headingBlock: { flex: 1, minWidth: 0, paddingTop: 2, paddingRight: 4 },
  headingBlockWithBack: { paddingTop: 0 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  title: {
    color: colors.white,
    fontFamily: font.semibold,
    fontSize: 26,
    lineHeight: 32,
  },
  titleTablet: {
    fontSize: 30,
    lineHeight: 36,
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
