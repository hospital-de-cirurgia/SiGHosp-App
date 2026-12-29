import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { type BottomTabBarProps } from '@react-navigation/bottom-tabs'
import { getFocusedRouteNameFromRoute } from '@react-navigation/native'
import * as Haptics from 'expo-haptics'
import { Keyboard, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { api } from '../api/client'
import { useAuth } from '../auth/AuthProvider'
import { can, PERMS } from '../auth/permissions'
import { AvaliacoesIcon, FormulariosIcon, InicioIcon, NovaAvaliacaoIcon, RascunhosIcon } from '../components/SighospIcons'
import { PressableScale, useReduceMotion } from '../components/motion'
import { useLayout } from '../layout'
import { getDraftCount, setDraftCount, subscribeDraftCount } from '../modules/entry'
import { colors, font, motion, radius } from '../theme'
import { useCreateLead } from './createLead'
import { MODULE_NAV_RAIL_WIDTH, MODULE_TAB_BAR_HEIGHT, useModuleRail } from './moduleDock'

const tabIcon = {
  Inicio: InicioIcon,
  Avaliacoes: AvaliacoesIcon,
  Rascunhos: RascunhosIcon,
  Formularios: FormulariosIcon,
} as const

export const tabLabel: Record<string, string> = {
  Inicio: 'Início',
  Avaliacoes: 'Avaliações',
  Rascunhos: 'Rascunhos',
  Formularios: 'Formulários',
}

const tabLabelShort: Record<string, string> = {
  Inicio: 'Início',
  Avaliacoes: 'Aval.',
  Rascunhos: 'Rasc.',
  Formularios: 'Form.',
}

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1)
const ICON_POP_SPRING = { damping: 14, stiffness: 420, mass: 0.7 }

function TabGlyph({
  Icon,
  active,
  size,
  reduceMotion,
  badge,
}: {
  Icon: (typeof tabIcon)[keyof typeof tabIcon]
  active: boolean
  size: number
  reduceMotion: boolean
  badge?: number
}) {
  const scale = useSharedValue(1)
  const wasActive = useRef(active)

  useEffect(() => {
    const activated = !wasActive.current && active
    wasActive.current = active
    if (!activated || reduceMotion) {
      scale.set(1)
      return
    }
    scale.set(0.84)
    scale.set(withSpring(1, ICON_POP_SPRING))
  }, [active, reduceMotion, scale])

  const popStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }))

  return (
    <Reanimated.View style={[styles.iconWrap, popStyle]}>
      <Icon color={active ? colors.navy : colors.muted} size={size} strokeWidth={active ? 2.4 : 1.95} />
      {badge && badge > 0 ? <DraftBadge count={badge} /> : null}
    </Reanimated.View>
  )
}

/** Botão central estilo TikTok: pílula navy com abas offset nas cores da marca (#38BDF8 / #0066CC). */
function CreateButton({
  support,
  tablet,
  onPress,
}: {
  support: boolean
  tablet: boolean
  onPress: () => void
}) {
  const filled = !support
  const buttonStyle = tablet ? styles.createRail : styles.createPhone
  const pillStyle = tablet ? styles.createPillRail : styles.createPillPhone

  return (
    <PressableScale
      accessibilityHint="Começa uma nova avaliação"
      accessibilityLabel="Nova avaliação"
      accessibilityRole="button"
      onPress={onPress}
      pressedStyle={styles.createPressed}
      scaleTo={0.92}
      style={buttonStyle}
    >
      {filled ? (
        <View style={pillStyle}>
          <View style={[styles.createWing, styles.createWingLeft]} />
          <View style={[styles.createWing, styles.createWingRight]} />
          <View style={styles.createFace}>
            <NovaAvaliacaoIcon color={colors.white} size={tablet ? 21 : 19} strokeWidth={2.7} />
          </View>
        </View>
      ) : (
        <View style={[pillStyle, styles.createQuiet]}>
          <NovaAvaliacaoIcon color={colors.muted} size={tablet ? 20 : 18} strokeWidth={2.4} />
        </View>
      )}
      {tablet ? (
        <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.railLabel, filled && styles.createRailLabel]}>
          Nova
        </Text>
      ) : null}
    </PressableScale>
  )
}

function DraftBadge({ count }: { count: number }) {
  return (
    <View style={styles.badge}>
      <Text maxFontSizeMultiplier={1.1} style={styles.badgeText}>
        {count > 9 ? '9+' : String(count)}
      </Text>
    </View>
  )
}

function getDraftCountSnapshot(): number {
  return getDraftCount() ?? 0
}

