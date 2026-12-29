import { useEffect, type ComponentType } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Inbox } from 'lucide-react-native'
import LottieView, { type AnimationObject } from 'lottie-react-native'
import defaultEmptyAnimation from '../../assets/animations/empty-folder.json'
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { PressableScale, useReduceMotion } from './motion'
import { colors, font, radius, shadowSoft, typography } from '../theme'

export type EmptyStateIcon = ComponentType<{ color?: string; size?: number; strokeWidth?: number }>

export type EmptyStateAction = {
  title: string
  onPress: () => void
  tone?: 'solid' | 'soft'
}

type Props = {
  message: string
  hint?: string
  icon?: EmptyStateIcon
  lottie?: AnimationObject
  action?: EmptyStateAction
  secondaryAction?: { title: string; onPress: () => void }
  compact?: boolean
}

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1)
const MEDALLION_SPRING = { duration: 420, dampingRatio: 0.8, overshootClamping: false }
const FAN_SPRING = { duration: 460, dampingRatio: 0.82, overshootClamping: false }

function EmptyButton({
  title,
  tone = 'solid',
  onPress,
}: {
  title: string
  tone?: 'solid' | 'soft' | 'ghost'
  onPress: () => void
}) {
  const solid = tone === 'solid'
  const soft = tone === 'soft'
  return (
    <PressableScale
      accessibilityRole="button"
      onPress={onPress}
      pressedStyle={solid ? styles.btnSolidPressed : soft ? styles.btnSoftPressed : styles.btnGhostPressed}
      scaleTo={0.96}
      style={[
        styles.btn,
        solid && styles.btnSolid,
        soft && styles.btnSoft,
        !solid && !soft && styles.btnGhost,
      ]}
    >
      <Text
        numberOfLines={2}
        style={[styles.btnText, solid ? styles.btnTextSolid : styles.btnTextNavy]}
      >
        {title}
      </Text>
    </PressableScale>
  )
}

