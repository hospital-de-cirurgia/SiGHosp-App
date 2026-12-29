import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { ChevronRight } from 'lucide-react-native'
import { tap } from './answer'
import { LoadingDots } from './LoadingDots'
import { useReduceMotion } from './motion'
import { colors, font, shadowSoft, shadowStrong, typography } from '../theme'

type Props = {
  label?: string
  loadingLabel?: string
  disabled?: boolean
  loading?: boolean
  resetKey?: string | number | boolean
  style?: StyleProp<ViewStyle>
  onConfirm: () => void | Promise<void>
}

const HEIGHT = 64
const PAD = 5
const THUMB = HEIGHT - PAD * 2
const THRESHOLD = 0.88
const SHINE = 90
const FLING_VELOCITY_PX = 800
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1)
const SETTLE_SPRING = { duration: 360, dampingRatio: 0.8, overshootClamping: false }

export function SlideToAction({
  label = 'Deslize para confirmar',
  loadingLabel = 'Salvando…',
  disabled,
  loading,
  resetKey,
  style,
  onConfirm,
}: Props) {
  const reduceMotion = useReduceMotion()
  const [labelWidth, setLabelWidth] = useState(0)
  const x = useSharedValue(0)
  const startX = useSharedValue(0)
  const maxTrack = useSharedValue(0)
  const armed = useSharedValue(false)
  const locked = useSharedValue(false)
  const blocked = useSharedValue(Boolean(disabled || loading))
  const shine = useSharedValue(0)
  const labelW = useSharedValue(0)

  useEffect(() => {
    blocked.set(Boolean(disabled || loading))
  }, [blocked, disabled, loading])

  const settleHome = useCallback((velocity = 0) => {
    locked.set(false)
    armed.set(false)
    if (reduceMotion) {
      x.set(0)
      return
    }
    x.set(withSpring(0, { ...SETTLE_SPRING, velocity }))
  }, [armed, locked, reduceMotion, x])

  const handleConfirm = useCallback(() => {
    tap(true)
    void Promise.resolve(onConfirm()).catch(() => settleHome(0))
  }, [onConfirm, settleHome])

  const finishSlide = useCallback(() => {
    locked.set(true)
    const target = maxTrack.get()
    if (reduceMotion) {
      x.set(target)
      handleConfirm()
      return
    }
    x.set(
      withTiming(target, { duration: 160, easing: EASE_OUT }, (finished) => {
        if (finished) scheduleOnRN(handleConfirm)
      }),
    )
  }, [handleConfirm, locked, maxTrack, reduceMotion, x])

  useEffect(() => {
    if (loading) {
      locked.set(true)
      x.set(maxTrack.get())
      return
    }
    settleHome(0)
  }, [loading, locked, maxTrack, resetKey, settleHome, x])

  useEffect(() => {
    labelW.set(labelWidth)
    if (disabled || loading || !labelWidth || reduceMotion) {
      cancelAnimation(shine)
      shine.set(0)
      return
    }
    shine.set(0)
    shine.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.ease) }),
          withDelay(500, withTiming(0, { duration: 0 })),
        ),
        -1,
      ),
    )
    return () => cancelAnimation(shine)
  }, [disabled, loading, labelW, labelWidth, reduceMotion, shine])

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-3, 3])
        .failOffsetY([-12, 12])
        .onStart(() => {
          'worklet'
          if (blocked.get() || locked.get() || maxTrack.get() <= 0) return
          cancelAnimation(x)
          startX.set(x.get())
          scheduleOnRN(tap, false)
        })
        .onUpdate((event) => {
          'worklet'
          if (blocked.get() || locked.get()) return
          const limit = maxTrack.get()
          if (limit <= 0) return
          const next = Math.min(Math.max(startX.get() + event.translationX, 0), limit)
          x.set(next)
          const ratio = next / limit
          if (ratio >= THRESHOLD && !armed.get()) {
            armed.set(true)
            scheduleOnRN(tap, false)
          } else if (ratio < THRESHOLD - 0.1 && armed.get()) {
            armed.set(false)
          }
        })
        .onEnd((event) => {
          'worklet'
          if (blocked.get() || locked.get()) return
          const limit = maxTrack.get()
          if (limit <= 0) return
          const ratio = x.get() / limit
          if (ratio >= THRESHOLD || (event.velocityX > FLING_VELOCITY_PX && ratio > 0.5)) {
            locked.set(true)
            x.set(
              withTiming(limit, { duration: 160, easing: EASE_OUT }, (finished) => {
                if (finished) scheduleOnRN(handleConfirm)
              }),
            )
          } else {
            armed.set(false)
            x.set(withSpring(0, { ...SETTLE_SPRING, velocity: event.velocityX }))
          }
        }),
    [armed, blocked, handleConfirm, locked, maxTrack, startX, x],
  )

  const tintStyle = useAnimatedStyle(() => {
    const range = Math.max(maxTrack.get(), 1)
    return {
      opacity: interpolate(x.get(), [0, range], [0, 1], Extrapolation.CLAMP),
    }
  })

  const labelWrapStyle = useAnimatedStyle(() => {
    if (blocked.get() && locked.get()) return { opacity: 0 }
    const range = Math.max(maxTrack.get(), 1)
    return {
      opacity: interpolate(x.get(), [0, range * 0.45], [1, 0], Extrapolation.CLAMP),
    }
  })

  const shineOuterStyle = useAnimatedStyle(() => {
    const span = labelW.get()
    return {
      transform: [{ translateX: interpolate(shine.get(), [0, 1], [-SHINE, span + SHINE]) }],
    }
  })

  const shineInnerStyle = useAnimatedStyle(() => {
    const span = labelW.get()
    return {
      width: span,
      transform: [{ translateX: -interpolate(shine.get(), [0, 1], [-SHINE, span + SHINE]) }],
    }
  })

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }],
  }))

  return (
    <View
      accessibilityActions={[{ name: 'activate', label }]}
      accessibilityHint="Deslize até o fim ou toque duas vezes para confirmar"
      accessibilityLabel={loading ? loadingLabel : label}
      accessibilityRole="adjustable"
      accessibilityState={{ disabled: Boolean(disabled || loading), busy: Boolean(loading) }}
      style={[styles.track, disabled && !loading && styles.disabled, style]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'activate' && !blocked.get() && !locked.get()) finishSlide()
      }}
      onLayout={(event: LayoutChangeEvent) => {
        const nextMax = Math.max(event.nativeEvent.layout.width - THUMB - PAD * 2, 0)
        maxTrack.set(nextMax)
        if (loading) x.set(nextMax)
      }}
    >
      <Animated.View pointerEvents="none" style={[styles.tint, tintStyle]} />

      <Animated.View pointerEvents="none" style={[styles.labelWrap, labelWrapStyle]}>
        <View onLayout={(event) => setLabelWidth(event.nativeEvent.layout.width)}>
          <Text style={styles.label}>{label}</Text>
          {!reduceMotion && !disabled && !loading ? (
            <Animated.View style={[styles.shineWindow, shineOuterStyle]}>
              <Animated.View style={shineInnerStyle}>
                <Text style={[styles.label, styles.labelShine]}>{label}</Text>
              </Animated.View>
            </Animated.View>
          ) : null}
        </View>
      </Animated.View>

      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.thumb, thumbStyle]}>
          {loading ? <LoadingDots /> : <ChevronRight color={colors.navy} size={26} strokeWidth={2.5} />}
        </Animated.View>
      </GestureDetector>
    </View>
  )
}

const styles = StyleSheet.create({
  track: {
    height: HEIGHT,
    borderRadius: HEIGHT / 2,
    backgroundColor: colors.navy,
    justifyContent: 'center',
    overflow: 'hidden',
    ...shadowStrong,
  },
  disabled: { opacity: 0.5 },
  tint: { ...StyleSheet.absoluteFill, backgroundColor: colors.navyDeep },
  labelWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: THUMB,
  },
  label: { color: 'rgba(255,255,255,0.72)', fontFamily: font.semibold, fontSize: typography.itemTitle.fontSize, letterSpacing: -0.2 },
  labelShine: { color: colors.white },
  shineWindow: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: SHINE,
    overflow: 'hidden',
    opacity: 0.95,
  },
  thumb: {
    position: 'absolute',
    left: PAD,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadowSoft,
  },
})