function useDraftCount(hidden: boolean): number {
  const count = useSyncExternalStore(subscribeDraftCount, getDraftCountSnapshot, getDraftCountSnapshot)
  const wasHidden = useRef(hidden)

  useEffect(() => {
    const returningFromEditor = wasHidden.current && !hidden
    wasHidden.current = hidden
    if (hidden) return
    if (!returningFromEditor && getDraftCount() !== null) return
    let active = true
    api<{ data?: { drafts?: number } }>('/api/v1/formularios/evaluations/summary')
      .then((body) => {
        if (!active) return
        if (typeof body?.data?.drafts === 'number') setDraftCount(body.data.drafts)
      })
      .catch(() => {
        /* mantém o último valor conhecido em falha transitória */
      })
    return () => {
      active = false
    }
  }, [hidden])

  return count
}

function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setVisible(true))
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setVisible(false))
    return () => {
      show.remove()
      hide.remove()
    }
  }, [])
  return visible
}

export function FloatingTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets()
  const layout = useLayout()
  const { user } = useAuth()
  const canEvaluate = can(user, PERMS.evaluationsManage)
  const createLead = useCreateLead()
  const reduceMotion = useReduceMotion()
  const keyboardOpen = useKeyboardVisible()
  const currentRoute = state.routes[state.index]
  const nested = getFocusedRouteNameFromRoute(currentRoute)
  const hidden = nested === 'EvaluationEditor' || nested === 'FormEditor'
  const draftCount = useDraftCount(hidden)

  const { width: windowWidth } = useWindowDimensions()
  const useRail = useModuleRail()
  const tablet = layout.isTablet
  const keyboardGone = keyboardOpen && !useRail
  const gone = hidden || keyboardGone

  const dockHide = useSharedValue(0)
  const wasKeyboardGone = useRef(keyboardGone)

  useEffect(() => {
    const returningFromKeyboard = wasKeyboardGone.current && !keyboardGone
    wasKeyboardGone.current = keyboardGone
    if (keyboardGone) {
      dockHide.set(1)
      return
    }
    if (reduceMotion) {
      dockHide.set(hidden ? 1 : 0)
      return
    }
    const duration = hidden || returningFromKeyboard ? motion.fast : motion.base
    dockHide.set(withTiming(hidden ? 1 : 0, { duration, easing: EASE_OUT }))
  }, [dockHide, hidden, keyboardGone, reduceMotion])

  const dockStyle = useAnimatedStyle(() => {
    const hide = dockHide.get()
    return {
      opacity: 1 - hide,
      transform: useRail ? [{ translateX: hide * -MODULE_NAV_RAIL_WIDTH }] : [{ translateY: hide * MODULE_TAB_BAR_HEIGHT }],
    }
  })

  function openNewEvaluation() {
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
    navigation.navigate(currentRoute.name, { screen: 'EvaluationEditor', params: { pick: true }, initial: false })
  }

  function handleTabPress(route: (typeof state.routes)[number], active: boolean) {
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
    if (active || event.defaultPrevented) return
    if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => undefined)
    navigation.navigate(route.name)
  }

  const slotCount = state.routes.length + (canEvaluate ? 1 : 0)
  const useShortLabels = !tablet && windowWidth / slotCount < 76

  function renderTabletTab(route: (typeof state.routes)[number]) {
    const active = currentRoute.key === route.key
    const Icon = tabIcon[route.name as keyof typeof tabIcon] ?? InicioIcon
    const fullLabel = tabLabel[route.name] ?? route.name
    const showDrafts = route.name === 'Rascunhos' && draftCount > 0
    return (
      <PressableScale
        key={route.key}
        accessibilityHint={route.name === 'Rascunhos' ? 'Avaliações ainda não concluídas' : undefined}
        accessibilityLabel={showDrafts ? `${fullLabel}, ${draftCount} rascunho${draftCount === 1 ? '' : 's'}` : fullLabel}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        onPress={() => handleTabPress(route, active)}
        scaleTo={0.94}
        style={styles.railTab}
      >
        <View style={[styles.railPill, active && styles.railPillActive]}>
          <TabGlyph
            Icon={Icon}
            active={active}
            badge={showDrafts ? draftCount : 0}
            reduceMotion={reduceMotion}
            size={23}
          />
        </View>
        <Text maxFontSizeMultiplier={1.2} numberOfLines={2} style={[styles.railLabel, active && styles.labelActive]}>
          {fullLabel}
        </Text>
      </PressableScale>
    )
  }

  function renderPhoneTab(route: (typeof state.routes)[number]) {
    const active = currentRoute.key === route.key
    const Icon = tabIcon[route.name as keyof typeof tabIcon] ?? InicioIcon
    const fullLabel = tabLabel[route.name] ?? route.name
    const label = useShortLabels ? (tabLabelShort[route.name] ?? fullLabel) : fullLabel
    const showDrafts = route.name === 'Rascunhos' && draftCount > 0
    return (
      <PressableScale
        key={route.key}
        accessibilityHint={route.name === 'Rascunhos' ? 'Avaliações ainda não concluídas' : undefined}
        accessibilityLabel={showDrafts ? `${fullLabel}, ${draftCount} rascunho${draftCount === 1 ? '' : 's'}` : fullLabel}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        onPress={() => handleTabPress(route, active)}
        scaleTo={0.94}
        style={styles.tab}
      >
        <TabGlyph
          Icon={Icon}
          active={active}
          badge={showDrafts ? draftCount : 0}
          reduceMotion={reduceMotion}
          size={22}
        />
        <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={[styles.label, active && styles.labelActive]}>
          {label}
        </Text>
      </PressableScale>
    )
  }

  if (useRail) {
    return (
      <Reanimated.View
        accessibilityElementsHidden={gone}
        importantForAccessibility={gone ? 'no-hide-descendants' : 'auto'}
        pointerEvents={gone ? 'none' : 'box-none'}
        style={[
          styles.rail,
          { left: 0, top: 0, bottom: 0, width: insets.left + MODULE_NAV_RAIL_WIDTH, paddingLeft: insets.left },
          dockStyle,
        ]}
      >
        <ScrollView
          bounces={false}
          contentContainerStyle={[
            styles.railContent,
            { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {state.routes.slice(0, 2).map(renderTabletTab)}
          {canEvaluate ? <CreateButton support={createLead} tablet onPress={openNewEvaluation} /> : null}
          {state.routes.slice(2).map(renderTabletTab)}
        </ScrollView>
      </Reanimated.View>
    )
  }

  return (
    <Reanimated.View
      accessibilityElementsHidden={gone}
      importantForAccessibility={gone ? 'no-hide-descendants' : 'auto'}
      pointerEvents={gone ? 'none' : 'box-none'}
      style={[
        styles.bar,
        { paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right },
        dockStyle,
      ]}
    >
      <View accessibilityRole="tablist" style={[styles.row, tablet && styles.rowTablet]}>
        {state.routes.slice(0, 2).map(renderPhoneTab)}
        {canEvaluate ? <CreateButton support={createLead} tablet={false} onPress={openNewEvaluation} /> : null}
        {state.routes.slice(2).map(renderPhoneTab)}
      </View>
    </Reanimated.View>
  )
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.white,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  row: {
    height: MODULE_TAB_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowTablet: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  tab: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 2,
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  label: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 11,
    textAlign: 'center',
    width: '100%',
    includeFontPadding: false,
  },
  labelActive: {
    color: colors.navy,
    fontFamily: font.semibold,
  },
  createPhone: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  createPillPhone: {
    width: 46,
    height: 30,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  createRail: {
    width: '100%',
    minHeight: 68,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
  },
  createPillRail: {
    width: 52,
    height: 34,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  createWing: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: '82%',
    borderRadius: 9,
  },
  createWingLeft: {
    left: 0,
    backgroundColor: colors.accentOnDark,
  },
  createWingRight: {
    right: 0,
    backgroundColor: colors.accent,
  },
  createFace: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 3.5,
    right: 3.5,
    borderRadius: 8,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createQuiet: {
    borderRadius: 9,
    backgroundColor: colors.fill,
    borderWidth: 1,
    borderColor: colors.line,
  },
  createPressed: {
    opacity: 0.84,
  },
  createRailLabel: {
    color: colors.navy,
    fontFamily: font.semibold,
  },
  rail: {
    position: 'absolute',
    zIndex: 10,
    backgroundColor: colors.white,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.line,
  },
  railContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 6,
  },
  railTab: {
    width: '100%',
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  railPill: {
    width: 56,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  railPillActive: {
    backgroundColor: colors.navySoft,
  },
  railLabel: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 12,
    textAlign: 'center',
    width: '100%',
    includeFontPadding: false,
  },
  badge: {
    position: 'absolute',
    top: -5,
    right: -10,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 8.5,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.white,
  },
  badgeText: {
    color: colors.white,
    fontFamily: font.semibold,
    fontSize: 10,
    includeFontPadding: false,
  },
})