export function EmptyState({
  message,
  hint,
  icon: Glyph = Inbox,
  lottie = defaultEmptyAnimation,
  action,
  secondaryAction,
  compact = false,
}: Props) {
  const reduce = useReduceMotion()
  const medallion = useSharedValue(1)
  const fan = useSharedValue(1)
  const titleIn = useSharedValue(1)
  const hintIn = useSharedValue(1)
  const actionIn = useSharedValue(1)
  const pulse = useSharedValue(0)

  useEffect(() => {
    if (reduce) {
      cancelAnimation(medallion)
      cancelAnimation(fan)
      cancelAnimation(titleIn)
      cancelAnimation(hintIn)
      cancelAnimation(actionIn)
      cancelAnimation(pulse)
      medallion.set(1)
      fan.set(1)
      titleIn.set(1)
      hintIn.set(1)
      actionIn.set(1)
      pulse.set(0)
      return
    }

    medallion.set(0)
    fan.set(0)
    titleIn.set(0)
    hintIn.set(0)
    actionIn.set(0)
    pulse.set(0)

    medallion.set(withSpring(1, MEDALLION_SPRING))
    fan.set(withDelay(70, withSpring(1, FAN_SPRING)))
    titleIn.set(withDelay(120, withTiming(1, { duration: 240, easing: EASE_OUT })))
    hintIn.set(withDelay(170, withTiming(1, { duration: 240, easing: EASE_OUT })))
    actionIn.set(withDelay(220, withTiming(1, { duration: 260, easing: EASE_OUT })))
    pulse.set(
      withDelay(
        480,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
            withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
          ),
          -1,
        ),
      ),
    )

    return () => {
      cancelAnimation(medallion)
      cancelAnimation(fan)
      cancelAnimation(titleIn)
      cancelAnimation(hintIn)
      cancelAnimation(actionIn)
      cancelAnimation(pulse)
    }
  }, [actionIn, fan, hintIn, medallion, message, pulse, reduce, titleIn])

  const spread = compact ? 15 : 22

  const medallionStyle = useAnimatedStyle(() => ({
    opacity: interpolate(medallion.get(), [0, 0.35, 1], [0, 1, 1]),
    transform: [{ scale: interpolate(medallion.get(), [0, 1], [0.86, 1]) }],
  }))

  const leftCardStyle = useAnimatedStyle(() => ({
    opacity: interpolate(fan.get(), [0, 0.4, 1], [0, 0.9, 1]),
    transform: [
      { translateX: interpolate(fan.get(), [0, 1], [0, -spread]) },
      { translateY: interpolate(fan.get(), [0, 1], [4, 2]) },
      { rotate: `${interpolate(fan.get(), [0, 1], [0, -10])}deg` },
      { scale: interpolate(fan.get(), [0, 1], [0.88, 1]) },
    ],
  }))

  const rightCardStyle = useAnimatedStyle(() => ({
    opacity: interpolate(fan.get(), [0, 0.4, 1], [0, 0.9, 1]),
    transform: [
      { translateX: interpolate(fan.get(), [0, 1], [0, spread]) },
      { translateY: interpolate(fan.get(), [0, 1], [4, 2]) },
      { rotate: `${interpolate(fan.get(), [0, 1], [0, 10])}deg` },
      { scale: interpolate(fan.get(), [0, 1], [0.88, 1]) },
    ],
  }))

  const dotStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.get(), [0, 1], [0.55, 1]),
    transform: [{ scale: interpolate(pulse.get(), [0, 1], [0.92, 1.15]) }],
  }))

  const titleStyle = useAnimatedStyle(() => ({
    opacity: titleIn.get(),
    transform: [{ translateY: (1 - titleIn.get()) * 10 }],
  }))

  const hintStyle = useAnimatedStyle(() => ({
    opacity: hintIn.get(),
    transform: [{ translateY: (1 - hintIn.get()) * 8 }],
  }))

  const actionStyle = useAnimatedStyle(() => ({
    opacity: actionIn.get(),
    transform: [
      { translateY: (1 - actionIn.get()) * 8 },
      { scale: interpolate(actionIn.get(), [0, 1], [0.96, 1]) },
    ],
  }))

  const iconSize = compact ? 24 : 28

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      <View style={[styles.content, compact && styles.contentCompact]}>
        {lottie ? (
          <View accessible={false} importantForAccessibility="no" style={[styles.lottieStage, compact && styles.lottieStageCompact]}>
            <View style={[styles.halo, styles.lottieHalo, compact && styles.lottieHaloCompact]} />
            <LottieView
              autoPlay={!reduce}
              loop={!reduce}
              progress={reduce ? 0 : undefined}
              resizeMode="contain"
              source={lottie}
              style={compact ? styles.lottieCompact : styles.lottie}
            />
          </View>
        ) : (
          <View accessible={false} importantForAccessibility="no" style={[styles.stage, compact && styles.stageCompact]}>
            <View style={[styles.halo, compact && styles.haloCompact]} />
            <Animated.View style={[styles.ghostCard, compact && styles.ghostCardCompact, leftCardStyle]}>
              <View style={styles.ghostLineShort} />
              <View style={styles.ghostLineLong} />
            </Animated.View>
            <Animated.View style={[styles.ghostCard, compact && styles.ghostCardCompact, rightCardStyle]}>
              <View style={styles.ghostLineShort} />
              <View style={styles.ghostLineLong} />
            </Animated.View>
            <Animated.View style={[styles.medallion, compact && styles.medallionCompact, medallionStyle]}>
              <Glyph color={colors.accent} size={iconSize} strokeWidth={2.05} />
              <Animated.View style={[styles.beacon, compact && styles.beaconCompact, dotStyle]} />
            </Animated.View>
          </View>
        )}

        <Animated.View style={[styles.copyBlock, titleStyle]}>
          <Text accessibilityRole="header" style={[styles.title, compact && styles.titleCompact]}>
            {message}
          </Text>
        </Animated.View>

        {hint ? (
          <Animated.View style={[styles.copyBlock, hintStyle]}>
            <Text style={[styles.hint, compact && styles.hintCompact]}>{hint}</Text>
          </Animated.View>
        ) : null}

        {action || secondaryAction ? (
          <Animated.View style={[styles.actions, actionStyle]}>
            {action ? (
              <EmptyButton title={action.title} tone={action.tone === 'soft' ? 'soft' : 'solid'} onPress={action.onPress} />
            ) : null}
            {secondaryAction ? (
              <EmptyButton title={secondaryAction.title} tone="ghost" onPress={secondaryAction.onPress} />
            ) : null}
          </Animated.View>
        ) : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    flexGrow: 1,
    minHeight: 280,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 16,
  },
  wrapCompact: {
    minHeight: 196,
    paddingVertical: 20,
  },
  content: {
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
  },
  contentCompact: {
    maxWidth: 340,
  },
  stage: {
    width: 128,
    height: 92,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  stageCompact: {
    width: 104,
    height: 76,
    marginBottom: 10,
  },
  lottieStage: {
    width: 132,
    height: 132,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  lottieStageCompact: {
    width: 104,
    height: 104,
    marginBottom: 6,
  },
  lottieHalo: {
    width: 112,
    height: 112,
    borderRadius: 56,
  },
  lottieHaloCompact: {
    width: 88,
    height: 88,
    borderRadius: 44,
  },
  lottie: {
    width: 120,
    height: 120,
  },
  lottieCompact: {
    width: 96,
    height: 96,
  },
  halo: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  haloCompact: {
    width: 78,
    height: 78,
    borderRadius: 39,
  },
  ghostCard: {
    position: 'absolute',
    width: 44,
    height: 54,
    borderRadius: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 8,
    gap: 5,
    justifyContent: 'center',
    ...shadowSoft,
  },
  ghostCardCompact: {
    width: 36,
    height: 44,
    borderRadius: 10,
    padding: 6,
    gap: 4,
  },
  ghostLineShort: {
    width: '55%',
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
  },
  ghostLineLong: {
    width: '90%',
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.navySoft,
  },
  medallion: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadowSoft,
  },
  medallionCompact: {
    width: 52,
    height: 52,
    borderRadius: 16,
  },
  beacon: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.white,
  },
  beaconCompact: {
    width: 10,
    height: 10,
    borderRadius: 5,
    top: -2,
    right: -2,
  },
  copyBlock: {
    width: '100%',
    alignItems: 'center',
  },
  title: {
    color: colors.ink,
    fontFamily: font.semibold,
    ...typography.section,
    textAlign: 'center',
  },
  titleCompact: {
    ...typography.itemTitle,
  },
  hint: {
    color: colors.muted,
    fontFamily: font.medium,
    ...typography.secondary,
    marginTop: 8,
    maxWidth: 320,
    textAlign: 'center',
  },
  hintCompact: {
    ...typography.meta,
    marginTop: 6,
    maxWidth: 260,
  },
  actions: {
    marginTop: 20,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  btn: {
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSolid: {
    backgroundColor: colors.accent,
  },
  btnSolidPressed: {
    backgroundColor: colors.accentDeep,
  },
  btnSoft: {
    backgroundColor: colors.fill,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  btnSoftPressed: {
    backgroundColor: colors.navySoft,
  },
  btnGhost: {
    backgroundColor: 'transparent',
    paddingHorizontal: 12,
  },
  btnGhostPressed: {
    backgroundColor: colors.fill,
  },
  btnText: {
    fontFamily: font.semibold,
    fontSize: typography.label.fontSize,
    textAlign: 'center',
  },
  btnTextSolid: {
    color: colors.onAccent,
  },
  btnTextNavy: {
    color: colors.navy,
  },
})
